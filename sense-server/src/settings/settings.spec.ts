import { describe, test } from 'node:test';
import * as assert from 'node:assert/strict';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { SettingsService } from './settings.service';
import { UsersService } from '../users/users.service';
import { isInPeakWindow } from '../common/tariff.utils';

function createSettingsMockPrisma() {
  const orgs = [
    {
      id: 'org-1',
      name: 'Dhaka Smart Campus',
      slug: 'dhaka-campus',
      industry: 'Education',
      ratePerKwh: 8.5,
      offPeakRatePerKwh: 6.2,
      peakHoursStart: '18:00',
      peakHoursEnd: '22:00',
      currency: 'BDT',
      carbonFactorKgPerKwh: 0.65,
      zScoreThreshold: 2.5,
      rollupCadenceMinutes: 60,
      webhookUrl: 'https://hooks.example.com/alerts',
      createdAt: new Date('2026-01-01T00:00:00Z'),
      updatedAt: new Date('2026-01-01T00:00:00Z'),
    },
    {
      id: 'org-2',
      name: 'Other Campus',
      slug: 'other-campus',
      industry: 'Healthcare',
      ratePerKwh: 9.0,
      offPeakRatePerKwh: 6.5,
      peakHoursStart: '17:00',
      peakHoursEnd: '21:00',
      currency: 'USD',
      carbonFactorKgPerKwh: 0.5,
      zScoreThreshold: 3.0,
      rollupCadenceMinutes: 30,
      webhookUrl: null,
      createdAt: new Date('2026-01-01T00:00:00Z'),
      updatedAt: new Date('2026-01-01T00:00:00Z'),
    },
  ];

  const users = [
    {
      id: 'usr-1',
      orgId: 'org-1',
      email: 'admin@gridsense.internal',
      passwordHash: 'secret-hash',
      name: 'Moloy Debnath',
      role: Role.SUPER_ADMIN,
      avatar: null,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  ];

  return {
    orgs,
    organization: {
      findUnique: async ({ where }: { where: { id?: string; slug?: string } }) =>
        orgs.find((o) => (where.id ? o.id === where.id : o.slug === where.slug)) || null,
      update: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: Partial<(typeof orgs)[number]>;
      }) => {
        const idx = orgs.findIndex((o) => o.id === where.id);
        orgs[idx] = { ...orgs[idx], ...data, updatedAt: new Date() };
        return orgs[idx];
      },
    },
    user: {
      findMany: async ({ where }: { where: { orgId: string } }) =>
        users.filter((u) => u.orgId === where.orgId),
    },
    reading: {
      count: async () => 51840,
    },
  };
}

describe('SettingsService', () => {
  test('returns persisted org, tariff, telemetry, real readingsCount, and DB team', async () => {
    const prisma = createSettingsMockPrisma();
    const service = new SettingsService(
      prisma as never,
      new UsersService(prisma as never),
    );

    const settings = await service.getSettings('org-1');

    assert.equal(settings.organization.name, 'Dhaka Smart Campus');
    assert.equal(settings.tariff.offPeakRatePerKwh, 6.2);
    assert.equal(settings.tariff.peakHoursStart, '18:00');
    assert.equal(settings.telemetry.readingsCount, 51840);
    assert.equal(settings.telemetry.zScoreThreshold, 2.5);
    assert.equal(settings.telemetry.webhookUrl, 'https://hooks.example.com/alerts');
    assert.equal(settings.team.length, 1);
    assert.equal('passwordHash' in settings.team[0], false);

    await assert.rejects(() => service.getSettings('missing-org'), NotFoundException);
  });

  test('persists all tariff fields and rejects conflicting org slugs', async () => {
    const prisma = createSettingsMockPrisma();
    const service = new SettingsService(
      prisma as never,
      new UsersService(prisma as never),
    );

    await assert.rejects(
      () => service.updateOrg('org-1', { slug: 'other-campus' }),
      ConflictException,
    );

    const updatedTariff = await service.updateTariff('org-1', {
      peakRatePerKwh: 10.2,
      offPeakRatePerKwh: 5.4,
      peakHoursStart: '17:00',
      peakHoursEnd: '23:00',
      currency: 'USD',
      carbonFactorKgPerKwh: 0.42,
    });

    assert.deepEqual(updatedTariff, {
      peakRatePerKwh: 10.2,
      offPeakRatePerKwh: 5.4,
      peakHoursStart: '17:00',
      peakHoursEnd: '23:00',
      currency: 'USD',
      carbonFactorKgPerKwh: 0.42,
    });

    const refreshed = await service.getSettings('org-1');
    assert.equal(refreshed.tariff.offPeakRatePerKwh, 5.4);
    assert.equal(refreshed.tariff.peakHoursStart, '17:00');
    assert.equal(refreshed.tariff.carbonFactorKgPerKwh, 0.42);
    assert.equal(refreshed.organization.currency, 'USD');
  });

  test('persists telemetry config and blocks private/loopback webhook SSRF URLs', async () => {
    const prisma = createSettingsMockPrisma();
    const service = new SettingsService(
      prisma as never,
      new UsersService(prisma as never),
    );

    await assert.rejects(
      () =>
        service.updateTelemetry('org-1', {
          webhookUrl: 'http://127.0.0.1:8080/internal',
        }),
      BadRequestException,
    );

    await assert.rejects(
      () =>
        service.updateTelemetry('org-1', {
          webhookUrl: 'http://169.254.169.254/latest/meta-data',
        }),
      BadRequestException,
    );

    const updated = await service.updateTelemetry('org-1', {
      zScoreThreshold: 3.1,
      rollupCadenceMinutes: 15,
      webhookUrl: 'https://alerts.gridsense.org/hook',
    });

    assert.equal(updated.zScoreThreshold, 3.1);
    assert.equal(updated.rollupCadenceMinutes, 15);
    assert.equal(updated.webhookUrl, 'https://alerts.gridsense.org/hook');

    await assert.rejects(() => service.testWebhook('org-2'), BadRequestException);
  });
});

describe('isInPeakWindow', () => {
  test('handles standard daytime and overnight wrap-around windows', () => {
    assert.equal(
      isInPeakWindow(new Date('2026-12-03T18:30:00Z'), '18:00', '22:00'),
      true,
    );
    assert.equal(
      isInPeakWindow(new Date('2026-12-03T22:00:00Z'), '18:00', '22:00'),
      false,
    );
    assert.equal(
      isInPeakWindow(new Date('2026-12-03T23:30:00Z'), '22:00', '06:00'),
      true,
    );
    assert.equal(
      isInPeakWindow(new Date('2026-12-03T05:15:00Z'), '22:00', '06:00'),
      true,
    );
    assert.equal(
      isInPeakWindow(new Date('2026-12-03T12:00:00Z'), '22:00', '06:00'),
      false,
    );
  });
});
