import { test, describe } from 'node:test';
import * as assert from 'node:assert/strict';
import {
  BadRequestException,
  ConflictException,
  ExecutionContext,
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Role } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { AuthService } from './auth.service';
import { RolesGuard } from './guards/roles.guard';
import { IS_PUBLIC_KEY } from './decorators/public.decorator';
import { ROLES_KEY } from './decorators/roles.decorator';
import { UsersService } from '../users/users.service';
import { AuthenticatedUser } from './auth.types';

function createConfigService() {
  return new ConfigService({
    NODE_ENV: 'test',
    JWT_SECRET: 'test-access-secret-123456',
    JWT_EXPIRES_IN: '15m',
    JWT_REFRESH_SECRET: 'test-refresh-secret-123456',
    JWT_REFRESH_EXPIRES_IN: '7d',
  });
}

function createMockPrisma() {
  const orgs: Array<{
    id: string;
    name: string;
    slug: string;
    industry: string | null;
    ratePerKwh: number;
    currency: string;
    createdAt: Date;
    updatedAt: Date;
  }> = [
    {
      id: 'org-1',
      name: 'Dhaka Smart Campus',
      slug: 'dhaka-campus',
      industry: 'Education',
      ratePerKwh: 8.5,
      currency: 'BDT',
      createdAt: new Date('2026-01-01T00:00:00Z'),
      updatedAt: new Date('2026-01-01T00:00:00Z'),
    },
  ];
  const users: Array<{
    id: string;
    orgId: string;
    email: string;
    passwordHash: string;
    name: string;
    role: Role;
    avatar: string | null;
    isActive: boolean;
    createdAt: Date;
    updatedAt: Date;
  }> = [];

  return {
    orgs,
    users,
    organization: {
      findUnique: async ({ where }: { where: { slug?: string; id?: string } }) =>
        orgs.find((o) => (where.slug ? o.slug === where.slug : o.id === where.id)) || null,
      findFirst: async () => orgs[0] || null,
      create: async ({ data }: { data: { name: string; slug: string } }) => {
        const created = {
          id: `org-${orgs.length + 1}`,
          name: data.name,
          slug: data.slug,
          industry: null,
          ratePerKwh: 8.5,
          currency: 'BDT',
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        orgs.push(created);
        return created;
      },
    },
    user: {
      findUnique: async ({
        where,
        include,
      }: {
        where: { email?: string; id?: string };
        include?: { organization?: boolean };
      }) => {
        const found =
          users.find((u) => (where.email ? u.email === where.email : u.id === where.id)) ||
          null;
        if (!found) return null;
        if (include?.organization) {
          return {
            ...found,
            organization: orgs.find((o) => o.id === found.orgId)!,
          };
        }
        return found;
      },
      findMany: async ({ where }: { where: { orgId: string } }) =>
        users.filter((u) => u.orgId === where.orgId),
      create: async ({
        data,
      }: {
        data: {
          orgId: string;
          email: string;
          name: string;
          passwordHash: string;
          role: Role;
          isActive?: boolean;
        };
      }) => {
        const created = {
          id: `usr-${users.length + 1}`,
          orgId: data.orgId,
          email: data.email,
          name: data.name,
          passwordHash: data.passwordHash,
          role: data.role,
          avatar: null,
          isActive: data.isActive ?? true,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        users.push(created);
        return created;
      },
      update: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: Partial<(typeof users)[number]>;
      }) => {
        const idx = users.findIndex((u) => u.id === where.id);
        users[idx] = { ...users[idx], ...data, updatedAt: new Date() };
        return users[idx];
      },
    },
  };
}

describe('AuthService', () => {
  test('registers a new organization and assigns ORG_ADMIN without leaking passwordHash', async () => {
    const prisma = createMockPrisma();
    const authService = new AuthService(
      prisma as never,
      new JwtService(),
      createConfigService(),
    );

    const res = await authService.register({
      name: 'Alice Admin',
      email: 'Alice@Example.com',
      password: 'Password@123',
      organizationName: 'Green Energy Corp',
    });

    assert.equal(res.user.email, 'alice@example.com');
    assert.equal(res.user.role, Role.ORG_ADMIN);
    assert.equal(res.organization.name, 'Green Energy Corp');
    assert.equal('passwordHash' in res.user, false);
    assert.ok(res.accessToken.length > 20);
    assert.ok(res.refreshToken.length > 20);
  });

  test('joins existing organization by slug as VIEWER and blocks duplicate email', async () => {
    const prisma = createMockPrisma();
    const authService = new AuthService(
      prisma as never,
      new JwtService(),
      createConfigService(),
    );

    const res = await authService.register({
      name: 'Bob Viewer',
      email: 'bob@dhaka-campus.edu.bd',
      password: 'Password@123',
      orgSlug: 'dhaka-campus',
    });

    assert.equal(res.user.role, Role.VIEWER);
    assert.equal(res.organization.id, 'org-1');

    await assert.rejects(
      () =>
        authService.register({
          name: 'Bob Clone',
          email: 'bob@dhaka-campus.edu.bd',
          password: 'Password@123',
        }),
      ConflictException,
    );
  });

  test('validates login credentials, blocks wrong password and suspended users', async () => {
    const prisma = createMockPrisma();
    const hash = await bcrypt.hash('Secret@2026', 10);
    prisma.users.push({
      id: 'usr-1',
      orgId: 'org-1',
      email: 'admin@gridsense.internal',
      passwordHash: hash,
      name: 'Admin',
      role: Role.SUPER_ADMIN,
      avatar: null,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const authService = new AuthService(
      prisma as never,
      new JwtService(),
      createConfigService(),
    );

    const loginRes = await authService.login({
      email: 'admin@gridsense.internal',
      password: 'Secret@2026',
    });
    assert.equal(loginRes.user.id, 'usr-1');

    await assert.rejects(
      () =>
        authService.login({
          email: 'admin@gridsense.internal',
          password: 'WrongPassword',
        }),
      UnauthorizedException,
    );

    prisma.users[0].isActive = false;
    await assert.rejects(
      () =>
        authService.login({
          email: 'admin@gridsense.internal',
          password: 'Secret@2026',
        }),
      UnauthorizedException,
    );
  });

  test('refreshes tokens only with valid refresh token', async () => {
    const prisma = createMockPrisma();
    const authService = new AuthService(
      prisma as never,
      new JwtService(),
      createConfigService(),
    );

    const reg = await authService.register({
      name: 'Refresh User',
      email: 'refresh@dhaka-campus.edu.bd',
      password: 'Password@123',
    });

    const refreshed = await authService.refreshTokens(reg.refreshToken);
    assert.ok(refreshed.accessToken);
    assert.equal(refreshed.user.email, 'refresh@dhaka-campus.edu.bd');

    // Passing accessToken to refresh endpoint must fail
    await assert.rejects(
      () => authService.refreshTokens(reg.accessToken),
      UnauthorizedException,
    );
  });
});

describe('RolesGuard', () => {
  function makeContext(
    user: AuthenticatedUser | undefined,
    metadata: { isPublic?: boolean; roles?: Role[] },
  ): ExecutionContext {
    const handler = () => {};
    const cls = class {};
    if (metadata.isPublic) {
      Reflect.defineMetadata(IS_PUBLIC_KEY, true, handler);
    }
    if (metadata.roles) {
      Reflect.defineMetadata(ROLES_KEY, metadata.roles, handler);
    }
    return {
      getHandler: () => handler,
      getClass: () => cls,
      switchToHttp: () => ({
        getRequest: () => ({ user }),
      }),
    } as unknown as ExecutionContext;
  }

  test('enforces role checks and allows SUPER_ADMIN override', () => {
    const guard = new RolesGuard(new Reflector());

    const viewer: AuthenticatedUser = {
      id: 'u1',
      orgId: 'org-1',
      email: 'v@test.com',
      name: 'Viewer',
      role: Role.VIEWER,
      avatar: null,
      isActive: true,
    };
    const orgAdmin: AuthenticatedUser = { ...viewer, role: Role.ORG_ADMIN };
    const superAdmin: AuthenticatedUser = { ...viewer, role: Role.SUPER_ADMIN };

    assert.equal(guard.canActivate(makeContext(undefined, { isPublic: true })), true);
    assert.equal(guard.canActivate(makeContext(viewer, {})), true);
    assert.equal(
      guard.canActivate(makeContext(orgAdmin, { roles: [Role.ORG_ADMIN] })),
      true,
    );
    assert.equal(
      guard.canActivate(makeContext(superAdmin, { roles: [Role.ORG_ADMIN] })),
      true,
    );

    assert.throws(
      () => guard.canActivate(makeContext(viewer, { roles: [Role.ORG_ADMIN] })),
      ForbiddenException,
    );
  });
});

describe('UsersService RBAC safeguards', () => {
  test('prevents privilege escalation, self-modification, and cross-org access', async () => {
    const prisma = createMockPrisma();
    prisma.users.push(
      {
        id: 'u-org-admin',
        orgId: 'org-1',
        email: 'orgadmin@test.com',
        passwordHash: 'hash',
        name: 'Org Admin',
        role: Role.ORG_ADMIN,
        avatar: null,
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        id: 'u-viewer',
        orgId: 'org-1',
        email: 'viewer@test.com',
        passwordHash: 'hash',
        name: 'Viewer',
        role: Role.VIEWER,
        avatar: null,
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        id: 'u-other-org',
        orgId: 'org-99',
        email: 'other@other.com',
        passwordHash: 'hash',
        name: 'Other Org User',
        role: Role.VIEWER,
        avatar: null,
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    );

    const usersService = new UsersService(prisma as never);
    const actor: AuthenticatedUser = {
      id: 'u-org-admin',
      orgId: 'org-1',
      email: 'orgadmin@test.com',
      name: 'Org Admin',
      role: Role.ORG_ADMIN,
      avatar: null,
      isActive: true,
    };

    await assert.rejects(
      () =>
        usersService.createUser(actor, {
          name: 'Bad Escalation',
          email: 'bad@test.com',
          role: Role.SUPER_ADMIN,
        }),
      ForbiddenException,
    );

    await assert.rejects(
      () => usersService.updateRole(actor, 'u-org-admin', { role: Role.VIEWER }),
      BadRequestException,
    );

    await assert.rejects(
      () => usersService.updateStatus(actor, 'u-org-admin', { isActive: false }),
      BadRequestException,
    );

    await assert.rejects(
      () => usersService.updateRole(actor, 'u-other-org', { role: Role.ANALYST }),
      NotFoundException,
    );

    const promoted = await usersService.updateRole(actor, 'u-viewer', {
      role: Role.ANALYST,
    });
    assert.equal(promoted.role, Role.ANALYST);
  });
});
