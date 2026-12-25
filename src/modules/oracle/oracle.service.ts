import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  Optional,
} from '@nestjs/common';
import { createHash, randomBytes } from 'crypto';
import { InjectRepository } from '@nestjs/typeorm';
import { InjectQueue } from '@nestjs/bull';
import { Queue } from 'bull';
import { Repository, DataSource, MoreThan, SelectQueryBuilder, In, LessThanOrEqual } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { OracleSubmission, SubmissionStatus } from './entities/oracle-submission.entity';
import { OracleQueryDto } from './dto/oracle-query.dto';
import { TriggerSubmissionDto } from './dto/trigger-submission.dto';
import { CommitMrvRoundDto, OpenMrvRoundDto, RevealMrvRoundDto } from './dto/mrv-round.dto';
import { StellarService } from '../stellar/stellar.service';
import { StellarClient } from '../stellar/stellar.client';
import { SensorReading } from '../sensors/entities/sensor-reading.entity';
import { Project } from '../projects/entities/project.entity';
import { GovernanceConfig } from '../governance/entities/governance-config.entity';
import { ReadingBatch, BatchStatus } from '../sensors/entities/reading-batch.entity';
import { CreditScoringService } from './credit-scoring.service';
import { paginate, PaginatedList } from '../../common/pagination';

export interface AggregatedReading {
  medianPh: number | null;
  medianTurbidity: number | null;
  medianDissolvedOxygen: number | null;
  medianFlowRate: number | null;
  medianNitrogen: number | null;
  medianPhosphorus: number | null;
  medianTemperature: number | null;
  /**
   * Number of verified sensor readings included in the aggregation.
   */
  oracleCount: number;
  startTime: Date;
  endTime: Date;
}

interface AggregationRow {
  medianPh: string | null;
  medianTurbidity: string | null;
  medianDissolvedOxygen: string | null;
  medianFlowRate: string | null;
  medianNitrogen: string | null;
  medianPhosphorus: string | null;
  medianTemperature: string | null;
  oracleCount: string;
  startTime: Date | null;
  endTime: Date | null;
}

@Injectable()
export class OracleService {
  private readonly logger = new Logger(OracleService.name);

  constructor(
    @InjectRepository(OracleSubmission)
    private readonly submissionRepo: Repository<OracleSubmission>,
    @InjectRepository(SensorReading)
    private readonly readingRepo: Repository<SensorReading>,
    @InjectQueue('oracle-submit')
    private readonly oracleQueue: Queue,
    private readonly configService: ConfigService,
    private readonly dataSource: DataSource,
    private readonly stellarService: StellarService,
    @InjectRepository(Project)
    private readonly projectRepo: Repository<Project>,
    @InjectRepository(GovernanceConfig)
    private readonly governanceConfigRepo: Repository<GovernanceConfig>,
    @InjectRepository(ReadingBatch)
    private readonly batchRepo: Repository<ReadingBatch>,
    private readonly creditScoringService: CreditScoringService,
    @Optional()
    private readonly stellarClient?: StellarClient,
  ) {}

  async getStatus(): Promise<{
    totalSubmissions: number;
    pending: number;
    confirmed: number;
    failed: number;
    lastSubmission: OracleSubmission | null;
  }> {
    const [totalSubmissions, pending, confirmed, failed, lastSubmission] = await Promise.all([
      this.submissionRepo.count(),
      this.submissionRepo.count({ where: { status: SubmissionStatus.PENDING } }),
      this.submissionRepo.count({ where: { status: SubmissionStatus.CONFIRMED } }),
      this.submissionRepo.count({ where: { status: SubmissionStatus.FAILED } }),
      this.submissionRepo.findOne({ order: { createdAt: 'DESC' } }),
    ]);

    return { totalSubmissions, pending, confirmed, failed, lastSubmission };
  }

  async getSubmissions(query: OracleQueryDto): Promise<PaginatedList<OracleSubmission>> {
    const qb = this.submissionRepo.createQueryBuilder('submission');

    if (query.projectId) {
      qb.andWhere('submission.project_id = :projectId', { projectId: query.projectId });
    }
    if (query.oracleAddress) {
      qb.andWhere('submission.oracle_address = :oracleAddress', {
        oracleAddress: query.oracleAddress,
      });
    }
    if (query.status) {
      qb.andWhere('submission.status = :status', { status: query.status });
    }
    if (query.startDate) {
      qb.andWhere('submission.created_at >= :startDate', { startDate: query.startDate });
    }
    if (query.endDate) {
      qb.andWhere('submission.created_at <= :endDate', { endDate: query.endDate });
    }

    return paginate(
      qb,
      { alias: 'submission', sortColumn: 'submission.created_at', sortProperty: 'createdAt' },
      query,
    );
  }

  async getPendingSubmissions(): Promise<OracleSubmission[]> {
    return this.submissionRepo.find({
      where: { status: SubmissionStatus.PENDING },
      order: { createdAt: 'ASC' },
    });
  }

  async triggerSubmission(dto: TriggerSubmissionDto): Promise<OracleSubmission> {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    let saved: OracleSubmission;
    try {
      // PostgreSQL advisory lock keyed on a hash of the oracle address.
      // This serialises concurrent callers even when no rows exist yet for
      // that oracle (which the FOR UPDATE on MAX(nonce) below cannot lock).
      await queryRunner.query(
        `SELECT pg_advisory_xact_lock(hashtext('oracle_nonce'), hashtext($1))`,
        [dto.oracleAddress],
      );

      const [row]: [{ max_nonce: string | null }] = await queryRunner.query(
        `SELECT MAX(nonce) AS max_nonce
           FROM oracle_submissions
          WHERE oracle_address = $1
          FOR UPDATE`,
        [dto.oracleAddress],
      );
      const nonce = (row.max_nonce !== null ? parseInt(row.max_nonce, 10) : 0) + 1;

      const submission = queryRunner.manager.create(OracleSubmission, {
        projectId: dto.projectId,
        batchId: dto.batchId ?? null,
        oracleAddress: dto.oracleAddress,
        nonce,
        txHash: '',
        status: SubmissionStatus.PENDING,
        readingsSnapshot: dto.readings ?? {},
      });

      saved = await queryRunner.manager.save(OracleSubmission, submission);
      await queryRunner.commitTransaction();
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }

    await this.oracleQueue.add(
      'oracle-submit-job',
      {
        submissionId: saved.id,
        projectId: dto.projectId,
        batchId: saved.batchId,
        oracleAddress: dto.oracleAddress,
        nonce: saved.nonce,
      },
      {
        attempts: 3,
        backoff: { type: 'fixed', delay: 10000 },
        removeOnComplete: 50,
      },
    );

    this.logger.log(`Queued oracle submission ${saved.id} for project ${dto.projectId}`);
    return saved;
  }

  /**
   * Aggregates verified sensor readings for a project.
   *
   * Medians are calculated with PostgreSQL's `percentile_cont(0.5)` directly
   * over the canonical `sensor_readings` table, filtered by project, time range
   * and `is_verified = true`.
   */
  async aggregateReadings(
    projectId: string,
    startTime?: Date,
    endTime?: Date,
  ): Promise<AggregatedReading> {
    const qb = this.buildAggregationQuery(projectId);

    if (startTime && endTime) {
      qb.andWhere('reading.timestamp BETWEEN :startTime AND :endTime', { startTime, endTime });
    }

    return this.runAggregation(qb);
  }

  /**
   * Aggregates the verified readings belonging to a single reading batch.
   *
   * Used by the scheduled submission cycle: selecting by `batch_id` (rather
   * than by a time range over device-reported timestamps) guarantees the
   * submission covers exactly the readings the batch collected.
   */
  async aggregateReadingsForBatch(projectId: string, batchId: string): Promise<AggregatedReading> {
    const qb = this.buildAggregationQuery(projectId);
    qb.andWhere('reading.batch_id = :batchId', { batchId });
    return this.runAggregation(qb);
  }

  private buildAggregationQuery(projectId: string): SelectQueryBuilder<SensorReading> {
    const qb = this.readingRepo.createQueryBuilder('reading');

    qb.select('percentile_cont(0.5) WITHIN GROUP (ORDER BY reading.ph)', 'medianPh')
      .addSelect(
        'percentile_cont(0.5) WITHIN GROUP (ORDER BY reading.turbidity)',
        'medianTurbidity',
      )
      .addSelect(
        'percentile_cont(0.5) WITHIN GROUP (ORDER BY reading.dissolved_oxygen)',
        'medianDissolvedOxygen',
      )
      .addSelect('percentile_cont(0.5) WITHIN GROUP (ORDER BY reading.flow_rate)', 'medianFlowRate')
      .addSelect('percentile_cont(0.5) WITHIN GROUP (ORDER BY reading.nitrogen)', 'medianNitrogen')
      .addSelect(
        'percentile_cont(0.5) WITHIN GROUP (ORDER BY reading.phosphorus)',
        'medianPhosphorus',
      )
      .addSelect(
        'percentile_cont(0.5) WITHIN GROUP (ORDER BY reading.temperature)',
        'medianTemperature',
      )
      .addSelect('COUNT(*)', 'oracleCount')
      .addSelect('MIN(reading.timestamp)', 'startTime')
      .addSelect('MAX(reading.timestamp)', 'endTime')
      .where('reading.project_id = :projectId', { projectId })
      .andWhere('reading.is_verified = true');

    return qb;
  }

  private async runAggregation(qb: SelectQueryBuilder<SensorReading>): Promise<AggregatedReading> {
    const row = await qb.getRawOne<AggregationRow>();

    if (!row || parseInt(row.oracleCount, 10) === 0) {
      throw new NotFoundException('No verified sensor readings found for aggregation');
    }

    return {
      medianPh: this.nullableNumber(row.medianPh),
      medianTurbidity: this.nullableNumber(row.medianTurbidity),
      medianDissolvedOxygen: this.nullableNumber(row.medianDissolvedOxygen),
      medianFlowRate: this.nullableNumber(row.medianFlowRate),
      medianNitrogen: this.nullableNumber(row.medianNitrogen),
      medianPhosphorus: this.nullableNumber(row.medianPhosphorus),
      medianTemperature: this.nullableNumber(row.medianTemperature),
      oracleCount: parseInt(row.oracleCount, 10),
      startTime: row.startTime ?? new Date(),
      endTime: row.endTime ?? new Date(),
    };
  }

  // ── Full Commit-Reveal-Finalize MRV Round Orchestration ────────────────

  private getMrvOracleContractId(): string {
    const id =
      this.configService.get<string>('stellar.contractMrvOracle') ||
      this.configService.get<string>('oracle.contractId');
    if (!id) {
      throw new BadRequestException('CONTRACT_MRV_ORACLE is not configured');
    }
    return id;
  }

  private resolveProjectIdBytes32(project: Project | null, projectId: string): Buffer {
    const candidate = project?.contractId ?? projectId;
    const stripped = candidate.replace(/^0x/, '');
    if (/^[0-9a-fA-F]{64}$/.test(stripped)) {
      return Buffer.from(stripped, 'hex');
    }
    return Buffer.from(createHash('sha256').update(projectId).digest());
  }

  async openMrvRound(
    dto: OpenMrvRoundDto,
  ): Promise<{ txHash: string; roundId: number; projectIdHex: string }> {
    const oracleContractId = this.getMrvOracleContractId();
    if (dto.periodEnd <= dto.periodStart) {
      throw new BadRequestException('periodEnd must be greater than periodStart');
    }

    const project = await this.projectRepo.findOne({ where: { id: dto.projectId } });
    const projectBytes = this.resolveProjectIdBytes32(project, dto.projectId);
    const methodologyHash = dto.methodologyHashHex
      ? Buffer.from(dto.methodologyHashHex.replace(/^0x/, ''), 'hex')
      : Buffer.from(
          createHash('sha256')
            .update(project?.methodology ?? 'VWBA-2.0-WETLAND')
            .digest(),
        );

    const { txHash, roundId } = await this.stellarService.openMrvRound(
      oracleContractId,
      projectBytes,
      dto.periodStart,
      dto.periodEnd,
      methodologyHash,
    );

    return {
      txHash,
      roundId,
      projectIdHex: projectBytes.toString('hex'),
    };
  }

  async commitMrvRound(
    roundId: number,
    dto: CommitMrvRoundDto,
  ): Promise<{
    submission: OracleSubmission;
    txHash: string;
    roundId: number;
    nonce: number;
    commitmentHex: string;
  }> {
    const oracleContractId = this.getMrvOracleContractId();
    const project = await this.projectRepo.findOne({ where: { id: dto.projectId } });
    const projectBytes = this.resolveProjectIdBytes32(project, dto.projectId);
    const config = await this.governanceConfigRepo.findOne({ where: { id: 1 } });

    let readings = dto.readings;
    if (!readings || Object.keys(readings).length === 0) {
      const agg = await this.aggregateReadings(dto.projectId);
      readings = {
        ph: agg.medianPh,
        turbidity: agg.medianTurbidity,
        dissolvedOxygen: agg.medianDissolvedOxygen,
        flowRate: agg.medianFlowRate,
        nitrogen: agg.medianNitrogen,
        phosphorus: agg.medianPhosphorus,
        temperature: agg.medianTemperature,
      };
    }

    const assessment = this.creditScoringService.assessVwbaBenefit({
      projectId: dto.projectId,
      methodologyId: project?.methodology ?? 'VWBA-2.0-WETLAND',
      areaHectares: Number(project?.areaHectares ?? 1),
      periodSeconds: dto.periodSeconds ?? 3600,
      readings,
      config: config ?? undefined,
    });

    const verifierAddress =
      this.stellarClient?.getKeypair().publicKey() ??
      this.configService.get<string>('oracle.address') ??
      '';
    const currentNonce = await this.stellarService.getVerifierNonce(
      oracleContractId,
      projectBytes,
      verifierAddress,
    );
    const nonce = currentNonce + 1;
    const salt = randomBytes(32);
    const evidenceCid =
      dto.evidenceCid || `ipfs://mrv-${assessment.evidenceDigestHex.slice(0, 46)}`;

    const commitment = await this.stellarService.computeMrvCommitment(
      oracleContractId,
      projectBytes,
      roundId,
      nonce,
      assessment.netAdditionalStroops,
      assessment.nitrogenRemovedG,
      assessment.phosphorusRemovedG,
      evidenceCid,
      salt,
    );

    const { txHash } = await this.stellarService.commitMrvClaim(
      oracleContractId,
      projectBytes,
      roundId,
      nonce,
      commitment,
    );

    const submission = this.submissionRepo.create({
      projectId: dto.projectId,
      batchId: null,
      oracleAddress: verifierAddress,
      nonce,
      txHash,
      status: SubmissionStatus.SUBMITTED,
      readingsSnapshot: readings,
      result: {
        mrvRound: {
          roundId,
          nonce,
          saltHex: salt.toString('hex'),
          evidenceCid,
          evidenceDigestHex: assessment.evidenceDigestHex,
          netAdditionalM3Stroops: assessment.netAdditionalStroops.toString(),
          nitrogenRemovedG: assessment.nitrogenRemovedG.toString(),
          phosphorusRemovedG: assessment.phosphorusRemovedG.toString(),
          commitmentHex: commitment.toString('hex'),
          commitTxHash: txHash,
          phase: 'committed',
        },
      },
    });
    const saved = await this.submissionRepo.save(submission);

    return {
      submission: saved,
      txHash,
      roundId,
      nonce,
      commitmentHex: commitment.toString('hex'),
    };
  }

  async beginMrvReveal(roundId: number, projectId: string): Promise<{ txHash: string }> {
    const oracleContractId = this.getMrvOracleContractId();
    const project = await this.projectRepo.findOne({ where: { id: projectId } });
    const projectBytes = this.resolveProjectIdBytes32(project, projectId);
    const { txHash } = await this.stellarService.beginMrvReveal(
      oracleContractId,
      projectBytes,
      roundId,
    );
    return { txHash };
  }

  async revealMrvRound(
    roundId: number,
    dto: RevealMrvRoundDto,
  ): Promise<{ txHash: string; submission: OracleSubmission | null }> {
    const oracleContractId = this.getMrvOracleContractId();
    const project = await this.projectRepo.findOne({ where: { id: dto.projectId } });
    const projectBytes = this.resolveProjectIdBytes32(project, dto.projectId);

    const submission = dto.submissionId
      ? await this.submissionRepo.findOne({ where: { id: dto.submissionId } })
      : ((
          await this.submissionRepo.find({
            where: { projectId: dto.projectId },
            order: { createdAt: 'DESC' },
            take: 25,
          })
        ).find((s) => {
          const meta = s.result?.['mrvRound'] as Record<string, unknown> | undefined;
          return meta?.['roundId'] === roundId && meta?.['phase'] === 'committed';
        }) ?? null);

    const meta = (submission?.result?.['mrvRound'] as Record<string, unknown> | undefined) ?? {};
    const nonce = dto.nonce ?? Number(meta['nonce']);
    const netAdditionalM3Stroops =
      dto.netAdditionalM3Stroops ?? String(meta['netAdditionalM3Stroops'] ?? '');
    const nitrogenRemovedG = dto.nitrogenRemovedG ?? String(meta['nitrogenRemovedG'] ?? '0');
    const phosphorusRemovedG = dto.phosphorusRemovedG ?? String(meta['phosphorusRemovedG'] ?? '0');
    const evidenceCid = dto.evidenceCid ?? String(meta['evidenceCid'] ?? '');
    const saltHex = dto.saltHex ?? String(meta['saltHex'] ?? '');

    if (!nonce || !netAdditionalM3Stroops || !evidenceCid || !saltHex) {
      throw new BadRequestException(
        'Missing reveal parameters (no matching committed submission found for this round)',
      );
    }

    const { txHash } = await this.stellarService.revealMrvClaim(
      oracleContractId,
      projectBytes,
      roundId,
      {
        nonce: BigInt(nonce),
        net_additional_m3: BigInt(netAdditionalM3Stroops),
        nitrogen_removed_g: BigInt(nitrogenRemovedG),
        phosphorus_removed_g: BigInt(phosphorusRemovedG),
        evidence_cid: evidenceCid,
        salt: Buffer.from(saltHex.replace(/^0x/, ''), 'hex'),
      },
    );

    if (submission) {
      submission.result = {
        ...(submission.result ?? {}),
        mrvRound: {
          ...meta,
          revealTxHash: txHash,
          phase: 'revealed',
        },
      };
      await this.submissionRepo.save(submission);
    }

    return { txHash, submission };
  }

  async finalizeMrvRound(roundId: number, projectId: string): Promise<{ txHash: string }> {
    const oracleContractId = this.getMrvOracleContractId();
    const project = await this.projectRepo.findOne({ where: { id: projectId } });
    const projectBytes = this.resolveProjectIdBytes32(project, projectId);
    const { txHash } = await this.stellarService.finalizeMrvRound(
      oracleContractId,
      projectBytes,
      roundId,
    );

    const recent = await this.submissionRepo.find({
      where: { projectId },
      order: { createdAt: 'DESC' },
      take: 25,
    });
    const matched = recent.find((s) => {
      const meta = s.result?.['mrvRound'] as Record<string, unknown> | undefined;
      return meta?.['roundId'] === roundId;
    });
    if (matched) {
      const meta = (matched.result?.['mrvRound'] as Record<string, unknown> | undefined) ?? {};
      matched.status = SubmissionStatus.CONFIRMED;
      matched.txHash = txHash;
      matched.result = {
        ...(matched.result ?? {}),
        mrvRound: {
          ...meta,
          finalizeTxHash: txHash,
          phase: 'finalized',
        },
      };
      await this.submissionRepo.save(matched);
    }

    return { txHash };
  }

  async getMrvRound(projectId: string, roundId: number): Promise<unknown> {
    const oracleContractId = this.getMrvOracleContractId();
    const project = await this.projectRepo.findOne({ where: { id: projectId } });
    const projectBytes = this.resolveProjectIdBytes32(project, projectId);
    return this.stellarService.getMrvRound(oracleContractId, projectBytes, roundId);
  }

  // ── Nonce-gap detection ─────────────────────────────────────────────────

  /**
   * Compares the local max confirmed nonce against the on-chain oracle nonce
   * and returns the signed drift (`onChain - local`).
   *
   * Returns `null` when the RPC call fails (error is swallowed so a
   * transient network blip never blocks a submission cycle). Logs a warning
   * when `|diff| > 1`.
   */
  async detectNonceDrift(oracleContractId: string, oracleAddress: string): Promise<number | null> {
    const localMax = await this.submissionRepo.findOne({
      where: { oracleAddress, status: SubmissionStatus.CONFIRMED },
      order: { nonce: 'DESC' },
    });
    const localNonce = localMax?.nonce ?? 0;

    let onChainNonce: number;
    try {
      onChainNonce = await this.stellarService.getOracleNonce(oracleContractId, oracleAddress);
    } catch {
      this.logger.warn(`detectNonceDrift: could not read on-chain nonce for ${oracleAddress}`);
      return null;
    }

    const diff = onChainNonce - localNonce;
    if (Math.abs(diff) > 1) {
      this.logger.warn(
        `Nonce drift detected for oracle ${oracleAddress}: ` +
          `local=${localNonce} on-chain=${onChainNonce} diff=${diff}`,
      );
    }
    return diff;
  }

  /**
   * Finds confirmed submissions whose nonce is greater than the given
   * on-chain nonce (stale / likely invalid on chain).
   */
  async findStaleSubmissions(
    oracleContractId: string,
    oracleAddress: string,
  ): Promise<OracleSubmission[]> {
    let onChainNonce: number;
    try {
      onChainNonce = await this.stellarService.getOracleNonce(oracleContractId, oracleAddress);
    } catch {
      return [];
    }

    return this.submissionRepo.find({
      where: {
        oracleAddress,
        status: SubmissionStatus.CONFIRMED,
        nonce: MoreThan(onChainNonce),
      },
      order: { nonce: 'ASC' },
    });
  }

  private nullableNumber(value: string | null): number | null {
    return value === null ? null : parseFloat(value);
  }

  async getUniqueOracleAddresses(): Promise<string[]> {
    const result = await this.submissionRepo
      .createQueryBuilder('submission')
      .select('DISTINCT submission.oracle_address', 'oracleAddress')
      .getRawMany<{ oracleAddress: string }>();
    return result.map((r) => r.oracleAddress).filter(Boolean);
  }

  private async findSubmittedBatchForSubmission(
    submission: OracleSubmission,
  ): Promise<ReadingBatch | null> {
    if (!submission.batchId) {
      this.logger.warn(
        `Oracle submission ${submission.id} has no batchId; skipping reconciliation batch credit update`,
      );
      return null;
    }

    const batch = await this.batchRepo.findOne({
      where: {
        id: submission.batchId,
        projectId: submission.projectId,
        status: BatchStatus.SUBMITTED,
      },
    });

    if (!batch) {
      this.logger.warn(
        `Batch ${submission.batchId} for oracle submission ${submission.id} was not found in SUBMITTED status during reconciliation`,
      );
    }

    return batch;
  }

  async reconcile(oracleContractId: string, oracleAddress: string): Promise<void> {
    let onChainNonce: number;
    try {
      onChainNonce = await this.stellarService.getOracleNonce(oracleContractId, oracleAddress);
    } catch (error) {
      this.logger.error(
        `reconcile: could not read on-chain nonce for ${oracleAddress}: ${(error as Error).message}`,
      );
      return;
    }

    await this.detectNonceDrift(oracleContractId, oracleAddress);

    const staleSubmissions = await this.findStaleSubmissions(oracleContractId, oracleAddress);
    if (staleSubmissions.length > 0) {
      this.logger.log(
        `Found ${staleSubmissions.length} stale submissions for oracle ${oracleAddress}`,
      );

      staleSubmissions.sort((a, b) => a.nonce - b.nonce);

      let currentExpectedNonce = onChainNonce + 1;

      for (let i = 0; i < staleSubmissions.length; i++) {
        const sub = staleSubmissions[i];
        sub.nonce = currentExpectedNonce;
        sub.status = SubmissionStatus.PENDING;
        await this.submissionRepo.save(sub);

        await this.oracleQueue.add(
          'oracle-submit-job',
          {
            submissionId: sub.id,
            projectId: sub.projectId,
            batchId: sub.batchId,
            oracleAddress: sub.oracleAddress,
            nonce: sub.nonce,
          },
          {
            attempts: 3,
            backoff: { type: 'fixed', delay: 10000 },
            removeOnComplete: 50,
            delay: i * 5000,
          },
        );

        currentExpectedNonce++;
      }
    }

    const gapSubmissions = await this.submissionRepo.find({
      where: {
        oracleAddress,
        status: In([SubmissionStatus.PENDING, SubmissionStatus.FAILED]),
        nonce: LessThanOrEqual(onChainNonce),
      },
      order: { nonce: 'ASC' },
    });

    if (gapSubmissions.length > 0) {
      this.logger.log(
        `Found ${gapSubmissions.length} gap/unconfirmed submissions for oracle ${oracleAddress}`,
      );

      for (const sub of gapSubmissions) {
        sub.status = SubmissionStatus.CONFIRMED;
        sub.txHash = sub.txHash || 'reconciled-on-chain';
        sub.result = {
          confirmed: true,
          confirmedAt: new Date().toISOString(),
          oracleAddress,
          nonce: sub.nonce,
          reconciled: true,
        };
        await this.submissionRepo.save(sub);

        try {
          const project = await this.projectRepo.findOne({ where: { id: sub.projectId } });
          const config = await this.governanceConfigRepo.findOne({ order: { id: 'DESC' } });

          if (project && config) {
            const credits = this.creditScoringService.calculate(
              sub.readingsSnapshot,
              config,
              Number(project.areaHectares),
            );

            const batch = await this.findSubmittedBatchForSubmission(sub);

            if (batch) {
              batch.status = BatchStatus.CONFIRMED;
              batch.confirmedAt = new Date();
              batch.creditsGenerated = credits.toNumber();
              await this.batchRepo.save(batch);
              this.logger.log(
                `Calculated ${batch.creditsGenerated} credits for batch ${batch.id} during reconciliation`,
              );
            }
          }
        } catch (err) {
          this.logger.error(
            `Error calculating credits for submission ${sub.id} during reconciliation`,
            err,
          );
        }
      }
    }
  }
}
