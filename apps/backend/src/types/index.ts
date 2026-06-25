import { RoleType } from '@prisma/client';
import { Request } from 'express';

export interface JwtPayload {
  userId: string;
  email: string;
  name: string;
  roleId: string;
  roleName: string;
  roleType: RoleType;
  permissions: string[];
  organisationId: string;
}

export interface AuthRequest extends Request {
  user?: JwtPayload;
  orgFilter?: Record<string, string>;
}
