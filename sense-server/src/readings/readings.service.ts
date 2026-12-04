import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { isInPeakWindow } from '../common/tariff.utils';
import { PrismaService } from '../prisma/prisma.service';
import {
  AnomalyEngineService,
  IngestedReadingPoint,
  MeterWithHierarchy,
  TriggeredAlertSummary,
} from './anomaly-engine.service';
import { BulkIngestReadingsDto } from './dto/bulk-ingest-readings.dto';
import { IngestReadingDto } from './dto/ingest-reading.dto';
import { QueryReadingsDto } from './dto/query-readings.dto';

interface LoadedMeter {
  id: string;
  serialNumber: string;
  name: string;
  isActive: boolean;
  department: {
    id: string;
    name: string;
    floor: {
      id: string;
      name: string;
      building: {
        id: string;
        name: string;
        orgId: string;
        organization: {
          id: string;
          ratePerKwh: number;
          offPeakRatePerKwh: number;
          peakHoursStart: string;
          peakHoursEnd: string;
          carbonFactorKgPerKwh: number;
          zScoreThreshold: number;
          webhookUrl: string | null;
        };
      };
    };
  };
}

@Injectable()
export class ReadingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly anomalyEngine: AnomalyEngineService,
  ) {}

  private readonly meterHierarchyInclude = {
    department: {
      select: {
        id: true,
        name: true,
        floor: {
          select: {
            id: true,
            name: true,
            building: {
              select: {
                id: true,
                name: true,
                orgId: true,
                organization: {
                  select: {
                    id: true,
                    ratePerKwh: true,
                    offPeakRatePerKwh: true,
                    peakHoursStart: true,
                    peakHoursEnd: true,
                    carbonFactorKgPerKwh: true,
                    zScoreThreshold: true,
                    webhookUrl: true,
                  },
                },
              },
            },
          },
        },
      },
    },
  } as const;

  private toHierarchyContext(meter: LoadedMeter): MeterWithHierarchy {
    const dept = meter.department;
    const floor = dept.floor;
    const building = floor.building;
    return {
      id: meter.id,
      serialNumber: meter.serialNumber,
      name: meter.name,
      departmentId: dept.id,
      departmentName: dept.name,
      floorId: floor.id,
      floorName: floor.name,
      buildingId: building.id,
      buildingName: building.name,
      orgId: building.orgId,
    };
  }

  private computeReadingMetrics(
    value: number,
    timestamp: Date,
    org: LoadedMeter['department']['floor']['building']['organization'],
  ) {
    const isPeak = isInPeakWindow(
      timestamp,
      org.peakHoursStart ?? '18:00',
      org.peakHoursEnd ?? '22:00',
    );
    const rate = isPeak ? org.ratePerKwh : org.offPeakRatePerKwh;
    const cost = Number((value * rate).toFixed(2));
    const carbonKg = Number((value * org.carbonFactorKgPerKwh).toFixed(2));
    return { cost, carbonKg };
  }

  async ingestSingle(dto: IngestReadingDto, actorOrgId?: string) {
    if (!dto.meterId && !dto.serialNumber) {
      throw new BadRequestException('Either meterId or serialNumber is required');
    }

    const meter = (await this.prisma.meter.findFirst({
      where: {
        ...(dto.meterId ? { id: dto.meterId } : {}),
        ...(dto.serialNumber ? { serialNumber: dto.serialNumber } : {}),
      },
      include: this.meterHierarchyInclude,
    })) as LoadedMeter | null;

    if (!meter) {
      throw new NotFoundException('Target meter not found');
    }

    const org = meter.department.floor.building.organization;
    if (actorOrgId && org.id !== actorOrgId) {
      throw new NotFoundException('Target meter not found');
    }

    if (!meter.isActive) {
      throw new BadRequestException(`Meter ${meter.serialNumber} is inactive`);
    }

    const timestamp = dto.timestamp ? new Date(dto.timestamp) : new Date();
    const { cost, carbonKg } = this.computeReadingMetrics(dto.value, timestamp, org);

    const created = await this.prisma.reading.create({
      data: {
        meterId: meter.id,
        timestamp,
        value: dto.value,
        cost,
        carbonKg,
      },
    });

    const metersById = new Map<string, MeterWithHierarchy>([
      [meter.id, this.toHierarchyContext(meter)],
    ]);

    const alerts = await this.anomalyEngine.evaluateBatch({
      orgId: org.id,
      orgZScoreThreshold: org.zScoreThreshold,
      webhookUrl: org.webhookUrl,
      metersById,
      readings: [
        {
          meterId: meter.id,
          value: created.value,
          cost: created.cost,
          carbonKg: created.carbonKg,
          timestamp: created.timestamp,
        },
      ],
    });

    return {
      reading: {
        id: created.id,
        meterId: created.meterId,
        serialNumber: meter.serialNumber,
        timestamp: created.timestamp.toISOString(),
        value: created.value,
        cost: created.cost,
        carbonKg: created.carbonKg,
      },
      alertsTriggered: alerts.length,
      alerts,
    };
  }

  async ingestBulk(dto: BulkIngestReadingsDto, actorOrgId?: string) {
    const meterIds = Array.from(
      new Set(dto.readings.map((r) => r.meterId).filter(Boolean) as string[]),
    );
    const serialNumbers = Array.from(
      new Set(dto.readings.map((r) => r.serialNumber).filter(Boolean) as string[]),
    );

    if (meterIds.length === 0 && serialNumbers.length === 0) {
      throw new BadRequestException(
        'Readings must specify meterId or serialNumber',
      );
    }

    const meters = (await this.prisma.meter.findMany({
      where: {
        OR: [
          ...(meterIds.length > 0 ? [{ id: { in: meterIds } }] : []),
          ...(serialNumbers.length > 0
            ? [{ serialNumber: { in: serialNumbers } }]
            : []),
        ],
      },
      include: this.meterHierarchyInclude,
    })) as LoadedMeter[];

    const byId = new Map<string, LoadedMeter>();
    const bySerial = new Map<string, LoadedMeter>();
    for (const m of meters) {
      byId.set(m.id, m);
      bySerial.set(m.serialNumber, m);
    }

    const rejected: Array<{ index: number; reason: string }> = [];
    const rowsToInsert: Array<{
      meterId: string;
      timestamp: Date;
      value: number;
      cost: number;
      carbonKg: number;
    }> = [];

    const orgBuckets = new Map<
      string,
      {
        org: LoadedMeter['department']['floor']['building']['organization'];
        metersById: Map<string, MeterWithHierarchy>;
        readings: IngestedReadingPoint[];
      }
    >();

    dto.readings.forEach((item, index) => {
      if (!item.meterId && !item.serialNumber) {
        rejected.push({ index, reason: 'Missing meterId or serialNumber' });
        return;
      }

      const meter =
        (item.meterId ? byId.get(item.meterId) : undefined) ??
        (item.serialNumber ? bySerial.get(item.serialNumber) : undefined);

      if (!meter) {
        rejected.push({ index, reason: 'Meter not found' });
        return;
      }

      const org = meter.department.floor.building.organization;
      if (actorOrgId && org.id !== actorOrgId) {
        rejected.push({ index, reason: 'Meter does not belong to your organization' });
        return;
      }

      if (!meter.isActive) {
        rejected.push({ index, reason: `Meter ${meter.serialNumber} is inactive` });
        return;
      }

      const timestamp = item.timestamp ? new Date(item.timestamp) : new Date();
      const { cost, carbonKg } = this.computeReadingMetrics(
        item.value,
        timestamp,
        org,
      );

      rowsToInsert.push({
        meterId: meter.id,
        timestamp,
        value: item.value,
        cost,
        carbonKg,
      });

      let bucket = orgBuckets.get(org.id);
      if (!bucket) {
        bucket = {
          org,
          metersById: new Map<string, MeterWithHierarchy>(),
          readings: [],
        };
        orgBuckets.set(org.id, bucket);
      }

      bucket.metersById.set(meter.id, this.toHierarchyContext(meter));
      bucket.readings.push({
        meterId: meter.id,
        value: item.value,
        cost,
        carbonKg,
        timestamp,
      });
    });

    if (rowsToInsert.length === 0) {
      throw new BadRequestException({
        message: 'No valid meter readings in payload',
        rejected,
      });
    }

    await this.prisma.reading.createMany({
      data: rowsToInsert,
    });

    const allAlerts: TriggeredAlertSummary[] = [];
    for (const [orgId, bucket] of orgBuckets.entries()) {
      const triggered = await this.anomalyEngine.evaluateBatch({
        orgId,
        orgZScoreThreshold: bucket.org.zScoreThreshold,
        webhookUrl: bucket.org.webhookUrl,
        metersById: bucket.metersById,
        readings: bucket.readings,
      });
      allAlerts.push(...triggered);
    }

    return {
      ingestedCount: rowsToInsert.length,
      rejectedCount: rejected.length,
      rejected,
      alertsTriggered: allAlerts.length,
      alerts: allAlerts,
    };
  }

  async findReadings(orgId: string, query: QueryReadingsDto) {
    const where: Prisma.ReadingWhereInput = {
      meter: {
        department: { floor: { building: { orgId } } },
        ...(query.meterId ? { id: query.meterId } : {}),
        ...(query.serialNumber ? { serialNumber: query.serialNumber } : {}),
      },
    };

    if (query.from || query.to) {
      where.timestamp = {
        ...(query.from ? { gte: new Date(query.from) } : {}),
        ...(query.to ? { lte: new Date(query.to) } : {}),
      };
    }

    const rows = await this.prisma.reading.findMany({
      where,
      include: {
        meter: {
          select: { id: true, serialNumber: true, name: true, meterType: true },
        },
      },
      orderBy: { timestamp: 'desc' },
      take: query.limit ?? 100,
    });

    return rows.map((r) => ({
      id: r.id,
      meterId: r.meterId,
      serialNumber: r.meter.serialNumber,
      meterName: r.meter.name,
      meterType: r.meter.meterType,
      timestamp: r.timestamp.toISOString(),
      value: r.value,
      cost: r.cost,
      carbonKg: r.carbonKg,
    }));
  }
}
