import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { UsersService } from '../users/users.service';
import { UpdateOrgDto } from './dto/update-org.dto';
import { UpdateTariffDto } from './dto/update-tariff.dto';

@Injectable()
export class SettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly usersService: UsersService,
  ) {}

  async getSettings(orgId: string) {
    const start = Date.now();
    const org = await this.prisma.organization.findUnique({ where: { id: orgId } });
    const dbLatencyMs = Date.now() - start;

    const team = await this.usersService.findAllByOrg(orgId);

    const rawToken =
      process.env.IOT_INGESTION_TOKEN || 'sk_live_gridsense_9f4a8b2c1e7d3f0a';
    const maskedToken =
      rawToken.length > 12
        ? rawToken.slice(0, 12) + '****' + rawToken.slice(-4)
        : rawToken;

    return {
      organization: {
        id: org?.id || orgId,
        name: org?.name || 'Dhaka Smart Campus',
        slug: org?.slug || 'dhaka-campus',
        industry: org?.industry || 'Higher Education & Research',
        ratePerKwh: org?.ratePerKwh || 8.5,
        currency: org?.currency || 'BDT',
        createdAt: org?.createdAt?.toISOString() || '2026-01-01T00:00:00Z',
      },
      tariff: {
        peakRatePerKwh: org?.ratePerKwh || 8.5,
        offPeakRatePerKwh: 6.2,
        peakHoursStart: '18:00',
        peakHoursEnd: '22:00',
        currency: org?.currency || 'BDT',
        carbonFactorKgPerKwh: 0.65,
      },
      telemetry: {
        zScoreThreshold: 2.5,
        rollupCadenceMinutes: 60,
        dbStatus: 'CONNECTED' as const,
        dbLatencyMs,
        iotIngestionToken: maskedToken,
        webhookUrl:
          process.env.WEBHOOK_URL ||
          'https://api.internal.gridsense/dispatch/campus-alerts',
      },
      team,
    };
  }

  async updateOrg(orgId: string, body: UpdateOrgDto) {
    const org = await this.prisma.organization.findUnique({ where: { id: orgId } });
    if (!org) {
      throw new NotFoundException(`Organization ${orgId} not found`);
    }

    const updated = await this.prisma.organization.update({
      where: { id: org.id },
      data: {
        ...(body.name ? { name: body.name } : {}),
        ...(body.industry !== undefined ? { industry: body.industry } : {}),
        ...(body.slug ? { slug: body.slug } : {}),
      },
    });

    return {
      id: updated.id,
      name: updated.name,
      slug: updated.slug,
      industry: updated.industry,
      ratePerKwh: updated.ratePerKwh,
      currency: updated.currency,
      createdAt: updated.createdAt.toISOString(),
    };
  }

  async updateTariff(orgId: string, body: UpdateTariffDto) {
    const org = await this.prisma.organization.findUnique({ where: { id: orgId } });
    if (!org) {
      throw new NotFoundException(`Organization ${orgId} not found`);
    }

    if (body.peakRatePerKwh !== undefined || body.currency) {
      await this.prisma.organization.update({
        where: { id: org.id },
        data: {
          ...(body.peakRatePerKwh !== undefined
            ? { ratePerKwh: body.peakRatePerKwh }
            : {}),
          ...(body.currency ? { currency: body.currency } : {}),
        },
      });
    }

    return {
      peakRatePerKwh: body.peakRatePerKwh ?? org.ratePerKwh,
      offPeakRatePerKwh: body.offPeakRatePerKwh ?? 6.2,
      peakHoursStart: body.peakHoursStart ?? '18:00',
      peakHoursEnd: body.peakHoursEnd ?? '22:00',
      currency: body.currency ?? org.currency,
      carbonFactorKgPerKwh: body.carbonFactorKgPerKwh ?? 0.65,
    };
  }
}
