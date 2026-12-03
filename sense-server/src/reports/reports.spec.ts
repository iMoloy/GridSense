import { describe, test } from 'node:test';
import * as assert from 'node:assert/strict';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ReportsService } from './reports.service';

function createReportsMockPrisma() {
  const org = {
    id: 'org-1',
    name: 'Dhaka Smart Campus',
    slug: 'dhaka-campus',
    industry: 'Education',
    ratePerKwh: 8.5,
    currency: 'BDT',
    createdAt: new Date('2026-01-01T00:00:00Z'),
  };

  const buildings = [
    {
      id: 'b-1',
      orgId: 'org-1',
      name: 'Science Complex, North',
      totalArea: 100000,
      floors: [
        {
          departments: [
            {
              meters: [{ id: 'm-1' }, { id: 'm-2' }],
            },
          ],
        },
      ],
    },
    {
      id: 'b-2',
      orgId: 'org-1',
      name: 'Central Library',
      totalArea: 50000,
      floors: [
        {
          departments: [
            {
              meters: [{ id: 'm-3' }],
            },
          ],
        },
      ],
    },
  ];

  const readings = [
    // November 2026 readings
    {
      meterId: 'm-1',
      timestamp: new Date('2026-11-10T18:00:00Z'),
      value: 120,
      cost: 1020,
      carbonKg: 78,
    },
    {
      meterId: 'm-2',
      timestamp: new Date('2026-11-10T18:00:00Z'),
      value: 80,
      cost: 680,
      carbonKg: 52,
    },
    {
      meterId: 'm-3',
      timestamp: new Date('2026-11-10T18:00:00Z'),
      value: 100,
      cost: 850,
      carbonKg: 65,
    },
    // October 2026 reading (previous period)
    {
      meterId: 'm-1',
      timestamp: new Date('2026-10-15T10:00:00Z'),
      value: 400,
      cost: 3400,
      carbonKg: 260,
    },
  ];

  return {
    organization: {
      findUnique: async ({ where }: { where: { id: string } }) =>
        where.id === org.id ? org : null,
    },
    building: {
      findMany: async ({ where }: { where: { orgId: string } }) =>
        buildings.filter((b) => b.orgId === where.orgId),
      count: async ({ where }: { where: { orgId: string } }) =>
        buildings.filter((b) => b.orgId === where.orgId).length,
    },
    user: {
      findFirst: async () => ({ name: 'Moloy Debnath', role: 'SUPER_ADMIN' }),
    },
    alertEvent: {
      count: async () => 2,
    },
    reading: {
      findFirst: async ({
        orderBy,
      }: {
        orderBy: { timestamp: 'asc' | 'desc' };
      }) => {
        const sorted = [...readings].sort((a, b) =>
          orderBy.timestamp === 'asc'
            ? a.timestamp.getTime() - b.timestamp.getTime()
            : b.timestamp.getTime() - a.timestamp.getTime(),
        );
        return sorted[0] ? { timestamp: sorted[0].timestamp } : null;
      },
      findMany: async ({
        where,
      }: {
        where: { timestamp: { gte: Date; lt: Date } };
      }) =>
        readings.filter(
          (r) =>
            r.timestamp >= where.timestamp.gte &&
            r.timestamp < where.timestamp.lt,
        ),
      aggregate: async ({
        where,
      }: {
        where: { timestamp: { gte: Date; lt: Date } };
      }) => {
        const matched = readings.filter(
          (r) =>
            r.timestamp >= where.timestamp.gte &&
            r.timestamp < where.timestamp.lt,
        );
        return {
          _count: { _all: matched.length },
          _sum: {
            value: matched.reduce((acc, r) => acc + r.value, 0),
            cost: matched.reduce((acc, r) => acc + r.cost, 0),
          },
        };
      },
    },
  };
}

describe('ReportsService', () => {
  test('parses monthly and quarterly periods and rejects invalid period strings', () => {
    const service = new ReportsService(createReportsMockPrisma() as never);

    const nov = service.parsePeriod('2026-11');
    assert.equal(nov.start.toISOString(), '2026-11-01T00:00:00.000Z');
    assert.equal(nov.end.toISOString(), '2026-12-01T00:00:00.000Z');
    assert.equal(nov.daysInPeriod, 30);

    const q3 = service.parsePeriod('2026-Q3');
    assert.equal(q3.start.toISOString(), '2026-07-01T00:00:00.000Z');
    assert.equal(q3.end.toISOString(), '2026-10-01T00:00:00.000Z');
    assert.equal(q3.label, 'Q3 2026 (Jul - Sep)');

    assert.throws(() => service.parsePeriod('2026-13'), BadRequestException);
    assert.throws(() => service.parsePeriod('invalid'), BadRequestException);
  });

  test('compiles real preview metrics, coincident peak, and building shares from DB', async () => {
    const service = new ReportsService(createReportsMockPrisma() as never);

    const report = await service.getPreview('org-1', 'MONTHLY_AUDIT', '2026-11');

    assert.equal(report.reportId, 'REP-2026-11-AUDIT');
    assert.equal(report.totalConsumptionKwh, 300);
    assert.equal(report.totalCost, 2550);
    assert.equal(report.totalCarbonTons, 0.2);
    assert.equal(report.peakDemandKw, 300);
    // Prev period (Oct) cost 3400 vs Nov 2550 => savings 850
    assert.equal(report.savingsAchievedCost, 850);
    assert.equal(report.preparedBy, 'Moloy Debnath (SUPER ADMIN)');

    assert.equal(report.buildingAllocations.length, 2);
    assert.equal(report.buildingAllocations[0].consumptionKwh, 200);
    assert.equal(report.buildingAllocations[0].peakKw, 200);
    assert.equal(report.buildingAllocations[0].sharePercent, 66.7);
    assert.equal(report.buildingAllocations[1].consumptionKwh, 100);
    assert.equal(report.buildingAllocations[1].sharePercent, 33.3);

    await assert.rejects(
      () => service.getPreview('missing-org', 'MONTHLY_AUDIT', '2026-11'),
      NotFoundException,
    );
  });

  test('generates dynamic archive entries from active DB telemetry months', async () => {
    const service = new ReportsService(createReportsMockPrisma() as never);
    const archive = await service.getArchive('org-1');

    assert.ok(archive.length >= 4);
    assert.ok(archive.some((a) => a.id === 'REP-2026-11-AUDIT'));
    assert.ok(archive.some((a) => a.id === 'REP-2026-10-AUDIT'));
    assert.ok(archive.some((a) => a.id === 'REP-2026-Q4-TARIFF'));
    assert.equal(archive[0].author, 'Moloy Debnath');
    assert.ok(archive[0].downloadUrl.startsWith('/reports/export?'));
  });

  test('exports escaped CSV and valid JSON from real compiled report data', async () => {
    const service = new ReportsService(createReportsMockPrisma() as never);

    const csv = await service.exportReport('org-1', 'PEAK_TARIFF', '2026-11', 'csv');
    assert.equal(csv.filename, 'GridSense-2026-11-TARIFF.csv');
    assert.match(csv.contentType, /text\/csv/);
    // Building name contains a comma, so it must be CSV-quoted
    assert.match(csv.content, /"Science Complex, North",200,1700,130,66\.7,200/);

    const json = await service.exportReport('org-1', 'CARBON_COMPLIANCE', '2026-11', 'json');
    assert.equal(json.filename, 'GridSense-2026-11-ESG.json');
    const parsed = JSON.parse(json.content);
    assert.equal(parsed.totalConsumptionKwh, 300);
  });
});
