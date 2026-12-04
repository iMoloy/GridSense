import { describe, test } from 'node:test';
import * as assert from 'node:assert/strict';
import {
  BadRequestException,
  ExecutionContext,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AlertScope, AlertSeverity, AlertStatus, Role } from '@prisma/client';
import { AnomalyEngineService } from './anomaly-engine.service';
import { IotOrJwtGuard } from './guards/iot-or-jwt.guard';
import { ReadingsService } from './readings.service';

function createReadingsMockPrisma() {
  const org = {
    id: 'org-1',
    ratePerKwh: 10.0,
    offPeakRatePerKwh: 5.0,
    peakHoursStart: '18:00',
    peakHoursEnd: '22:00',
    carbonFactorKgPerKwh: 0.65,
    zScoreThreshold: 2.5,
    webhookUrl: null,
  };

  const meters = [
    {
      id: 'm-1',
      serialNumber: 'MTR-L1-01',
      name: 'Atrium HVAC',
      isActive: true,
      department: {
        id: 'd-1',
        name: 'Lobby',
        floor: {
          id: 'f-1',
          name: 'Ground',
          building: {
            id: 'b-1',
            name: 'Science Complex',
            orgId: 'org-1',
            organization: org,
          },
        },
      },
    },
    {
      id: 'm-2',
      serialNumber: 'MTR-OFF-01',
      name: 'Offline Meter',
      isActive: false,
      department: {
        id: 'd-1',
        name: 'Lobby',
        floor: {
          id: 'f-1',
          name: 'Ground',
          building: {
            id: 'b-1',
            name: 'Science Complex',
            orgId: 'org-1',
            organization: org,
          },
        },
      },
    },
  ];

  // 10 baseline readings around mean ~50, stdDev ~3.16
  const readings: Array<{
    id: string;
    meterId: string;
    timestamp: Date;
    value: number;
    cost: number;
    carbonKg: number;
  }> = [46, 48, 50, 52, 54, 47, 49, 51, 53, 50].map((v, i) => ({
    id: `r-base-${i}`,
    meterId: 'm-1',
    timestamp: new Date(Date.UTC(2026, 11, 1, i, 0, 0)),
    value: v,
    cost: v * 5,
    carbonKg: v * 0.65,
  }));

  const alertRules = [
    {
      id: 'rule-z',
      orgId: 'org-1',
      name: 'Campus Z-Score Surge',
      scope: AlertScope.ORG,
      scopeId: null,
      metric: 'Z_SCORE_SPIKE',
      condition: 'GT',
      threshold: 2.5,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    {
      id: 'rule-cap',
      orgId: 'org-1',
      name: 'Science Complex Cap',
      scope: AlertScope.BUILDING,
      scopeId: 'b-1',
      metric: 'HOURLY_CONSUMPTION',
      condition: 'GREATER_THAN',
      threshold: 100,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    {
      id: 'rule-other-bldg',
      orgId: 'org-1',
      name: 'Library Cap',
      scope: AlertScope.BUILDING,
      scopeId: 'b-other',
      metric: 'HOURLY_CONSUMPTION',
      condition: 'GREATER_THAN',
      threshold: 10,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  ];

  const createdAlerts: Array<{
    ruleId: string;
    severity: AlertSeverity;
    status: AlertStatus;
    title: string;
    message: string;
    actualValue: number;
    triggeredAt: Date;
  }> = [];

  return {
    readings,
    createdAlerts,
    meter: {
      findFirst: async ({
        where,
      }: {
        where: { id?: string; serialNumber?: string };
      }) =>
        meters.find((m) =>
          where.id
            ? m.id === where.id
            : where.serialNumber
              ? m.serialNumber === where.serialNumber
              : false,
        ) || null,
      findMany: async ({
        where,
      }: {
        where: {
          OR: Array<{ id?: { in: string[] }; serialNumber?: { in: string[] } }>;
        };
      }) => {
        const idSet = new Set<string>();
        const serialSet = new Set<string>();
        for (const clause of where.OR) {
          clause.id?.in.forEach((id) => idSet.add(id));
          clause.serialNumber?.in.forEach((s) => serialSet.add(s));
        }
        return meters.filter(
          (m) => idSet.has(m.id) || serialSet.has(m.serialNumber),
        );
      },
    },
    reading: {
      create: async ({
        data,
      }: {
        data: {
          meterId: string;
          timestamp: Date;
          value: number;
          cost: number;
          carbonKg: number;
        };
      }) => {
        const created = { id: `r-${readings.length + 1}`, ...data };
        readings.push(created);
        return created;
      },
      createMany: async ({
        data,
      }: {
        data: Array<{
          meterId: string;
          timestamp: Date;
          value: number;
          cost: number;
          carbonKg: number;
        }>;
      }) => {
        for (const row of data) {
          readings.push({ id: `r-${readings.length + 1}`, ...row });
        }
        return { count: data.length };
      },
      findMany: async ({
        where,
      }: {
        where: {
          meterId?: { in: string[] };
          timestamp?: { gte?: Date; lt?: Date };
        };
      }) =>
        readings.filter((r) => {
          if (where.meterId?.in && !where.meterId.in.includes(r.meterId)) {
            return false;
          }
          if (where.timestamp?.gte && r.timestamp < where.timestamp.gte) {
            return false;
          }
          if (where.timestamp?.lt && r.timestamp >= where.timestamp.lt) {
            return false;
          }
          return true;
        }),
    },
    alertRule: {
      findMany: async ({
        where,
      }: {
        where: { orgId: string; isActive: boolean };
      }) =>
        alertRules.filter(
          (r) => r.orgId === where.orgId && r.isActive === where.isActive,
        ),
    },
    alertEvent: {
      createMany: async ({
        data,
      }: {
        data: typeof createdAlerts;
      }) => {
        createdAlerts.push(...data);
        return { count: data.length };
      },
    },
  };
}

describe('ReadingsService & AnomalyEngineService', () => {
  test('ingests single peak reading, computes peak cost/carbon, and triggers Z-score + threshold alerts', async () => {
    const prisma = createReadingsMockPrisma();
    const engine = new AnomalyEngineService(prisma as never);
    const service = new ReadingsService(prisma as never, engine);

    // 18:30 UTC falls in peak window (18:00-22:00) -> rate 10.0
    // Value 160 -> cost 1600, carbon 104, triggers both Z-score (~+44σ -> CRITICAL) and Science Complex Cap (>100 * 1.5 -> CRITICAL)
    const result = await service.ingestSingle(
      {
        serialNumber: 'MTR-L1-01',
        value: 160,
        timestamp: '2026-12-04T18:30:00Z',
      },
      'org-1',
    );

    assert.equal(result.reading.cost, 1600);
    assert.equal(result.reading.carbonKg, 104);
    assert.equal(result.alertsTriggered, 2);
    assert.equal(prisma.createdAlerts.length, 2);
    assert.ok(result.alerts.some((a) => a.ruleId === 'rule-z' && a.severity === AlertSeverity.CRITICAL));
    assert.ok(result.alerts.some((a) => a.ruleId === 'rule-cap'));
    // Unmatched building rule must NOT trigger
    assert.equal(result.alerts.some((a) => a.ruleId === 'rule-other-bldg'), false);
  });

  test('enforces meter existence, active status, and org isolation on ingestSingle', async () => {
    const prisma = createReadingsMockPrisma();
    const service = new ReadingsService(
      prisma as never,
      new AnomalyEngineService(prisma as never),
    );

    await assert.rejects(
      () => service.ingestSingle({ value: 50 }, 'org-1'),
      BadRequestException,
    );

    await assert.rejects(
      () => service.ingestSingle({ serialNumber: 'UNKNOWN', value: 50 }, 'org-1'),
      NotFoundException,
    );

    await assert.rejects(
      () => service.ingestSingle({ serialNumber: 'MTR-L1-01', value: 50 }, 'org-other'),
      NotFoundException,
    );

    await assert.rejects(
      () => service.ingestSingle({ serialNumber: 'MTR-OFF-01', value: 50 }, 'org-1'),
      BadRequestException,
    );
  });

  test('ingests bulk batch with off-peak tariff and separates rejected items', async () => {
    const prisma = createReadingsMockPrisma();
    const service = new ReadingsService(
      prisma as never,
      new AnomalyEngineService(prisma as never),
    );

    const res = await service.ingestBulk(
      {
        readings: [
          // Off-peak (08:00 UTC -> rate 5.0), normal value 52 -> no alerts
          { serialNumber: 'MTR-L1-01', value: 52, timestamp: '2026-12-04T08:00:00Z' },
          // Inactive meter -> rejected
          { serialNumber: 'MTR-OFF-01', value: 20, timestamp: '2026-12-04T08:00:00Z' },
          // Unknown meter -> rejected
          { serialNumber: 'NO-SUCH-MTR', value: 20 },
        ],
      },
      undefined, // IoT token mode
    );

    assert.equal(res.ingestedCount, 1);
    assert.equal(res.rejectedCount, 2);
    assert.equal(res.alertsTriggered, 0);
    const inserted = prisma.readings[prisma.readings.length - 1];
    assert.equal(inserted.cost, 260); // 52 * 5.0 off-peak
  });
});

describe('IotOrJwtGuard', () => {
  test('accepts valid IoT ingestion token via x-iot-token or Bearer header', async () => {
    const guard = new IotOrJwtGuard(
      new ConfigService({
        NODE_ENV: 'test',
        IOT_INGESTION_TOKEN: 'sk_live_test_token_12345',
      }),
    );

    const req1: Record<string, unknown> = {
      headers: { 'x-iot-token': 'sk_live_test_token_12345' },
    };
    const ctx1 = {
      switchToHttp: () => ({ getRequest: () => req1 }),
    } as unknown as ExecutionContext;

    assert.equal(await guard.canActivate(ctx1), true);
    assert.equal(req1.iotIngest, true);

    const req2: Record<string, unknown> = {
      headers: { authorization: 'Bearer sk_live_test_token_12345' },
    };
    const ctx2 = {
      switchToHttp: () => ({ getRequest: () => req2 }),
    } as unknown as ExecutionContext;

    assert.equal(await guard.canActivate(ctx2), true);
    assert.equal(req2.iotIngest, true);
  });

  test('blocks non-privileged JWT roles when IoT token does not match', async () => {
    const guard = new IotOrJwtGuard(
      new ConfigService({
        NODE_ENV: 'test',
        IOT_INGESTION_TOKEN: 'sk_live_test_token_12345',
      }),
    );

    // Stub parent AuthGuard.canActivate to simulate verified VIEWER JWT
    const proto = Object.getPrototypeOf(IotOrJwtGuard.prototype) as {
      canActivate: (ctx: ExecutionContext) => Promise<boolean>;
    };
    const original = proto.canActivate;
    proto.canActivate = async () => true;

    try {
      const viewerReq = {
        headers: { authorization: 'Bearer jwt-token' },
        user: { role: Role.VIEWER },
      };
      const viewerCtx = {
        switchToHttp: () => ({ getRequest: () => viewerReq }),
      } as unknown as ExecutionContext;

      await assert.rejects(
        () => guard.canActivate(viewerCtx),
        ForbiddenException,
      );

      const managerReq = {
        headers: { authorization: 'Bearer jwt-token' },
        user: { role: Role.BUILDING_MANAGER },
      };
      const managerCtx = {
        switchToHttp: () => ({ getRequest: () => managerReq }),
      } as unknown as ExecutionContext;

      assert.equal(await guard.canActivate(managerCtx), true);
    } finally {
      proto.canActivate = original;
    }
  });
});
