import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { isInPeakWindow } from '../common/tariff.utils';
import { ReportTypeValue } from './dto/report-query.dto';

export interface ParsedPeriod {
  key: string;
  label: string;
  start: Date;
  end: Date;
  daysInPeriod: number;
}

export interface BuildingAllocationItem {
  id: string;
  buildingName: string;
  consumptionKwh: number;
  cost: number;
  carbonKg: number;
  sharePercent: number;
  peakKw: number;
  efficiencyRating: string;
}

export interface ExecutiveReportPayload {
  reportId: string;
  title: string;
  type: ReportTypeValue;
  periodLabel: string;
  generatedAt: string;
  organization: {
    id: string;
    name: string;
    slug: string;
    industry: string | null;
    ratePerKwh: number;
    currency: string;
    createdAt: string;
  };
  preparedBy: string;
  executiveSummary: string;
  totalConsumptionKwh: number;
  totalCost: number;
  totalCarbonTons: number;
  peakDemandKw: number;
  savingsAchievedCost: number;
  buildingAllocations: BuildingAllocationItem[];
}

export interface ArchiveReportItem {
  id: string;
  title: string;
  type: ReportTypeValue;
  period: string;
  format: 'PDF' | 'CSV' | 'JSON';
  sizeKb: number;
  generatedAt: string;
  author: string;
  status: 'READY';
  downloadUrl: string;
}

const REPORT_TITLES: Record<ReportTypeValue, string> = {
  MONTHLY_AUDIT: 'Energy Consumption & Tariff Compliance Audit',
  PEAK_TARIFF: 'Peak vs. Off-Peak Tariff Variance Analysis',
  CARBON_COMPLIANCE: 'Carbon Footprint & ESG Compliance Report',
  DEPARTMENT_INVOICE: 'Facility Energy Allocation & Cost Ledger',
};

const REPORT_CODE_SUFFIX: Record<ReportTypeValue, string> = {
  MONTHLY_AUDIT: 'AUDIT',
  PEAK_TARIFF: 'TARIFF',
  CARBON_COMPLIANCE: 'ESG',
  DEPARTMENT_INVOICE: 'LEDGER',
};

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  parsePeriod(period: string): ParsedPeriod {
    const monthMatch = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(period);
    if (monthMatch) {
      const year = Number(monthMatch[1]);
      const monthIndex = Number(monthMatch[2]) - 1;
      const start = new Date(Date.UTC(year, monthIndex, 1, 0, 0, 0, 0));
      const end = new Date(Date.UTC(year, monthIndex + 1, 1, 0, 0, 0, 0));
      const daysInPeriod = Math.round(
        (end.getTime() - start.getTime()) / (24 * 3600 * 1000),
      );
      const label = new Intl.DateTimeFormat('en-US', {
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
      }).format(start);

      return { key: period, label, start, end, daysInPeriod };
    }

    const quarterMatch = /^(\d{4})-Q([1-4])$/.exec(period);
    if (quarterMatch) {
      const year = Number(quarterMatch[1]);
      const quarter = Number(quarterMatch[2]);
      const startMonth = (quarter - 1) * 3;
      const start = new Date(Date.UTC(year, startMonth, 1, 0, 0, 0, 0));
      const end = new Date(Date.UTC(year, startMonth + 3, 1, 0, 0, 0, 0));
      const daysInPeriod = Math.round(
        (end.getTime() - start.getTime()) / (24 * 3600 * 1000),
      );
      const quarterMonthLabels = ['Jan - Mar', 'Apr - Jun', 'Jul - Sep', 'Oct - Dec'];

      return {
        key: period,
        label: `Q${quarter} ${year} (${quarterMonthLabels[quarter - 1]})`,
        start,
        end,
        daysInPeriod,
      };
    }

    throw new BadRequestException(
      'Invalid period format. Expected YYYY-MM or YYYY-Q[1-4].',
    );
  }

  private async resolveDefaultPeriod(orgId: string): Promise<string> {
    const latest = await this.prisma.reading.findFirst({
      where: { meter: { department: { floor: { building: { orgId } } } } },
      orderBy: { timestamp: 'desc' },
      select: { timestamp: true },
    });
    const ref = latest?.timestamp || new Date();
    const year = ref.getUTCFullYear();
    const month = String(ref.getUTCMonth() + 1).padStart(2, '0');
    return `${year}-${month}`;
  }

  private computeEfficiencyRating(
    consumptionKwh: number,
    totalAreaSqft: number | null,
    activeDays: number,
  ): string {
    if (consumptionKwh <= 0) return 'N/A';
    const areaM2 = totalAreaSqft && totalAreaSqft > 0 ? totalAreaSqft * 0.0929 : 10000;
    const intensity = consumptionKwh / (areaM2 * Math.max(1, activeDays));

    if (intensity <= 1.2) return 'Grade A+';
    if (intensity <= 1.8) return 'Grade A';
    if (intensity <= 2.4) return 'Grade B+';
    if (intensity <= 3.2) return 'Grade B';
    return 'Grade C';
  }

  private buildExecutiveSummary(params: {
    type: ReportTypeValue;
    periodLabel: string;
    totalMeters: number;
    totalKwh: number;
    totalCost: number;
    currency: string;
    totalCarbonTons: number;
    peakDemandKw: number;
    peakCostSharePercent: number;
    peakWindowLabel: string;
    savingsCost: number;
    resolvedAlertsCount: number;
  }): string {
    const {
      type,
      periodLabel,
      totalMeters,
      totalKwh,
      totalCost,
      currency,
      totalCarbonTons,
      peakDemandKw,
      peakCostSharePercent,
      peakWindowLabel,
      savingsCost,
      resolvedAlertsCount,
    } = params;

    if (totalKwh === 0) {
      return `No meter telemetry readings were recorded across ${totalMeters} configured sub-meters during ${periodLabel}.`;
    }

    const formattedKwh = totalKwh.toLocaleString('en-US');
    const formattedCost = totalCost.toLocaleString('en-US');
    const formattedSavings = savingsCost.toLocaleString('en-US');

    if (type === 'PEAK_TARIFF') {
      return `During ${periodLabel}, ${totalMeters} sub-meters recorded ${formattedKwh} kWh with peak-window demand (${peakWindowLabel} UTC) accounting for ${peakCostSharePercent.toFixed(1)}% of total ${formattedCost} ${currency} utility charges. Coincident campus peak reached ${peakDemandKw} kW, with ${formattedSavings} ${currency} in estimated variance savings.`;
    }

    if (type === 'CARBON_COMPLIANCE') {
      return `Across ${periodLabel}, campus operations emitted ${totalCarbonTons.toFixed(1)} metric tons of CO₂e across ${formattedKwh} kWh of metered electricity (${totalMeters} sub-meters). ${resolvedAlertsCount} anomaly events were resolved to constrain off-shift baseline intensity.`;
    }

    if (type === 'DEPARTMENT_INVOICE') {
      return `Facility cost allocation ledger for ${periodLabel} reconciles ${formattedKwh} kWh across ${totalMeters} metered endpoints, totaling ${formattedCost} ${currency} in billable electricity and ${totalCarbonTons.toFixed(1)} MT CO₂e attributed proportionally by facility share.`;
    }

    return `Total campus energy consumption across ${totalMeters} monitored sub-meters reached ${formattedKwh} kWh during ${periodLabel}, incurring ${formattedCost} ${currency} in utility expenditure. Coincident peak demand reached ${peakDemandKw} kW, ${resolvedAlertsCount} anomaly alerts were resolved (${formattedSavings} ${currency} estimated savings), and carbon output totaled ${totalCarbonTons.toFixed(1)} metric tons of CO₂e.`;
  }

  async getPreview(
    orgId: string,
    type: ReportTypeValue = 'MONTHLY_AUDIT',
    period?: string,
  ): Promise<ExecutiveReportPayload> {
    const org = await this.prisma.organization.findUnique({
      where: { id: orgId },
    });

    if (!org) {
      throw new NotFoundException(`Organization ${orgId} not found`);
    }

    const resolvedPeriod = period || (await this.resolveDefaultPeriod(orgId));
    const parsed = this.parsePeriod(resolvedPeriod);
    const windowMs = parsed.end.getTime() - parsed.start.getTime();
    const prevStart = new Date(parsed.start.getTime() - windowMs);
    const orgMeterFilter = { department: { floor: { building: { orgId } } } };

    const [buildings, readings, prevAgg, resolvedAlertsCount, leadUser] =
      await Promise.all([
        this.prisma.building.findMany({
          where: { orgId },
          include: {
            floors: {
              include: {
                departments: {
                  include: {
                    meters: { select: { id: true } },
                  },
                },
              },
            },
          },
          orderBy: { createdAt: 'asc' },
        }),
        this.prisma.reading.findMany({
          where: {
            meter: orgMeterFilter,
            timestamp: { gte: parsed.start, lt: parsed.end },
          },
          select: {
            meterId: true,
            timestamp: true,
            value: true,
            cost: true,
            carbonKg: true,
          },
        }),
        this.prisma.reading.aggregate({
          where: {
            meter: orgMeterFilter,
            timestamp: { gte: prevStart, lt: parsed.start },
          },
          _sum: { value: true, cost: true },
        }),
        this.prisma.alertEvent.count({
          where: {
            rule: { orgId },
            status: 'RESOLVED',
            triggeredAt: { gte: parsed.start, lt: parsed.end },
          },
        }),
        this.prisma.user.findFirst({
          where: { orgId, isActive: true },
          orderBy: { createdAt: 'asc' },
          select: { name: true, role: true },
        }),
      ]);

    // Map meterId -> buildingId
    const meterToBuilding = new Map<string, string>();
    let totalMeters = 0;
    for (const b of buildings) {
      for (const f of b.floors) {
        for (const d of f.departments) {
          for (const m of d.meters) {
            meterToBuilding.set(m.id, b.id);
            totalMeters += 1;
          }
        }
      }
    }

    const buildingAgg = new Map<
      string,
      { kwh: number; cost: number; carbonKg: number; hourlyLoads: Map<string, number> }
    >();
    for (const b of buildings) {
      buildingAgg.set(b.id, {
        kwh: 0,
        cost: 0,
        carbonKg: 0,
        hourlyLoads: new Map<string, number>(),
      });
    }

    const campusHourlyLoads = new Map<string, number>();
    const activeDays = new Set<string>();
    let totalKwhRaw = 0;
    let totalCostRaw = 0;
    let totalCarbonRaw = 0;
    let peakHourCost = 0;

    for (const r of readings) {
      totalKwhRaw += r.value;
      totalCostRaw += r.cost;
      totalCarbonRaw += r.carbonKg;

      const iso = r.timestamp.toISOString();
      const dayKey = iso.slice(0, 10);
      const hourBucketKey = iso.slice(0, 13); // YYYY-MM-DDTHH
      activeDays.add(dayKey);

      campusHourlyLoads.set(
        hourBucketKey,
        (campusHourlyLoads.get(hourBucketKey) || 0) + r.value,
      );

      if (isInPeakWindow(r.timestamp, org.peakHoursStart ?? '18:00', org.peakHoursEnd ?? '22:00')) {
        peakHourCost += r.cost;
      }

      const bId = meterToBuilding.get(r.meterId);
      if (bId) {
        const bEntry = buildingAgg.get(bId);
        if (bEntry) {
          bEntry.kwh += r.value;
          bEntry.cost += r.cost;
          bEntry.carbonKg += r.carbonKg;
          bEntry.hourlyLoads.set(
            hourBucketKey,
            (bEntry.hourlyLoads.get(hourBucketKey) || 0) + r.value,
          );
        }
      }
    }

    const totalConsumptionKwh = Math.round(totalKwhRaw);
    const totalCost = Math.round(totalCostRaw);
    const totalCarbonTons = Number((totalCarbonRaw / 1000).toFixed(1));

    let peakDemandKwRaw = 0;
    for (const val of campusHourlyLoads.values()) {
      if (val > peakDemandKwRaw) peakDemandKwRaw = val;
    }
    const peakDemandKw = Math.round(peakDemandKwRaw);

    const activeDayCount = activeDays.size || parsed.daysInPeriod;
    const prevCost = prevAgg._sum.cost || 0;
    let savingsAchievedCost = 0;
    if (prevCost > totalCostRaw && totalCostRaw > 0) {
      savingsAchievedCost = Math.round(prevCost - totalCostRaw);
    } else if (resolvedAlertsCount > 0 && peakHourCost > 0) {
      savingsAchievedCost = Math.round(
        peakHourCost * 0.04 * Math.min(resolvedAlertsCount, 3),
      );
    }

    const buildingAllocations: BuildingAllocationItem[] = buildings.map((b) => {
      const agg = buildingAgg.get(b.id)!;
      const consumptionKwh = Math.round(agg.kwh);
      const cost = Math.round(agg.cost);
      const carbonKg = Math.round(agg.carbonKg);
      let bPeak = 0;
      for (const load of agg.hourlyLoads.values()) {
        if (load > bPeak) bPeak = load;
      }
      const sharePercent =
        totalKwhRaw > 0
          ? Number(((agg.kwh / totalKwhRaw) * 100).toFixed(1))
          : 0;

      return {
        id: b.id,
        buildingName: b.name,
        consumptionKwh,
        cost,
        carbonKg,
        sharePercent,
        peakKw: Math.round(bPeak),
        efficiencyRating: this.computeEfficiencyRating(
          agg.kwh,
          b.totalArea,
          activeDayCount,
        ),
      };
    });

    const peakCostSharePercent =
      totalCostRaw > 0 ? (peakHourCost / totalCostRaw) * 100 : 0;

    return {
      reportId: `REP-${parsed.key}-${REPORT_CODE_SUFFIX[type]}`,
      title: REPORT_TITLES[type],
      type,
      periodLabel: parsed.label,
      generatedAt: new Date().toISOString(),
      organization: {
        id: org.id,
        name: org.name,
        slug: org.slug,
        industry: org.industry,
        ratePerKwh: org.ratePerKwh,
        currency: org.currency,
        createdAt: org.createdAt.toISOString(),
      },
      preparedBy: leadUser
        ? `${leadUser.name} (${leadUser.role.replace(/_/g, ' ')})`
        : 'GridSense Automated Auditor',
      executiveSummary: this.buildExecutiveSummary({
        type,
        periodLabel: parsed.label,
        totalMeters,
        totalKwh: totalConsumptionKwh,
        totalCost,
        currency: org.currency,
        totalCarbonTons,
        peakDemandKw,
        peakCostSharePercent,
        peakWindowLabel: `${org.peakHoursStart ?? '18:00'}–${org.peakHoursEnd ?? '22:00'}`,
        savingsCost: savingsAchievedCost,
        resolvedAlertsCount,
      }),
      totalConsumptionKwh,
      totalCost,
      totalCarbonTons,
      peakDemandKw,
      savingsAchievedCost,
      buildingAllocations,
    };
  }

  async getArchive(orgId: string): Promise<ArchiveReportItem[]> {
    const orgMeterFilter = { department: { floor: { building: { orgId } } } };

    const [oldest, newest, leadUser, buildingsCount] = await Promise.all([
      this.prisma.reading.findFirst({
        where: { meter: orgMeterFilter },
        orderBy: { timestamp: 'asc' },
        select: { timestamp: true },
      }),
      this.prisma.reading.findFirst({
        where: { meter: orgMeterFilter },
        orderBy: { timestamp: 'desc' },
        select: { timestamp: true },
      }),
      this.prisma.user.findFirst({
        where: { orgId, isActive: true },
        orderBy: { createdAt: 'asc' },
        select: { name: true },
      }),
      this.prisma.building.count({ where: { orgId } }),
    ]);

    if (!oldest || !newest) {
      return [];
    }

    const author = leadUser?.name || 'GridSense Automated Auditor';
    const monthKeys: string[] = [];
    let cursorYear = oldest.timestamp.getUTCFullYear();
    let cursorMonth = oldest.timestamp.getUTCMonth();
    const endYear = newest.timestamp.getUTCFullYear();
    const endMonth = newest.timestamp.getUTCMonth();

    while (
      (cursorYear < endYear ||
        (cursorYear === endYear && cursorMonth <= endMonth)) &&
      monthKeys.length < 24
    ) {
      monthKeys.push(`${cursorYear}-${String(cursorMonth + 1).padStart(2, '0')}`);
      cursorMonth += 1;
      if (cursorMonth > 11) {
        cursorMonth = 0;
        cursorYear += 1;
      }
    }

    const monthCounts = await Promise.all(
      monthKeys.map(async (key) => {
        const parsed = this.parsePeriod(key);
        const agg = await this.prisma.reading.aggregate({
          where: {
            meter: orgMeterFilter,
            timestamp: { gte: parsed.start, lt: parsed.end },
          },
          _count: { _all: true },
        });
        return { key, parsed, count: agg._count._all };
      }),
    );

    const activeMonths = monthCounts.filter((m) => m.count > 0).reverse();
    const archive: ArchiveReportItem[] = [];
    const quarterKeysSeen = new Set<string>();

    for (const { key, parsed, count } of activeMonths) {
      const approxCsvKb = Math.max(4, Math.round((buildingsCount * 120 + 600) / 1024) + Math.min(40, Math.round(count / 500)));

      archive.push({
        id: `REP-${key}-AUDIT`,
        title: `${parsed.label} Campus Energy Audit`,
        type: 'MONTHLY_AUDIT',
        period: parsed.label,
        format: 'CSV',
        sizeKb: approxCsvKb,
        generatedAt: parsed.end.toISOString(),
        author,
        status: 'READY',
        downloadUrl: `/reports/export?type=MONTHLY_AUDIT&period=${key}&format=csv`,
      });

      archive.push({
        id: `REP-${key}-ESG`,
        title: `${parsed.label} Carbon & ESG Compliance`,
        type: 'CARBON_COMPLIANCE',
        period: parsed.label,
        format: 'JSON',
        sizeKb: approxCsvKb + 2,
        generatedAt: parsed.end.toISOString(),
        author,
        status: 'READY',
        downloadUrl: `/reports/export?type=CARBON_COMPLIANCE&period=${key}&format=json`,
      });

      const [yearStr, monthStr] = key.split('-');
      const quarter = Math.ceil(Number(monthStr) / 3);
      const qKey = `${yearStr}-Q${quarter}`;
      if (!quarterKeysSeen.has(qKey)) {
        quarterKeysSeen.add(qKey);
        const qParsed = this.parsePeriod(qKey);
        archive.push({
          id: `REP-${qKey}-TARIFF`,
          title: `${qKey} Peak vs. Off-Peak Tariff Variance`,
          type: 'PEAK_TARIFF',
          period: qParsed.label,
          format: 'CSV',
          sizeKb: approxCsvKb + 4,
          generatedAt: qParsed.end.toISOString(),
          author,
          status: 'READY',
          downloadUrl: `/reports/export?type=PEAK_TARIFF&period=${qKey}&format=csv`,
        });
      }
    }

    return archive;
  }

  private escapeCsvCell(value: string | number): string {
    const str = String(value);
    if (/[,"\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  }

  async exportReport(
    orgId: string,
    type: ReportTypeValue = 'MONTHLY_AUDIT',
    period?: string,
    format: 'csv' | 'json' = 'csv',
  ): Promise<{ filename: string; contentType: string; content: string }> {
    const report = await this.getPreview(orgId, type, period);
    const periodSlug = report.reportId.replace(/^REP-/, '');

    if (format === 'json') {
      return {
        filename: `GridSense-${periodSlug}.json`,
        contentType: 'application/json; charset=utf-8',
        content: JSON.stringify(report, null, 2),
      };
    }

    const lines: string[] = [
      ['Report ID', report.reportId].map((v) => this.escapeCsvCell(v)).join(','),
      ['Title', report.title].map((v) => this.escapeCsvCell(v)).join(','),
      ['Organization', report.organization.name]
        .map((v) => this.escapeCsvCell(v))
        .join(','),
      ['Period', report.periodLabel].map((v) => this.escapeCsvCell(v)).join(','),
      ['Currency', report.organization.currency]
        .map((v) => this.escapeCsvCell(v))
        .join(','),
      ['Total Consumption (kWh)', report.totalConsumptionKwh]
        .map((v) => this.escapeCsvCell(v))
        .join(','),
      [`Total Cost (${report.organization.currency})`, report.totalCost]
        .map((v) => this.escapeCsvCell(v))
        .join(','),
      ['Total Carbon (MT CO2e)', report.totalCarbonTons]
        .map((v) => this.escapeCsvCell(v))
        .join(','),
      ['Coincident Peak (kW)', report.peakDemandKw]
        .map((v) => this.escapeCsvCell(v))
        .join(','),
      '',
      [
        'Facility',
        'Consumption (kWh)',
        `Cost (${report.organization.currency})`,
        'Carbon (kg)',
        'Share (%)',
        'Peak (kW)',
        'Efficiency Rating',
      ]
        .map((v) => this.escapeCsvCell(v))
        .join(','),
      ...report.buildingAllocations.map((b) =>
        [
          b.buildingName,
          b.consumptionKwh,
          b.cost,
          b.carbonKg,
          b.sharePercent.toFixed(1),
          b.peakKw,
          b.efficiencyRating,
        ]
          .map((v) => this.escapeCsvCell(v))
          .join(','),
      ),
    ];

    return {
      filename: `GridSense-${periodSlug}.csv`,
      contentType: 'text/csv; charset=utf-8',
      content: lines.join('\n'),
    };
  }
}
