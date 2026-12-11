import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Computes aggregated summary + SLA duration metrics in a single issue query pass
   * to avoid duplicate table scans.
   */
  private async computeReportSnapshot(projectId?: string) {
    const where = projectId ? { projectId } : {};

    const [issues, settingsRow] = await Promise.all([
      this.prisma.issue.findMany({
        where,
        select: {
          id: true,
          status: true,
          priority: true,
          supportLevel: true,
          isEscalated: true,
          responseSLAHours: true,
          resolutionSLAHours: true,
          firstRespondedAt: true,
          resolvedAt: true,
          createdDate: true,
          projectId: true,
          project: {
            select: {
              id: true,
              name: true,
              key: true,
            },
          },
        },
      }),
      this.prisma.settings?.findUnique
        ? this.prisma.settings.findUnique({ where: { id: 'singleton' } })
        : Promise.resolve(null),
    ]);

    const configuredWarningHours = Number((settingsRow?.slaSettings as any)?.warningThresholdHours);
    const hasConfiguredWarning = Number.isFinite(configuredWarningHours) && configuredWarningHours > 0;

    const now = Date.now();
    let totalBreached = 0;
    let totalAtRisk = 0;
    let totalWithinSLA = 0;
    let totalEscalated = 0;
    let totalResMs = 0;
    let resolvedCount = 0;
    let totalRespMs = 0;
    let respCount = 0;

    const statusCounts: Record<string, number> = {
      Open: 0,
      To_Do: 0,
      In_Progress: 0,
      In_Review: 0,
      Testing: 0,
      Blocked: 0,
      Resolved: 0,
      Closed: 0,
    };

    const priorityCounts: Record<string, number> = {
      Highest: 0,
      High: 0,
      Medium: 0,
      Low: 0,
      Lowest: 0,
    };

    const tierCounts: Record<string, number> = {
      L1: 0,
      L2: 0,
      L3: 0,
    };

    const projectMap = new Map<string, { id: string; name: string; key: string; total: number; resolved: number }>();

    for (const issue of issues) {
      if (statusCounts[issue.status] !== undefined) {
        statusCounts[issue.status]++;
      }
      if (priorityCounts[issue.priority] !== undefined) {
        priorityCounts[issue.priority]++;
      }
      if (tierCounts[issue.supportLevel] !== undefined) {
        tierCounts[issue.supportLevel]++;
      }
      if (issue.isEscalated) {
        totalEscalated++;
      }

      if (issue.project) {
        const pId = issue.project.id;
        if (!projectMap.has(pId)) {
          projectMap.set(pId, {
            id: pId,
            name: issue.project.name,
            key: issue.project.key,
            total: 0,
            resolved: 0,
          });
        }
        const pStat = projectMap.get(pId)!;
        pStat.total++;
        if (issue.status === 'Resolved' || issue.status === 'Closed') {
          pStat.resolved++;
        }
      }

      const createdMs = issue.createdDate.getTime();
      const responseHours = issue.responseSLAHours || 4;
      const slaHours = issue.resolutionSLAHours || 24;
      const responseLimitMs = responseHours * 3600000;
      const slaLimitMs = slaHours * 3600000;

      const effectiveResponseEndMs = issue.firstRespondedAt
        ? issue.firstRespondedAt.getTime()
        : issue.resolvedAt
          ? issue.resolvedAt.getTime()
          : now;
      const isResponseBreached = effectiveResponseEndMs - createdMs > responseLimitMs;

      if (issue.resolvedAt) {
        const durationMs = issue.resolvedAt.getTime() - createdMs;
        if (durationMs > slaLimitMs || isResponseBreached) {
          totalBreached++;
        } else {
          totalWithinSLA++;
        }
      } else {
        const elapsedMs = now - createdMs;
        const remainingMs = slaLimitMs - elapsedMs;
        if (elapsedMs > slaLimitMs || isResponseBreached) {
          totalBreached++;
        } else if (
          hasConfiguredWarning
            ? remainingMs < configuredWarningHours * 3600000
            : elapsedMs > slaLimitMs * 0.75
        ) {
          totalAtRisk++;
        } else {
          totalWithinSLA++;
        }
      }

      if ((issue.status === 'Resolved' || issue.status === 'Closed') && issue.resolvedAt) {
        resolvedCount++;
        totalResMs += issue.resolvedAt.getTime() - createdMs;
        if (issue.firstRespondedAt) {
          totalRespMs += issue.firstRespondedAt.getTime() - createdMs;
          respCount++;
        }
      }
    }

    const totalIssues = issues.length;
    const complianceRate = totalIssues > 0
      ? Math.round(((totalIssues - totalBreached) / totalIssues) * 100)
      : 100;
    const avgResolutionHours = resolvedCount > 0
      ? Math.round((totalResMs / resolvedCount / 3600000) * 10) / 10
      : 0;
    const avgResponseHours = respCount > 0
      ? Math.round((totalRespMs / respCount / 3600000) * 10) / 10
      : 0;

    return {
      summary: {
        total: totalIssues,
        breached: totalBreached,
        atRisk: totalAtRisk,
        within: totalWithinSLA,
        escalated: totalEscalated,
        complianceRate,
        statusCounts,
        priorityCounts,
        tierCounts,
        projects: Array.from(projectMap.values()),
      },
      avgResolutionHours,
      avgResponseHours,
      resolvedCount,
    };
  }

  /**
   * Aggregate high-level summary metrics across issues and projects.
   */
  async getSummary(projectId?: string) {
    const { summary } = await this.computeReportSnapshot(projectId);
    return summary;
  }

  /**
   * Detailed SLA performance metrics computed from a single report snapshot query.
   */
  async getSlaMetrics(projectId?: string) {
    const { summary, avgResolutionHours, avgResponseHours, resolvedCount } =
      await this.computeReportSnapshot(projectId);

    return {
      ...summary,
      avgResolutionHours,
      avgResponseHours,
      resolvedCount,
    };
  }
}

