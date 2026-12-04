import { Injectable, Logger } from '@nestjs/common';
import { AlertRule, AlertScope, AlertSeverity, AlertStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { validatePublicHttpUrl } from '../common/network.utils';

export interface MeterWithHierarchy {
  id: string;
  serialNumber: string;
  name: string;
  departmentId: string;
  departmentName: string;
  floorId: string;
  floorName: string;
  buildingId: string;
  buildingName: string;
  orgId: string;
}

export interface IngestedReadingPoint {
  meterId: string;
  value: number;
  cost: number;
  carbonKg: number;
  timestamp: Date;
}

export interface TriggeredAlertSummary {
  ruleId: string;
  meterId: string;
  severity: AlertSeverity;
  title: string;
  message: string;
  actualValue: number;
  triggeredAt: string;
}

interface BaselineStats {
  count: number;
  mean: number;
  stdDev: number;
}

@Injectable()
export class AnomalyEngineService {
  private readonly logger = new Logger(AnomalyEngineService.name);

  constructor(private readonly prisma: PrismaService) {}

  private ruleMatchesMeter(rule: AlertRule, meter: MeterWithHierarchy): boolean {
    if (rule.orgId !== meter.orgId) return false;
    if (rule.scope === AlertScope.ORG) return true;
    if (!rule.scopeId) return true;

    const target = rule.scopeId.trim();
    switch (rule.scope) {
      case AlertScope.BUILDING:
        return target === meter.buildingId || target === meter.buildingName;
      case AlertScope.FLOOR:
        return target === meter.floorId || target === meter.floorName;
      case AlertScope.DEPARTMENT:
        return target === meter.departmentId || target === meter.departmentName;
      case AlertScope.METER:
        return (
          target === meter.id ||
          target === meter.serialNumber ||
          target === meter.name
        );
      default:
        return false;
    }
  }

  private computeStats(values: number[]): BaselineStats {
    const count = values.length;
    if (count === 0) return { count: 0, mean: 0, stdDev: 0 };

    const mean = values.reduce((sum, v) => sum + v, 0) / count;
    const variance =
      values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / count;
    return {
      count,
      mean,
      stdDev: Math.sqrt(variance),
    };
  }

  private isZScoreRule(rule: AlertRule): boolean {
    return (
      rule.metric === 'Z_SCORE_SPIKE' || rule.condition === 'ANOMALY_ZSCORE'
    );
  }

  async evaluateBatch(params: {
    orgId: string;
    orgZScoreThreshold: number;
    webhookUrl: string | null;
    metersById: Map<string, MeterWithHierarchy>;
    readings: IngestedReadingPoint[];
  }): Promise<TriggeredAlertSummary[]> {
    const { orgId, orgZScoreThreshold, webhookUrl, metersById, readings } =
      params;

    if (readings.length === 0) return [];

    const activeRules = await this.prisma.alertRule.findMany({
      where: { orgId, isActive: true },
    });

    if (activeRules.length === 0) return [];

    const hasZScoreRule = activeRules.some((r) => this.isZScoreRule(r));
    const statsByMeter = new Map<string, BaselineStats>();

    if (hasZScoreRule) {
      const uniqueMeterIds = Array.from(
        new Set(readings.map((r) => r.meterId)),
      );
      const earliestBatchTs = readings.reduce(
        (min, r) => (r.timestamp < min ? r.timestamp : min),
        readings[0].timestamp,
      );
      const thirtyDaysBefore = new Date(
        earliestBatchTs.getTime() - 30 * 24 * 3600 * 1000,
      );

      const baselineRows = await this.prisma.reading.findMany({
        where: {
          meterId: { in: uniqueMeterIds },
          timestamp: { gte: thirtyDaysBefore, lt: earliestBatchTs },
        },
        select: { meterId: true, value: true },
      });

      const grouped = new Map<string, number[]>();
      for (const row of baselineRows) {
        const list = grouped.get(row.meterId) ?? [];
        list.push(row.value);
        grouped.set(row.meterId, list);
      }

      for (const [meterId, values] of grouped.entries()) {
        statsByMeter.set(meterId, this.computeStats(values));
      }
    }

    const alertsToCreate: Array<{
      ruleId: string;
      severity: AlertSeverity;
      status: AlertStatus;
      title: string;
      message: string;
      actualValue: number;
      triggeredAt: Date;
    }> = [];
    const triggeredSummaries: TriggeredAlertSummary[] = [];

    for (const reading of readings) {
      const meter = metersById.get(reading.meterId);
      if (!meter) continue;

      for (const rule of activeRules) {
        if (!this.ruleMatchesMeter(rule, meter)) continue;

        if (this.isZScoreRule(rule)) {
          const stats = statsByMeter.get(meter.id);
          const thresholdSigma =
            rule.threshold > 0 ? rule.threshold : orgZScoreThreshold;

          if (!stats || stats.count < 5 || stats.stdDev <= 0.01) {
            continue;
          }

          const zScore = (reading.value - stats.mean) / stats.stdDev;
          if (zScore >= thresholdSigma) {
            const severity =
              zScore >= thresholdSigma + 1.0
                ? AlertSeverity.CRITICAL
                : AlertSeverity.WARNING;
            const title = `Z-Score Anomaly Surge (+${zScore.toFixed(1)}σ)`;
            const message = `${meter.buildingName} • ${meter.name} (${meter.serialNumber}) recorded ${reading.value.toFixed(1)} kWh vs 30-day mean ${stats.mean.toFixed(1)} kWh (σ=${stats.stdDev.toFixed(1)}).`;

            alertsToCreate.push({
              ruleId: rule.id,
              severity,
              status: AlertStatus.NEW,
              title,
              message,
              actualValue: reading.value,
              triggeredAt: reading.timestamp,
            });
            triggeredSummaries.push({
              ruleId: rule.id,
              meterId: meter.id,
              severity,
              title,
              message,
              actualValue: reading.value,
              triggeredAt: reading.timestamp.toISOString(),
            });
          }
          continue;
        }

        // Standard threshold rules (CONSUMPTION, HOURLY_CONSUMPTION, PEAK_DEMAND, COST)
        const metricValue =
          rule.metric === 'COST' ? reading.cost : reading.value;
        const unitLabel = rule.metric === 'COST' ? 'cost units' : 'kWh';
        const isLessThan =
          rule.condition === 'LT' || rule.condition === 'LESS_THAN';

        const violated = isLessThan
          ? metricValue < rule.threshold
          : metricValue > rule.threshold;

        if (violated) {
          const severity =
            !isLessThan && metricValue >= rule.threshold * 1.5
              ? AlertSeverity.CRITICAL
              : AlertSeverity.WARNING;
          const comparator = isLessThan ? '<' : '>';
          const title = `${rule.name} (${comparator} ${rule.threshold} ${unitLabel})`;
          const message = `${meter.buildingName} • ${meter.name} (${meter.serialNumber}) reported ${metricValue.toFixed(1)} ${unitLabel} against rule threshold ${rule.threshold}.`;

          alertsToCreate.push({
            ruleId: rule.id,
            severity,
            status: AlertStatus.NEW,
            title,
            message,
            actualValue: metricValue,
            triggeredAt: reading.timestamp,
          });
          triggeredSummaries.push({
            ruleId: rule.id,
            meterId: meter.id,
            severity,
            title,
            message,
            actualValue: metricValue,
            triggeredAt: reading.timestamp.toISOString(),
          });
        }
      }
    }

    if (alertsToCreate.length > 0) {
      await this.prisma.alertEvent.createMany({
        data: alertsToCreate,
      });

      await this.dispatchWebhook(orgId, webhookUrl, triggeredSummaries);
    }

    return triggeredSummaries;
  }

  private async dispatchWebhook(
    orgId: string,
    webhookUrl: string | null,
    alerts: TriggeredAlertSummary[],
  ): Promise<void> {
    if (!webhookUrl) return;
    const parsed = validatePublicHttpUrl(webhookUrl);
    if (!parsed) return;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);

    try {
      await fetch(parsed.toString(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          event: 'GRIDSENSE_ALERTS_TRIGGERED',
          orgId,
          count: alerts.length,
          alerts: alerts.slice(0, 20),
          dispatchedAt: new Date().toISOString(),
        }),
        signal: controller.signal,
      });
    } catch (err: unknown) {
      this.logger.warn(
        `Webhook dispatch failed for org ${orgId}: ${err instanceof Error ? err.message : 'unknown error'}`,
      );
    } finally {
      clearTimeout(timer);
    }
  }
}
