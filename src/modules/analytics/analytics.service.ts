import { Injectable, Logger, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Project, ProjectStatus } from '../projects/entities/project.entity';
import { Retirement } from '../credits/entities/retirement.entity';
import { ReadingBatch, BatchStatus } from '../sensors/entities/reading-batch.entity';
import { User } from '../users/entities/user.entity';
import { OracleSubmission, SubmissionStatus } from '../oracle/entities/oracle-submission.entity';
import { RedisCacheService } from './redis-cache.service';

export interface OracleNodeHealth {
  nodeId: string;
  nodeAddress: string;
  status: 'online' | 'degraded' | 'offline';
  uptimePct: number;
  successRate: number;
  avgLatencyMs: number;
  submissionCount: number;
  missedSubmissions: number;
  lastSubmissionAt: string;
}

export interface OracleTimeseriesPoint {
  timestamp: string;
  success: number;
  failed: number;
  latencyMs: number;
  uptimePct: number;
}

export interface OracleAnomaly {
  id: string;
  nodeId: string;
  nodeAddress: string;
  type: 'missed_submission' | 'high_latency' | 'low_success_rate';
  severity: 'info' | 'warning' | 'critical';
  message: string;
  detectedAt: string;
}

@Injectable()
export class AnalyticsService {
  private readonly logger = new Logger(AnalyticsService.name);

  constructor(
    @InjectRepository(Project)
    private projectRepository: Repository<Project>,
    @InjectRepository(Retirement)
    private retirementRepository: Repository<Retirement>,
    @InjectRepository(ReadingBatch)
    private readingBatchRepository: Repository<ReadingBatch>,
    @InjectRepository(User)
    private userRepository: Repository<User>,
    private readonly cacheService: RedisCacheService,
    @Optional()
    @InjectRepository(OracleSubmission)
    private oracleSubmissionRepository?: Repository<OracleSubmission>,
  ) {}

  private async getFromCache<T>(key: string): Promise<T | null> {
    return this.cacheService.get<T>(key);
  }

  private async setCache(key: string, data: unknown): Promise<void> {
    await this.cacheService.set(key, data);
  }

  async clearCache(): Promise<void> {
    await this.cacheService.clear('analytics:*');
  }

  async getOverview() {
    const cacheKey = 'analytics:overview';
    const cached = await this.getFromCache<{
      totalProjects: number;
      activeProjects: number;
      totalCreditsMinted: number;
      totalCreditsRetired: number;
    }>(cacheKey);
    if (cached) {
      return cached;
    }

    const totalProjects = await this.projectRepository.count();
    const activeProjects = await this.projectRepository.count({
      where: { status: ProjectStatus.ACTIVE },
    });

    const creditsMintedResult = await this.readingBatchRepository
      .createQueryBuilder('batch')
      .select('SUM(batch.creditsGenerated)', 'total')
      .where('batch.status = :status', { status: BatchStatus.CONFIRMED })
      .getRawOne();

    const creditsRetiredResult = await this.retirementRepository
      .createQueryBuilder('retirement')
      .select('SUM(retirement.amount)', 'total')
      .getRawOne();

    const result = {
      totalProjects,
      activeProjects,
      totalCreditsMinted: parseFloat(creditsMintedResult?.total || '0'),
      totalCreditsRetired: parseFloat(creditsRetiredResult?.total || '0'),
    };

    await this.setCache(cacheKey, result);
    return result;
  }

  async getCreditsOverTime() {
    const cacheKey = 'analytics:credits-over-time';
    const cached = await this.getFromCache<{
      minted: Array<{ month: string; amount: number }>;
      retired: Array<{ month: string; amount: number }>;
    }>(cacheKey);
    if (cached) {
      return cached;
    }

    const last6Months = new Date();
    last6Months.setMonth(last6Months.getMonth() - 6);

    const minted = await this.readingBatchRepository
      .createQueryBuilder('batch')
      .select("DATE_TRUNC('month', batch.confirmed_at)", 'month')
      .addSelect('SUM(batch.credits_generated)', 'amount')
      .where('batch.status = :status', { status: BatchStatus.CONFIRMED })
      .andWhere('batch.confirmed_at >= :date', { date: last6Months })
      .groupBy('month')
      .orderBy('month', 'ASC')
      .getRawMany();

    const retired = await this.retirementRepository
      .createQueryBuilder('retirement')
      .select("DATE_TRUNC('month', retirement.retired_at)", 'month')
      .addSelect('SUM(retirement.amount)', 'amount')
      .where('retirement.retired_at >= :date', { date: last6Months })
      .groupBy('month')
      .orderBy('month', 'ASC')
      .getRawMany();

    const result = {
      minted: minted.map((m) => ({ month: m.month, amount: parseFloat(m.amount) })),
      retired: retired.map((r) => ({ month: r.month, amount: parseFloat(r.amount) })),
    };

    await this.setCache(cacheKey, result);
    return result;
  }

  async getProjectDistribution() {
    const cacheKey = 'analytics:project-distribution';
    const cached = await this.getFromCache<{
      byStatus: Array<{ status: string; count: number }>;
      byMethodology: Array<{ methodology: string; count: number }>;
    }>(cacheKey);
    if (cached) {
      return cached;
    }

    const byStatus = await this.projectRepository
      .createQueryBuilder('project')
      .select('project.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .groupBy('project.status')
      .getRawMany();

    const byMethodology = await this.projectRepository
      .createQueryBuilder('project')
      .select('project.methodology', 'methodology')
      .addSelect('COUNT(*)', 'count')
      .groupBy('project.methodology')
      .getRawMany();

    const result = {
      byStatus: byStatus.map((s) => ({ status: s.status, count: parseInt(s.count) })),
      byMethodology: byMethodology.map((m) => ({
        methodology: m.methodology,
        count: parseInt(m.count),
      })),
    };

    await this.setCache(cacheKey, result);
    return result;
  }

  async getRetirementByPurpose() {
    const cacheKey = 'analytics:retirement-by-purpose';
    const cached = await this.getFromCache<Array<{ purpose: string; amount: number }>>(cacheKey);
    if (cached) {
      return cached;
    }

    const result = await this.retirementRepository
      .createQueryBuilder('retirement')
      .select('retirement.purpose', 'purpose')
      .addSelect('SUM(retirement.amount)', 'amount')
      .groupBy('retirement.purpose')
      .getRawMany();

    const mapped = result.map((r) => ({
      purpose: r.purpose,
      amount: parseFloat(r.amount),
    }));

    await this.setCache(cacheKey, mapped);
    return mapped;
  }

  async getTopProjects(limit: number = 5) {
    const cacheKey = `analytics:top-projects:${limit}`;
    const cached =
      await this.getFromCache<Array<{ id: string; name: string; totalGenerated: number }>>(
        cacheKey,
      );
    if (cached) {
      return cached;
    }

    const result = await this.readingBatchRepository
      .createQueryBuilder('batch')
      .innerJoin('batch.project', 'project')
      .select('project.id', 'id')
      .addSelect('project.name', 'name')
      .addSelect('SUM(batch.credits_generated)', 'totalGenerated')
      .where('batch.status = :status', { status: BatchStatus.CONFIRMED })
      .groupBy('project.id')
      .addGroupBy('project.name')
      .orderBy('"totalGenerated"', 'DESC')
      .limit(limit)
      .getRawMany();

    const mapped = result.map((r) => ({
      id: r.id,
      name: r.name,
      totalGenerated: parseFloat(r.totalGenerated),
    }));

    await this.setCache(cacheKey, mapped);
    return mapped;
  }

  async getTopRetirees(limit: number = 5) {
    const cacheKey = `analytics:top-retirees:${limit}`;
    const cached =
      await this.getFromCache<Array<{ id: string; name: string; totalRetired: number }>>(cacheKey);
    if (cached) {
      return cached;
    }

    const result = await this.retirementRepository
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

    const mapped = result.map((r) => ({
      id: r.id,
      name: r.name,
      totalRetired: parseFloat(r.totalRetired),
    }));

    await this.setCache(cacheKey, mapped);
    return mapped;
  }

  async getOracleNodes(): Promise<OracleNodeHealth[]> {
    if (!this.oracleSubmissionRepository) {
      return [];
    }

    const rows = await this.oracleSubmissionRepository
      .createQueryBuilder('submission')
      .select('submission.oracle_address', 'oracleAddress')
      .addSelect('COUNT(*)', 'total')
      .addSelect(`SUM(CASE WHEN submission.status = :confirmed THEN 1 ELSE 0 END)`, 'confirmed')
      .addSelect(`SUM(CASE WHEN submission.status = :failed THEN 1 ELSE 0 END)`, 'failed')
      .addSelect('MAX(submission.created_at)', 'lastSubmissionAt')
      .addSelect(
        'AVG(GREATEST(0, EXTRACT(EPOCH FROM (submission.updated_at - submission.created_at)) * 1000))',
        'avgLatencyMs',
      )
      .setParameters({
        confirmed: SubmissionStatus.CONFIRMED,
        failed: SubmissionStatus.FAILED,
      })
      .groupBy('submission.oracle_address')
      .orderBy('total', 'DESC')
      .getRawMany<{
        oracleAddress: string;
        total: string;
        confirmed: string;
        failed: string;
        lastSubmissionAt: Date | string;
        avgLatencyMs: string | null;
      }>();

    const now = Date.now();
    const staleMs = 24 * 60 * 60 * 1000;

    return rows.map((row) => {
      const submissionCount = parseInt(row.total, 10) || 0;
      const confirmed = parseInt(row.confirmed, 10) || 0;
      const missedSubmissions = parseInt(row.failed, 10) || 0;
      const successRate =
        submissionCount > 0 ? Math.round((confirmed / submissionCount) * 1000) / 10 : 0;
      const lastDate = row.lastSubmissionAt ? new Date(row.lastSubmissionAt) : new Date(0);
      const isOffline = now - lastDate.getTime() > staleMs;
      const status: OracleNodeHealth['status'] = isOffline
        ? 'offline'
        : successRate < 90
          ? 'degraded'
          : 'online';
      const avgLatencyMs = Math.round(parseFloat(row.avgLatencyMs ?? '0') || 0);
      const uptimePct = isOffline
        ? Math.min(successRate, 60)
        : Math.max(0, Math.min(100, successRate));

      return {
        nodeId: row.oracleAddress,
        nodeAddress: row.oracleAddress,
        status,
        uptimePct,
        successRate,
        avgLatencyMs,
        submissionCount,
        missedSubmissions,
        lastSubmissionAt: lastDate.toISOString(),
      };
    });
  }

  async getOracleTimeseries(days = 30, nodeId?: string): Promise<OracleTimeseriesPoint[]> {
    if (!this.oracleSubmissionRepository) {
      return [];
    }
    const safeDays = Math.max(1, Math.min(365, Math.floor(Number(days) || 30)));
    const since = new Date(Date.now() - safeDays * 24 * 60 * 60 * 1000);

    const qb = this.oracleSubmissionRepository
      .createQueryBuilder('submission')
      .select(`DATE_TRUNC('day', submission.created_at)`, 'day')
      .addSelect(`SUM(CASE WHEN submission.status = :confirmed THEN 1 ELSE 0 END)`, 'success')
      .addSelect(`SUM(CASE WHEN submission.status = :failed THEN 1 ELSE 0 END)`, 'failed')
      .addSelect(
        'AVG(GREATEST(0, EXTRACT(EPOCH FROM (submission.updated_at - submission.created_at)) * 1000))',
        'latencyMs',
      )
      .where('submission.created_at >= :since', { since })
      .setParameters({
        confirmed: SubmissionStatus.CONFIRMED,
        failed: SubmissionStatus.FAILED,
      });

    if (nodeId) {
      qb.andWhere('submission.oracle_address = :nodeId', { nodeId });
    }

    const rows = await qb.groupBy('day').orderBy('day', 'ASC').getRawMany<{
      day: Date | string;
      success: string;
      failed: string;
      latencyMs: string | null;
    }>();

    return rows.map((row) => {
      const success = parseInt(row.success, 10) || 0;
      const failed = parseInt(row.failed, 10) || 0;
      const total = success + failed;
      return {
        timestamp: new Date(row.day).toISOString(),
        success,
        failed,
        latencyMs: Math.round(parseFloat(row.latencyMs ?? '0') || 0),
        uptimePct: total > 0 ? Math.round((success / total) * 1000) / 10 : 100,
      };
    });
  }

  async getOracleSubmissions(query: {
    page?: number;
    limit?: number;
    nodeId?: string;
    status?: string;
  }) {
    const page = Math.max(1, Math.floor(Number(query.page) || 1));
    const limit = Math.max(1, Math.min(100, Math.floor(Number(query.limit) || 10)));

    if (!this.oracleSubmissionRepository) {
      return { data: [], page, totalPages: 1, total: 0 };
    }

    const qb = this.oracleSubmissionRepository
      .createQueryBuilder('submission')
      .orderBy('submission.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    if (query.nodeId) {
      qb.andWhere('submission.oracle_address = :nodeId', { nodeId: query.nodeId });
    }
    if (query.status === 'success') {
      qb.andWhere('submission.status = :status', { status: SubmissionStatus.CONFIRMED });
    } else if (query.status === 'failed') {
      qb.andWhere('submission.status = :status', { status: SubmissionStatus.FAILED });
    }

    const [items, total] = await qb.getManyAndCount();
    return {
      data: items.map((s) => ({
        id: s.id,
        nodeId: s.oracleAddress,
        nodeAddress: s.oracleAddress,
        projectId: s.projectId,
        status: s.status === SubmissionStatus.FAILED ? ('failed' as const) : ('success' as const),
        latencyMs: Math.max(
          0,
          Math.round(new Date(s.updatedAt).getTime() - new Date(s.createdAt).getTime()),
        ),
        txHash: s.txHash || undefined,
        createdAt: new Date(s.createdAt).toISOString(),
      })),
      page,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      total,
    };
  }

  async getOracleAnomalies(nodeId?: string): Promise<OracleAnomaly[]> {
    const nodes = await this.getOracleNodes();
    const filtered = nodeId ? nodes.filter((n) => n.nodeId === nodeId) : nodes;
    const anomalies: OracleAnomaly[] = [];
    const detectedAt = new Date().toISOString();

    for (const node of filtered) {
      if (node.missedSubmissions >= 10 || node.status === 'offline') {
        anomalies.push({
          id: `anom-${node.nodeId}-missed`,
          nodeId: node.nodeId,
          nodeAddress: node.nodeAddress,
          type: 'missed_submission',
          severity: 'critical',
          message:
            node.status === 'offline'
              ? `${node.nodeAddress} has not submitted within the last 24 hours.`
              : `${node.nodeAddress} has ${node.missedSubmissions} failed submissions.`,
          detectedAt,
        });
      }
      if (node.avgLatencyMs > 800) {
        anomalies.push({
          id: `anom-${node.nodeId}-latency`,
          nodeId: node.nodeId,
          nodeAddress: node.nodeAddress,
          type: 'high_latency',
          severity: 'warning',
          message: `${node.nodeAddress} average latency is ${node.avgLatencyMs}ms (threshold 800ms).`,
          detectedAt,
        });
      }
      if (node.successRate < 90 && node.status !== 'offline') {
        anomalies.push({
          id: `anom-${node.nodeId}-success`,
          nodeId: node.nodeId,
          nodeAddress: node.nodeAddress,
          type: 'low_success_rate',
          severity: 'warning',
          message: `${node.nodeAddress} success rate is ${node.successRate}% (threshold 90%).`,
          detectedAt,
        });
      }
    }

    return anomalies;
  }
}
