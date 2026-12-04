import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { UsersService } from '../users/users.service';
import { validatePublicHttpUrl } from '../common/network.utils';
import { UpdateOrgDto } from './dto/update-org.dto';
import { UpdateTariffDto } from './dto/update-tariff.dto';
import { UpdateTelemetryDto } from './dto/update-telemetry.dto';

@Injectable()
export class SettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly usersService: UsersService,
  ) {}

  private maskToken(rawToken: string): string {
    return rawToken.length > 12
      ? rawToken.slice(0, 12) + '****' + rawToken.slice(-4)
      : rawToken;
  }

  async getSettings(orgId: string) {
    const start = Date.now();
    const org = await this.prisma.organization.findUnique({ where: { id: orgId } });
    const dbLatencyMs = Date.now() - start;

    if (!org) {
      throw new NotFoundException(`Organization ${orgId} not found`);
    }

    const [team, readingsCount] = await Promise.all([
      this.usersService.findAllByOrg(orgId),
      this.prisma.reading.count({
        where: { meter: { department: { floor: { building: { orgId } } } } },
      }),
    ]);

    const rawToken =
      process.env.IOT_INGESTION_TOKEN || 'sk_live_gridsense_9f4a8b2c1e7d3f0a';

    return {
      organization: {
        id: org.id,
        name: org.name,
        slug: org.slug,
        industry: org.industry,
        ratePerKwh: org.ratePerKwh,
        currency: org.currency,
        createdAt: org.createdAt.toISOString(),
      },
      tariff: {
        peakRatePerKwh: org.ratePerKwh,
        offPeakRatePerKwh: org.offPeakRatePerKwh,
        peakHoursStart: org.peakHoursStart,
        peakHoursEnd: org.peakHoursEnd,
        currency: org.currency,
        carbonFactorKgPerKwh: org.carbonFactorKgPerKwh,
      },
      telemetry: {
        zScoreThreshold: org.zScoreThreshold,
        rollupCadenceMinutes: org.rollupCadenceMinutes,
        readingsCount,
        dbStatus: 'CONNECTED' as const,
        dbLatencyMs,
        iotIngestionToken: this.maskToken(rawToken),
        webhookUrl: org.webhookUrl ?? process.env.WEBHOOK_URL ?? '',
      },
      team,
    };
  }

  async updateOrg(orgId: string, body: UpdateOrgDto) {
    const org = await this.prisma.organization.findUnique({ where: { id: orgId } });
    if (!org) {
      throw new NotFoundException(`Organization ${orgId} not found`);
    }

    const normalizedSlug = body.slug?.trim().toLowerCase();
    if (normalizedSlug && normalizedSlug !== org.slug) {
      const existingWithSlug = await this.prisma.organization.findUnique({
        where: { slug: normalizedSlug },
      });
      if (existingWithSlug) {
        throw new ConflictException(`Slug '${normalizedSlug}' is already in use`);
      }
    }

    const updated = await this.prisma.organization.update({
      where: { id: org.id },
      data: {
        ...(body.name ? { name: body.name.trim() } : {}),
        ...(body.industry !== undefined ? { industry: body.industry.trim() } : {}),
        ...(normalizedSlug ? { slug: normalizedSlug } : {}),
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

    const updated = await this.prisma.organization.update({
      where: { id: org.id },
      data: {
        ...(body.peakRatePerKwh !== undefined
          ? { ratePerKwh: body.peakRatePerKwh }
          : {}),
        ...(body.offPeakRatePerKwh !== undefined
          ? { offPeakRatePerKwh: body.offPeakRatePerKwh }
          : {}),
        ...(body.peakHoursStart !== undefined
          ? { peakHoursStart: body.peakHoursStart }
          : {}),
        ...(body.peakHoursEnd !== undefined
          ? { peakHoursEnd: body.peakHoursEnd }
          : {}),
        ...(body.currency !== undefined ? { currency: body.currency } : {}),
        ...(body.carbonFactorKgPerKwh !== undefined
          ? { carbonFactorKgPerKwh: body.carbonFactorKgPerKwh }
          : {}),
      },
    });

    return {
      peakRatePerKwh: updated.ratePerKwh,
      offPeakRatePerKwh: updated.offPeakRatePerKwh,
      peakHoursStart: updated.peakHoursStart,
      peakHoursEnd: updated.peakHoursEnd,
      currency: updated.currency,
      carbonFactorKgPerKwh: updated.carbonFactorKgPerKwh,
    };
  }

  async updateTelemetry(orgId: string, body: UpdateTelemetryDto) {
    const org = await this.prisma.organization.findUnique({ where: { id: orgId } });
    if (!org) {
      throw new NotFoundException(`Organization ${orgId} not found`);
    }

    if (body.webhookUrl) {
      if (!validatePublicHttpUrl(body.webhookUrl)) {
        throw new BadRequestException(
          'Webhook URL must be a valid public http/https address',
        );
      }
    }

    const updated = await this.prisma.organization.update({
      where: { id: org.id },
      data: {
        ...(body.zScoreThreshold !== undefined
          ? { zScoreThreshold: body.zScoreThreshold }
          : {}),
        ...(body.rollupCadenceMinutes !== undefined
          ? { rollupCadenceMinutes: body.rollupCadenceMinutes }
          : {}),
        ...(body.webhookUrl !== undefined ? { webhookUrl: body.webhookUrl } : {}),
      },
    });

    return {
      zScoreThreshold: updated.zScoreThreshold,
      rollupCadenceMinutes: updated.rollupCadenceMinutes,
      webhookUrl: updated.webhookUrl ?? '',
    };
  }

  async testWebhook(orgId: string) {
    const org = await this.prisma.organization.findUnique({ where: { id: orgId } });
    if (!org) {
      throw new NotFoundException(`Organization ${orgId} not found`);
    }

    const targetUrl = org.webhookUrl || process.env.WEBHOOK_URL;
    if (!targetUrl) {
      throw new BadRequestException('No webhook URL configured for this organization');
    }

    const parsed = validatePublicHttpUrl(targetUrl);
    if (!parsed) {
      throw new BadRequestException(
        'Webhook target must be a public http/https endpoint',
      );
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);

    try {
      const response = await fetch(parsed.toString(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          event: 'GRIDSENSE_WEBHOOK_TEST',
          orgId: org.id,
          orgSlug: org.slug,
          timestamp: new Date().toISOString(),
        }),
        signal: controller.signal,
      });

      return {
        delivered: response.ok,
        statusCode: response.status,
        targetUrl: parsed.origin + parsed.pathname,
      };
    } catch (err: unknown) {
      return {
        delivered: false,
        statusCode: 0,
        targetUrl: parsed.origin + parsed.pathname,
        error: err instanceof Error ? err.message : 'Webhook request failed',
      };
    } finally {
      clearTimeout(timer);
    }
  }
}
