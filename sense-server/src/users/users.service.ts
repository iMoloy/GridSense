import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Role, User } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { randomBytes } from 'crypto';
import { AuthenticatedUser } from '../auth/auth.types';
import { PrismaService } from '../prisma/prisma.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserRoleDto } from './dto/update-user-role.dto';
import { UpdateUserStatusDto } from './dto/update-user-status.dto';

export interface TeamMemberDto {
  id: string;
  orgId: string;
  name: string;
  email: string;
  role: Role;
  avatar: string | null;
  status: 'ACTIVE' | 'SUSPENDED';
  isActive: boolean;
  lastActiveAt: string;
}

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  toTeamMember(user: User): TeamMemberDto {
    return {
      id: user.id,
      orgId: user.orgId,
      name: user.name,
      email: user.email,
      role: user.role,
      avatar: user.avatar,
      status: user.isActive ? 'ACTIVE' : 'SUSPENDED',
      isActive: user.isActive,
      lastActiveAt: user.updatedAt.toISOString(),
    };
  }

  async findAllByOrg(orgId: string): Promise<TeamMemberDto[]> {
    const users = await this.prisma.user.findMany({
      where: { orgId },
      orderBy: { createdAt: 'asc' },
    });
    return users.map((u) => this.toTeamMember(u));
  }

  async createUser(actor: AuthenticatedUser, dto: CreateUserDto) {
    if (dto.role === Role.SUPER_ADMIN && actor.role !== Role.SUPER_ADMIN) {
      throw new ForbiddenException('Only SUPER_ADMIN can assign SUPER_ADMIN role');
    }

    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictException('A user with this email already exists');
    }

    const rawPassword = dto.password || randomBytes(16).toString('hex');
    const passwordHash = await bcrypt.hash(rawPassword, 10);

    const created = await this.prisma.user.create({
      data: {
        orgId: actor.orgId,
        email,
        name: dto.name.trim(),
        passwordHash,
        role: dto.role,
        isActive: true,
      },
    });

    return this.toTeamMember(created);
  }

  async updateRole(
    actor: AuthenticatedUser,
    targetId: string,
    dto: UpdateUserRoleDto,
  ) {
    const target = await this.prisma.user.findUnique({ where: { id: targetId } });
    if (!target || target.orgId !== actor.orgId) {
      throw new NotFoundException(`User with ID ${targetId} not found`);
    }

    if (target.id === actor.id) {
      throw new BadRequestException('You cannot change your own role');
    }

    if (
      (target.role === Role.SUPER_ADMIN || dto.role === Role.SUPER_ADMIN) &&
      actor.role !== Role.SUPER_ADMIN
    ) {
      throw new ForbiddenException('Only SUPER_ADMIN can modify SUPER_ADMIN role');
    }

    const updated = await this.prisma.user.update({
      where: { id: targetId },
      data: { role: dto.role },
    });

    return this.toTeamMember(updated);
  }

  async updateStatus(
    actor: AuthenticatedUser,
    targetId: string,
    dto: UpdateUserStatusDto,
  ) {
    const target = await this.prisma.user.findUnique({ where: { id: targetId } });
    if (!target || target.orgId !== actor.orgId) {
      throw new NotFoundException(`User with ID ${targetId} not found`);
    }

    if (target.id === actor.id) {
      throw new BadRequestException('You cannot deactivate your own account');
    }

    if (target.role === Role.SUPER_ADMIN && actor.role !== Role.SUPER_ADMIN) {
      throw new ForbiddenException('Only SUPER_ADMIN can suspend a SUPER_ADMIN');
    }

    const updated = await this.prisma.user.update({
      where: { id: targetId },
      data: { isActive: dto.isActive },
    });

    return this.toTeamMember(updated);
  }

  async remove(actor: AuthenticatedUser, targetId: string) {
    const target = await this.prisma.user.findUnique({ where: { id: targetId } });
    if (!target || target.orgId !== actor.orgId) {
      throw new NotFoundException(`User with ID ${targetId} not found`);
    }

    if (target.id === actor.id) {
      throw new BadRequestException('You cannot delete your own account');
    }

    if (target.role === Role.SUPER_ADMIN && actor.role !== Role.SUPER_ADMIN) {
      throw new ForbiddenException('Only SUPER_ADMIN can delete a SUPER_ADMIN');
    }

    await this.prisma.user.delete({ where: { id: targetId } });
    return { deleted: true, id: targetId };
  }
}
