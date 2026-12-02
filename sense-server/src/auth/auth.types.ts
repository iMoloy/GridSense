import { Role } from '@prisma/client';

export interface JwtPayload {
  sub: string;
  email: string;
  orgId: string;
  role: Role;
  type: 'access' | 'refresh';
}

export interface AuthenticatedUser {
  id: string;
  orgId: string;
  email: string;
  name: string;
  role: Role;
  avatar: string | null;
  isActive: boolean;
}
