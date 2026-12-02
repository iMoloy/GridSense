import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService, JwtSignOptions } from '@nestjs/jwt';
import { Organization, Role, User } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service';
import { getAccessTokenSecret, getRefreshTokenSecret } from './auth.config';
import { JwtPayload } from './auth.types';
import { ChangePasswordDto } from './dto/change-password.dto';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';

export interface SanitizedUser {
  id: string;
  orgId: string;
  email: string;
  name: string;
  role: Role;
  avatar: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  user: SanitizedUser;
  organization: {
    id: string;
    name: string;
    slug: string;
    industry: string | null;
    ratePerKwh: number;
    currency: string;
    createdAt: string;
  };
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  private sanitizeUser(user: User): SanitizedUser {
    return {
      id: user.id,
      orgId: user.orgId,
      email: user.email,
      name: user.name,
      role: user.role,
      avatar: user.avatar,
      isActive: user.isActive,
      createdAt: user.createdAt.toISOString(),
    };
  }

  private formatOrg(org: Organization) {
    return {
      id: org.id,
      name: org.name,
      slug: org.slug,
      industry: org.industry,
      ratePerKwh: org.ratePerKwh,
      currency: org.currency,
      createdAt: org.createdAt.toISOString(),
    };
  }

  private slugify(input: string): string {
    return input
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }

  private async issueTokens(user: User): Promise<{
    accessToken: string;
    refreshToken: string;
  }> {
    const basePayload = {
      sub: user.id,
      email: user.email,
      orgId: user.orgId,
      role: user.role,
    };

    const accessExpiresIn = (this.configService.get<string>('JWT_EXPIRES_IN') ||
      '1d') as JwtSignOptions['expiresIn'];
    const refreshExpiresIn = (this.configService.get<string>(
      'JWT_REFRESH_EXPIRES_IN',
    ) || '7d') as JwtSignOptions['expiresIn'];

    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(
        { ...basePayload, type: 'access' } satisfies JwtPayload,
        {
          secret: getAccessTokenSecret(this.configService),
          expiresIn: accessExpiresIn,
        },
      ),
      this.jwtService.signAsync(
        { ...basePayload, type: 'refresh' } satisfies JwtPayload,
        {
          secret: getRefreshTokenSecret(this.configService),
          expiresIn: refreshExpiresIn,
        },
      ),
    ]);

    return { accessToken, refreshToken };
  }

  async register(dto: RegisterDto): Promise<AuthResponse> {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictException('Email is already registered');
    }

    let organization: Organization | null = null;
    let assignedRole: Role = Role.VIEWER;

    if (dto.organizationName?.trim()) {
      const baseSlug = this.slugify(dto.orgSlug || dto.organizationName);
      if (!baseSlug) {
        throw new BadRequestException('Invalid organization name or slug');
      }
      const existingOrg = await this.prisma.organization.findUnique({
        where: { slug: baseSlug },
      });
      const finalSlug = existingOrg ? `${baseSlug}-${Date.now().toString(36)}` : baseSlug;

      organization = await this.prisma.organization.create({
        data: {
          name: dto.organizationName.trim(),
          slug: finalSlug,
        },
      });
      assignedRole = Role.ORG_ADMIN;
    } else if (dto.orgSlug?.trim()) {
      organization = await this.prisma.organization.findUnique({
        where: { slug: dto.orgSlug.trim().toLowerCase() },
      });
      if (!organization) {
        throw new NotFoundException(`Organization '${dto.orgSlug}' not found`);
      }
    } else {
      organization = await this.prisma.organization.findFirst({
        orderBy: { createdAt: 'asc' },
      });
      if (!organization) {
        throw new BadRequestException(
          'No organization exists yet; provide organizationName to create one',
        );
      }
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const user = await this.prisma.user.create({
      data: {
        orgId: organization.id,
        email,
        name: dto.name.trim(),
        passwordHash,
        role: assignedRole,
        isActive: true,
      },
    });

    const tokens = await this.issueTokens(user);
    return {
      ...tokens,
      user: this.sanitizeUser(user),
      organization: this.formatOrg(organization),
    };
  }

  async login(dto: LoginDto): Promise<AuthResponse> {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({
      where: { email },
      include: { organization: true },
    });

    if (!user) {
      throw new UnauthorizedException('Invalid email or password');
    }

    if (!user.isActive) {
      throw new UnauthorizedException('Account is suspended or inactive');
    }

    const passwordMatches = await bcrypt.compare(dto.password, user.passwordHash);
    if (!passwordMatches) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const tokens = await this.issueTokens(user);
    return {
      ...tokens,
      user: this.sanitizeUser(user),
      organization: this.formatOrg(user.organization),
    };
  }

  async refreshTokens(refreshToken: string | undefined): Promise<AuthResponse> {
    if (!refreshToken) {
      throw new UnauthorizedException('Refresh token is required');
    }

    let payload: JwtPayload;
    try {
      payload = await this.jwtService.verifyAsync<JwtPayload>(refreshToken, {
        secret: getRefreshTokenSecret(this.configService),
      });
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    if (!payload?.sub || payload.type !== 'refresh') {
      throw new UnauthorizedException('Invalid refresh token payload');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      include: { organization: true },
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedException('User account is inactive or does not exist');
    }

    const tokens = await this.issueTokens(user);
    return {
      ...tokens,
      user: this.sanitizeUser(user),
      organization: this.formatOrg(user.organization),
    };
  }

  async getMe(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { organization: true },
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedException('User not found or inactive');
    }

    return {
      user: this.sanitizeUser(user),
      organization: this.formatOrg(user.organization),
    };
  }

  async changePassword(userId: string, dto: ChangePasswordDto) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || !user.isActive) {
      throw new UnauthorizedException('User not found or inactive');
    }

    const matches = await bcrypt.compare(dto.currentPassword, user.passwordHash);
    if (!matches) {
      throw new UnauthorizedException('Current password is incorrect');
    }

    const passwordHash = await bcrypt.hash(dto.newPassword, 10);
    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash },
    });

    return { message: 'Password updated successfully' };
  }
}
