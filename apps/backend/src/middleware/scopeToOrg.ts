import { Response, NextFunction } from 'express';
import { AuthRequest } from '../types';
import { sendError } from '../utils/response';
import { RoleType } from '@prisma/client';

/**
 * scopeToOrg middleware
 *
 * Must be called AFTER hasPermission / requireAuth (so req.user exists).
 *
 * - If the user's role type is "Vendor", sets req.orgFilter to scope
 *   all queries to the user's own organisation.
 * - If the user's role type is "Utility", sets req.orgFilter to {} (no restriction).
 */
export function scopeToOrg(req: AuthRequest, res: Response, next: NextFunction) {
  if (!req.user) {
    return sendError(res, 'Authentication required before org scoping', 401);
  }

  if (req.user.roleType === RoleType.Vendor) {
    req.orgFilter = { organisationId: req.user.organisationId };
  } else {
    // Utility users can see all organisations
    req.orgFilter = {};
  }

  next();
}
