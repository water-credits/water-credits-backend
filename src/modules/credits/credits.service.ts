import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { InjectQueue } from '@nestjs/bull';
import { Queue } from 'bull';
import { Repository, Not, IsNull } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { Retirement } from './entities/retirement.entity';
import { RetireCreditsDto, SubmitRetirementDto } from './dto/retire-credits.dto';
import { CreditQueryDto } from './dto/credit-query.dto';
import { Project, ProjectStatus } from '../projects/entities/project.entity';
import { User } from '../users/entities/user.entity';
import { StellarService } from '../stellar/stellar.service';
import { CertificateService } from './certificate.service';
import { paginate, PaginatedList } from '../../common/pagination';

// Shape of the response for GET /credits
export interface CreditOverview {
  totalMinted: number | null;
  totalRetired: number;
  activeProjects: number;
  topRetirers: Array<{ id: string; name: string | null; totalRetired: number }>;
  onChainData: { totalMinted: number; totalRetired: number } | null;
  stale: boolean;
}

// Shape of the response for GET /credits/projects/:projectId
export interface ProjectCreditDetail {
  projectId: string;
  creditTokenAddress: string | null;
  onChainBalance: number | null;
  totalMinted: number | null;
  totalRetired: number;
  retirements: Retirement[];
  onChainData: {
    balance: number | null;
    totalMinted: number;
    totalRetired: number;
  } | null;
  stale: boolean;
}

@Injectable()
export class CreditsService {
  private readonly logger = new Logger(CreditsService.name);

  constructor(
    @InjectRepository(Retirement)
    private readonly retirementRepo: Repository<Retirement>,
    @InjectRepository(Project)
    private readonly projectRepo: Repository<Project>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectQueue('retirements')
    private readonly retirementsQueue: Queue,
    private readonly configService: ConfigService,
    private readonly stellarService: StellarService,
    @Optional()
    private readonly certificateService?: CertificateService,
  ) {}

  async getPortfolio(userId: string): Promise<{
    totalRetired: number;
    totalValue: number;
    projects: Array<{
      projectId: string;
      projectName: string;
      retired: number;
      certificateCount: number;
    }>;
  }> {
    const retirements = await this.retirementRepo.find({
      where: { userId },
      relations: ['project'],
      order: { retiredAt: 'DESC' },
    });

    const projectMap = new Map<
      string,
      {
        projectId: string;
        projectName: string;
        retired: number;
        certificateCount: number;
      }
    >();

    let totalRetired = 0;

    for (const r of retirements) {
      totalRetired += Number(r.amount);
      const entry = projectMap.get(r.projectId) || {
        projectId: r.projectId,
        projectName: r.project?.name ?? 'Unknown',
        retired: 0,
        certificateCount: 0,
      };
      entry.retired += Number(r.amount);
      entry.certificateCount++;
      projectMap.set(r.projectId, entry);
    }

    const creditPrice = this.configService.get<number>('CREDIT_PRICE_PER_UNIT') ?? 1;
    const totalValue = totalRetired * creditPrice;

    return {
      totalRetired,
      totalValue,
      projects: Array.from(projectMap.values()),
    };
  }

  async retire(userId: string, dto: RetireCreditsDto): Promise<Retirement> {
    if (dto.amount <= 0) {
      throw new BadRequestException('Amount must be positive');
    }

    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user || !user.wallet) {
      throw new BadRequestException('User wallet not found');
    }

    // The retirement job calls the Soroban contract directly by address, so
    // a project without a deployed credit token would enqueue a job that is
    // guaranteed to fail on-chain. Fail fast instead of burning retries.
    const project = await this.projectRepo.findOne({ where: { id: dto.projectId } });
    if (!project?.creditTokenAddress) {
      throw new BadRequestException('Project credit token not yet deployed');
    }
    const tokenId = project.creditTokenAddress;

    // Verify caller holds sufficient on-chain token balance before creating DB record or queuing
    const balance = await this.stellarService.getBalance(tokenId, user.wallet);
    if (balance.isLessThan(dto.amount)) {
      throw new BadRequestException(
        `Insufficient credit balance. Required: ${dto.amount}, Available: ${balance.toString()}`,
      );
    }

    const retirement = this.retirementRepo.create({
      userId,
      projectId: dto.projectId,
      amount: dto.amount,
      purpose: dto.purpose,
      metadataUri: dto.metadataUri ?? null,
      txHash: '',
      retiredAt: new Date(),
    });

    const saved = await this.retirementRepo.save(retirement);

    await this.retirementsQueue.add(
      'process-retirement',
      {
        retirementId: saved.id,
        userId,
        projectId: dto.projectId,
        tokenId,
        amount: dto.amount,
        purpose: dto.purpose,
      },
      {
        attempts: 5,
        backoff: { type: 'fixed', delay: 30000 },
        removeOnComplete: 100,
      },
    );

    this.logger.log(`Queued retirement ${saved.id} for user ${userId}`);
    return saved;
  }

  /**
   * Non-custodial Phase 1: Validate holder's on-chain SEP-41 balance, persist a
   * pending retirement record, and return an unsigned Soroban XDR for Freighter /
   * LOBSTR / xBull signing.
   */
  async prepareRetirement(
    userId: string,
    dto: RetireCreditsDto,
  ): Promise<{ retirement: Retirement; unsignedXdr: string; networkPassphrase: string }> {
    if (dto.amount <= 0) {
      throw new BadRequestException('Amount must be positive');
    }
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user || !user.wallet) {
      throw new BadRequestException('User wallet not found');
    }
    const project = await this.projectRepo.findOne({ where: { id: dto.projectId } });
    if (!project?.creditTokenAddress) {
      throw new BadRequestException('Project credit token not yet deployed');
    }

    const balance = await this.stellarService.getBalance(project.creditTokenAddress, user.wallet);
    if (balance.isLessThan(dto.amount)) {
      throw new BadRequestException(
        `Insufficient credit balance. Required: ${dto.amount}, Available: ${balance.toString()}`,
      );
    }

    const beneficiary = dto.beneficiary?.trim() || user.displayName || user.wallet;
    const metadataUri = dto.metadataUri ?? '';

    const prepared = await this.stellarService.prepareRetireTransaction(
      project.creditTokenAddress,
      user.wallet,
      dto.amount,
      beneficiary,
      dto.purpose,
      metadataUri,
    );

    const retirement = this.retirementRepo.create({
      userId,
      projectId: dto.projectId,
      amount: dto.amount,
      purpose: dto.purpose,
      metadataUri: metadataUri || null,
      txHash: '',
      retiredAt: new Date(),
    });
    const saved = await this.retirementRepo.save(retirement);

    return {
      retirement: saved,
      unsignedXdr: prepared.unsignedXdr,
      networkPassphrase: prepared.networkPassphrase,
    };
  }

  /**
   * Non-custodial Phase 2: Broadcast the user-signed retirement XDR to Stellar
   * and mark the retirement confirmed with its on-chain transaction hash.
   */
  async submitSignedRetirement(userId: string, dto: SubmitRetirementDto): Promise<Retirement> {
    const retirement = await this.retirementRepo.findOne({
      where: { id: dto.retirementId, userId },
      relations: ['project'],
    });
    if (!retirement) {
      throw new NotFoundException('Pending retirement not found');
    }
    if (retirement.txHash && !retirement.txHash.startsWith('tx-pending-')) {
      return retirement;
    }

    const { txHash } = await this.stellarService.submitSignedTransaction(dto.signedXdr);
    retirement.txHash = txHash;
    retirement.retiredAt = new Date();
    const saved = await this.retirementRepo.save(retirement);

    // Best-effort IPFS pinning so non-custodial retirements receive certificates immediately.
    if (this.certificateService && !saved.certificateIpfsUri) {
      const ipfsUri = await this.certificateService.uploadRetirementCertificate(saved);
      if (ipfsUri) {
        saved.certificateIpfsUri = ipfsUri;
        return this.retirementRepo.save(saved);
      }
    }

    return saved;
  }

  /**
   * Publicly verify a Water Stewardship Certificate by retirement UUID or tx hash.
   */
  async verifyCertificate(idOrTxHash: string): Promise<{
    verified: boolean;
    retirementId: string;
    txHash: string;
    explorerUrl: string | null;
    amountM3: number;
    unit: string;
    purpose: string;
    retiredAt: Date;
    certificateIpfsUri: string | null;
    project: {
      id: string;
      name: string;
      methodology: string;
      creditTokenAddress: string | null;
      latitude: number;
      longitude: number;
    } | null;
  }> {
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      idOrTxHash,
    );
    const retirement = await this.retirementRepo.findOne({
      where: isUuid ? { id: idOrTxHash } : { txHash: idOrTxHash },
      relations: ['project'],
    });
    if (!retirement) {
      throw new NotFoundException('Stewardship certificate not found');
    }

    const verified = Boolean(retirement.txHash && !retirement.txHash.startsWith('tx-pending-'));
    return {
      verified,
      retirementId: retirement.id,
      txHash: retirement.txHash,
      explorerUrl: verified ? this.stellarService.getExplorerTxUrl(retirement.txHash) : null,
      amountM3: Number(retirement.amount),
      unit: 'm³ (1,000 L verified additional volumetric water benefit)',
      purpose: retirement.purpose,
      retiredAt: retirement.retiredAt,
      certificateIpfsUri: retirement.certificateIpfsUri,
      project: retirement.project
        ? {
            id: retirement.project.id,
            name: retirement.project.name,
            methodology: retirement.project.methodology,
            creditTokenAddress: retirement.project.creditTokenAddress,
            latitude: Number(retirement.project.latitude),
            longitude: Number(retirement.project.longitude),
          }
        : null,
    };
  }

  async getRetirements(userId: string, query: CreditQueryDto): Promise<PaginatedList<Retirement>> {
    const qb = this.retirementRepo
      .createQueryBuilder('retirement')
      .leftJoinAndSelect('retirement.project', 'project')
      .where('retirement.user_id = :userId', { userId });

    if (query.projectId) {
      qb.andWhere('retirement.project_id = :projectId', { projectId: query.projectId });
    }
    if (query.startDate) {
      qb.andWhere('retirement.retired_at >= :startDate', { startDate: query.startDate });
    }
    if (query.endDate) {
      qb.andWhere('retirement.retired_at <= :endDate', { endDate: query.endDate });
    }

    return paginate(
      qb,
      { alias: 'retirement', sortColumn: 'retirement.retired_at', sortProperty: 'retiredAt' },
      query,
    );
  }

  async getCertificate(id: string, userId: string): Promise<Retirement> {
    const retirement = await this.retirementRepo.findOne({
      where: { id, userId },
      relations: ['project'],
    });
    if (!retirement) {
      throw new NotFoundException('Retirement not found');
    }
    if (!retirement.certificateIpfsUri) {
      throw new NotFoundException('Certificate not available');
    }
    return retirement;
  }

  async findByProject(projectId: string): Promise<Retirement[]> {
    return this.retirementRepo.find({
      where: { projectId },
      order: { retiredAt: 'DESC' },
    });
  }

  async getTotalRetired(): Promise<number> {
    const result = await this.retirementRepo
      .createQueryBuilder('retirement')
      .select('COALESCE(SUM(retirement.amount), 0)', 'total')
      .getRawOne();
    return result ? parseFloat(result.total) : 0;
  }

  // ── Global credit overview (GET /credits) ──────────────────────────────
  //
  // DB-sourced values (retirements sum, active project count, top retirers)
  // are always returned.  When the Soroban RPC is reachable we additionally
  // surface the on-chain total_supply / total_retired; on any RPC failure we
  // degrade gracefully: HTTP 200 with onChainData: null and stale: true.

  async getCreditOverview(): Promise<CreditOverview> {
    const [dbTotalRetired, activeProjects, topRetirers, tokenProjects] = await Promise.all([
      this.getTotalRetired(),
      this.projectRepo.count({ where: { status: ProjectStatus.ACTIVE } }),
      this.getTopRetirers(5),
      this.projectRepo.find({
        where: { creditTokenAddress: Not(IsNull()) },
        select: { id: true, creditTokenAddress: true },
      }),
    ]);

    const overview: CreditOverview = {
      totalMinted: null,
      totalRetired: dbTotalRetired,
      activeProjects,
      topRetirers,
      onChainData: null,
      stale: false,
    };

    const tokenAddresses = tokenProjects
      .map((p) => p.creditTokenAddress)
      .filter((a): a is string => !!a);

    if (tokenAddresses.length === 0) {
      return overview;
    }

    try {
      const tokenStats = await this.stellarService.batchGetTokenStats(tokenAddresses);
      let totalMinted = 0;
      let totalRetired = 0;
      for (const { totalSupply, totalRetired: retired } of tokenStats.values()) {
        totalMinted += totalSupply.toNumber();
        totalRetired += retired.toNumber();
      }
      overview.onChainData = { totalMinted, totalRetired };
      overview.totalMinted = totalMinted;
      overview.totalRetired = totalRetired;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(
        `Stellar RPC unavailable for credit overview, returning stale DB data: ${message}`,
      );
      overview.onChainData = null;
      overview.stale = true;
    }

    return overview;
  }

  // ── Per-project credit detail (GET /credits/projects/:projectId) ───────
  //
  // Joins the project's creditTokenAddress with on-chain reads (balance of
  // the project owner's wallet, total_supply, total_retired) and the local
  // retirements table.  Projects without a deployed token (DRAFT/REGISTERED)
  // skip the RPC entirely.  RPC failures degrade to DB values with stale: true.

  async getProjectCredits(projectId: string): Promise<ProjectCreditDetail> {
    const project = await this.projectRepo.findOne({
      where: { id: projectId },
      relations: ['owner'],
    });
    if (!project) {
      throw new NotFoundException('Project not found');
    }

    const retirements = await this.findByProject(projectId);
    const dbTotalRetired = retirements.reduce((sum, r) => sum + Number(r.amount), 0);

    const detail: ProjectCreditDetail = {
      projectId: project.id,
      creditTokenAddress: project.creditTokenAddress,
      onChainBalance: null,
      totalMinted: null,
      totalRetired: dbTotalRetired,
      retirements,
      onChainData: null,
      stale: false,
    };

    // No deployed token (e.g. DRAFT/REGISTERED) — nothing to read on-chain.
    if (!project.creditTokenAddress) {
      return detail;
    }

    try {
      const tokenDetails = await this.stellarService.getTokenCreditDetails(
        project.creditTokenAddress,
        project.owner?.wallet ?? null,
      );
      const balance = tokenDetails.balance?.toNumber() ?? null;
      const totalMinted = tokenDetails.totalSupply.toNumber();
      const totalRetired = tokenDetails.totalRetired.toNumber();

      detail.onChainData = { balance, totalMinted, totalRetired };
      detail.onChainBalance = balance;
      detail.totalMinted = totalMinted;
      detail.totalRetired = totalRetired;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(
        `Stellar RPC unavailable for project ${projectId}, returning stale DB data: ${message}`,
      );
      detail.onChainData = null;
      detail.stale = true;
    }

    return detail;
  }

  private async getTopRetirers(limit = 5): Promise<CreditOverview['topRetirers']> {
    const result = await this.retirementRepo
      .createQueryBuilder('retirement')
      .innerJoin('retirement.user', 'user')
      .select('user.id', 'id')
      .addSelect('user.displayName', 'name')
      .addSelect('SUM(retirement.amount)', 'totalRetired')
      .groupBy('user.id')
      .addGroupBy('user.displayName')
      .orderBy('"totalRetired"', 'DESC')
      .limit(limit)
      .getRawMany();

    return result.map((r) => ({
      id: r.id,
      name: r.name ?? null,
      totalRetired: parseFloat(r.totalRetired),
    }));
  }
}
