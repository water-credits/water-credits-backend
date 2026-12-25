import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  ConflictException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { Repository, Brackets, IsNull, Not } from 'typeorm';
import { Project, ProjectStatus } from './entities/project.entity';
import { Retirement } from '../credits/entities/retirement.entity';
import { CreateProjectDto } from './dto/create-project.dto';
import { UpdateProjectDto } from './dto/update-project.dto';
import { QueryProjectsDto, SortOrder } from './dto/query-projects.dto';
import { RegisterProjectOnChainDto } from './dto/register-project-on-chain.dto';
import { UserRole } from '../users/entities/user.entity';
import { StellarService } from '../stellar/stellar.service';
import {
  paginate,
  KeysetColumns,
  PaginatedList,
  SortDirection,
} from '../../common/pagination/keyset-paginator';

const VALID_TRANSITIONS: Record<ProjectStatus, ProjectStatus[]> = {
  [ProjectStatus.DRAFT]: [ProjectStatus.REGISTERED],
  [ProjectStatus.REGISTERED]: [ProjectStatus.BASELINE],
  [ProjectStatus.BASELINE]: [ProjectStatus.ACTIVE],
  [ProjectStatus.ACTIVE]: [ProjectStatus.COMPLETED, ProjectStatus.CLOSED],
  [ProjectStatus.COMPLETED]: [ProjectStatus.CLOSED],
  [ProjectStatus.CLOSED]: [],
};

// Roles allowed to bypass the project ownership check on delete.
const ADMIN_ROLES: string[] = [UserRole.ADMIN, UserRole.SUPER_ADMIN];

const VALID_VWBA_METHODOLOGIES = new Set([
  'VWBA-2.0-WETLAND',
  'VWBA-2.0-AGRI-DRIP',
  'VWBA-2.0-TREATMENT',
  'VWBA-2.0-RECHARGE',
]);

@Injectable()
export class ProjectsService {
  private readonly logger = new Logger(ProjectsService.name);

  constructor(
    @InjectRepository(Project)
    private readonly projectRepo: Repository<Project>,
    @InjectRepository(Retirement)
    private readonly retirementRepo: Repository<Retirement>,
    @Optional()
    private readonly stellarService?: StellarService,
    @Optional()
    private readonly configService?: ConfigService,
  ) {}

  async create(ownerId: string, dto: CreateProjectDto): Promise<Project> {
    const project = this.projectRepo.create({
      ownerId,
      name: dto.name,
      description: dto.description ?? null,
      latitude: dto.latitude,
      longitude: dto.longitude,
      methodology: dto.methodology,
      areaHectares: dto.areaHectares,
      baselineStartDate: dto.baselineStartDate ? new Date(dto.baselineStartDate) : null,
      baselineEndDate: dto.baselineEndDate ? new Date(dto.baselineEndDate) : null,
      status: ProjectStatus.DRAFT,
    });
    return this.projectRepo.save(project);
  }

  async findById(id: string): Promise<Project> {
    const project = await this.projectRepo.findOne({ where: { id } });
    if (!project) {
      throw new NotFoundException('Project not found');
    }
    return project;
  }

  async update(id: string, dto: UpdateProjectDto, userId?: string): Promise<Project> {
    const project = await this.findById(id);

    if (userId && project.ownerId !== userId) {
      throw new ForbiddenException('You can only update your own projects');
    }

    if (dto.status !== undefined && dto.status !== project.status) {
      const allowed = VALID_TRANSITIONS[project.status];
      if (!allowed.includes(dto.status)) {
        throw new BadRequestException(`Cannot transition from ${project.status} to ${dto.status}`);
      }
    }

    if (dto.name !== undefined) {
      project.name = dto.name;
    }
    if (dto.description !== undefined) {
      project.description = dto.description;
    }
    if (dto.latitude !== undefined) {
      project.latitude = dto.latitude;
    }
    if (dto.longitude !== undefined) {
      project.longitude = dto.longitude;
    }
    if (dto.methodology !== undefined) {
      project.methodology = dto.methodology;
    }
    if (dto.areaHectares !== undefined) {
      project.areaHectares = dto.areaHectares;
    }
    if (dto.baselineStartDate !== undefined) {
      project.baselineStartDate = new Date(dto.baselineStartDate);
    }
    if (dto.baselineEndDate !== undefined) {
      project.baselineEndDate = new Date(dto.baselineEndDate);
    }
    if (dto.status !== undefined) {
      project.status = dto.status;
    }

    return this.projectRepo.save(project);
  }

  async updateStatus(id: string, status: ProjectStatus, userId?: string): Promise<Project> {
    return this.update(id, { status }, userId);
  }

  /**
   * Registers an off-chain project on `project_registry`, atomically deploying
   * its dedicated SEP-41 `credit_token` contract and storing the resulting
   * 32-byte hex `contractId` and `creditTokenAddress`.
   */
  async registerOnChain(
    id: string,
    userId: string,
    callerRole: UserRole | undefined,
    dto: RegisterProjectOnChainDto = {},
  ): Promise<Project> {
    const project = await this.projectRepo.findOne({
      where: { id },
      relations: ['owner'],
    });
    if (!project) {
      throw new NotFoundException('Project not found');
    }

    const isAdmin = callerRole !== undefined && ADMIN_ROLES.includes(callerRole);
    if (!isAdmin && project.ownerId !== userId) {
      throw new ForbiddenException('You can only register your own projects on-chain');
    }

    if (project.creditTokenAddress) {
      throw new ConflictException('Project is already registered on-chain');
    }

    const registryId = this.configService?.get<string>('stellar.contractProjectRegistry');
    if (!registryId || !this.stellarService) {
      throw new BadRequestException('CONTRACT_PROJECT_REGISTRY is not configured');
    }

    const ownerAddress = project.owner?.wallet;
    if (!ownerAddress) {
      throw new BadRequestException('Project owner wallet is required for on-chain registration');
    }

    const rawMethodology = dto.methodologyId ?? project.methodology;
    const methodologyId = VALID_VWBA_METHODOLOGIES.has(rawMethodology)
      ? rawMethodology
      : 'VWBA-2.0-WETLAND';

    const shortTag =
      project.id
        .replace(/[^a-zA-Z0-9]/g, '')
        .slice(0, 6)
        .toUpperCase() || 'PRJ001';
    const tokenSymbol = (dto.tokenSymbol ?? `VWBC-${shortTag}`).slice(0, 16);
    const hydrobasinsId = dto.hydrobasinsId ?? 'HB06-0000000000';
    const baselineSpecCid = dto.baselineSpecCid ?? `ipfs://baseline-${project.id}`;
    const vintageYear = dto.vintageYear ?? new Date().getUTCFullYear();
    const annualCapM3 =
      dto.annualCapM3 ?? Math.max(1000, Math.round(Number(project.areaHectares) * 50));

    const { txHash, projectIdHex, creditTokenAddress } = await this.stellarService.registerProject(
      registryId,
      {
        name: project.name.slice(0, 128),
        tokenSymbol,
        hydrobasinsId,
        latitude: Number(project.latitude),
        longitude: Number(project.longitude),
        methodologyId,
        baselineSpecCid,
        ownerAddress,
        areaHectares: Number(project.areaHectares),
        vintageYear,
        annualCapM3,
      },
    );

    project.contractId = projectIdHex;
    project.creditTokenAddress = creditTokenAddress;
    project.methodology = methodologyId;
    if (project.status === ProjectStatus.DRAFT) {
      project.status = ProjectStatus.REGISTERED;
    }

    const saved = await this.projectRepo.save(project);
    this.logger.log(
      `Project ${project.id} registered on-chain (id=${projectIdHex}, token=${creditTokenAddress}, tx=${txHash})`,
    );
    return saved;
  }

  async findAll(query: QueryProjectsDto): Promise<PaginatedList<Project>> {
    const qb = this.projectRepo.createQueryBuilder('project');

    if (query.status) {
      qb.andWhere('project.status = :status', { status: query.status });
    }

    if (query.methodology) {
      qb.andWhere('project.methodology = :methodology', { methodology: query.methodology });
    }

    if (query.ownerId) {
      qb.andWhere('project.owner_id = :ownerId', { ownerId: query.ownerId });
    }

    if (query.search) {
      const search = `%${query.search}%`;
      qb.andWhere(
        new Brackets((qb) => {
          qb.where('project.name ILIKE :search', { search }).orWhere(
            'project.description ILIKE :search',
            { search },
          );
        }),
      );
    }

    if (query.lat !== undefined && query.lng !== undefined && query.radius !== undefined) {
      const kmPerDegree = 111.32;
      const latDelta = query.radius / kmPerDegree;
      const lngDelta = query.radius / (kmPerDegree * Math.cos((query.lat * Math.PI) / 180));
      qb.andWhere('project.latitude BETWEEN :latMin AND :latMax', {
        latMin: query.lat - latDelta,
        latMax: query.lat + latDelta,
      });
      qb.andWhere('project.longitude BETWEEN :lngMin AND :lngMax', {
        lngMin: query.lng - lngDelta,
        lngMax: query.lng + lngDelta,
      });
    }

    const cols = this.resolveKeyset(query.sortBy, query.sortOrder);

    return paginate(qb, cols, {
      cursor: query.cursor,
      page: query.page,
      limit: query.limit,
    });
  }

  /**
   * Map a caller-supplied sort column (snake_case SQL name from the allowlist)
   * to a {@link KeysetColumns} descriptor understood by the `paginate()` helper.
   *
   * The allowlist doubles as a validation guard — any unknown column silently
   * falls back to `created_at` so that injection via the `sortBy` query
   * parameter is impossible.
   *
   * `sortProperty` must be the *entity property name* (camelCase) that TypeORM
   * reads back off a result row, because `paginate()` uses it to extract the
   * cursor value from the last returned entity.
   */
  private resolveKeyset(sortBy?: string, sortOrder?: SortOrder): KeysetColumns<Project> {
    /**
     * Maps SQL column name (used in ORDER BY expressions) → entity property
     * (used to read the cursor value off a result row).
     */
    const SORT_COLUMN_MAP: Record<string, keyof Project> = {
      name: 'name',
      status: 'status',
      methodology: 'methodology',
      area_hectares: 'areaHectares',
      created_at: 'createdAt',
      updated_at: 'updatedAt',
      latitude: 'latitude',
      longitude: 'longitude',
    };

    const sqlColumn = sortBy !== undefined && sortBy in SORT_COLUMN_MAP ? sortBy : 'created_at';
    const sortProperty = SORT_COLUMN_MAP[sqlColumn];
    const direction: SortDirection = sortOrder === SortOrder.ASC ? 'ASC' : 'DESC';

    return {
      alias: 'project',
      sortColumn: `project.${sqlColumn}`,
      sortProperty,
      direction,
    };
  }

  async countByOwner(ownerId: string): Promise<number> {
    return this.projectRepo.count({ where: { ownerId } });
  }

  async count(): Promise<number> {
    return this.projectRepo.count();
  }

  async remove(id: string, userId: string, callerRole?: UserRole, force = false): Promise<void> {
    const project = await this.findById(id);

    const isAdmin = callerRole !== undefined && ADMIN_ROLES.includes(callerRole);

    if (!isAdmin && project.ownerId !== userId) {
      throw new ForbiddenException('You can only delete your own projects');
    }

    if (isAdmin && project.ownerId !== userId) {
      this.logger.warn(
        `Admin override: user ${userId} (role=${callerRole}) deleted project ${id} owned by ${project.ownerId}`,
      );
    }

    // Guard: block deletion if the project has any confirmed on-chain retirements.
    const confirmedRetirements = await this.retirementRepo.count({
      where: { projectId: id, txHash: Not(IsNull()) },
    });
    if (confirmedRetirements > 0) {
      throw new ConflictException(
        'Cannot delete a project with confirmed retirements. Financial records must be retained.',
      );
    }

    if (force && isAdmin) {
      // Hard delete — only admins may force-delete a project with no financial records.
      this.logger.warn(
        `Force hard-delete: user ${userId} (role=${callerRole}) permanently deleted project ${id}`,
      );
      await this.projectRepo.remove(project);
    } else {
      // Soft delete — sets deletedAt and isActive = false.
      project.isActive = false;
      await this.projectRepo.save(project);
      await this.projectRepo.softRemove(project);
    }
  }
}
