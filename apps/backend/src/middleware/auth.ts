import { Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config';
import prisma from '../config/prisma';
import { AuthRequest, JwtPayload } from '../types';
import { sendError } from '../utils/response';

/**
 * Check if a user's permissions array satisfies the required permission.
 *
 * Matching rules:
 *  - "*" grants everything
 *  - "slips:*" grants "slips:read", "slips:create", "slips:update", etc.
 *  - exact match: "slips:read" grants "slips:read"
 */
function permissionSatisfied(userPermissions: string[], required: string): boolean {
  // Global wildcard
  if (userPermissions.includes('*')) return true;

  // Exact match
  if (userPermissions.includes(required)) return true;

  // Namespace wildcard: e.g. "slips:*" covers "slips:create"
  const parts = required.split(':');
  if (parts.length >= 2) {
    const namespace = parts[0];
    if (userPermissions.includes(`${namespace}:*`)) return true;
  }

  return false;
}

/**
 * Middleware factory: hasPermission(permission)
 *
 * 1. Extracts JWT from Authorization header ("Bearer <token>") or "access_token" cookie
 * 2. Verifies token, loads user + role from DB, attaches req.user
 * 3. Checks if req.user.permissions satisfies the required permission
 * 4. Returns 401 if no/bad token, 403 if permission denied
 */
export function hasPermission(permission: string) {
  return async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      // 1. Extract token
      let token: string | undefined;

      const authHeader = req.headers.authorization;
      if (authHeader && authHeader.startsWith('Bearer ')) {
        token = authHeader.slice(7);
      }
      if (!token) {
        token = req.cookies?.access_token;
      }

      if (!token) {
        return sendError(res, 'Authentication required', 401);
      }

      // 2. Verify JWT
      let decoded: { userId: string };
      try {
        decoded = jwt.verify(token, config.jwt.accessSecret) as { userId: string };
      } catch {
        return sendError(res, 'Invalid or expired token', 401);
      }

      // 3. Load user with role
      const user = await prisma.user.findUnique({
        where: { id: decoded.userId },
        include: { role: true, organisation: true },
      });

      if (!user || !user.isActive) {
        return sendError(res, 'User not found or deactivated', 401);
      }

      // 4. Attach user payload to request
      const payload: JwtPayload = {
        userId: user.id,
        email: user.email,
        name: user.name,
        roleId: user.role.id,
        roleName: user.role.name,
        roleType: user.role.type,
        permissions: user.role.permissions,
        organisationId: user.organisationId,
      };

      req.user = payload;

      // 5. Check permission
      if (!permissionSatisfied(payload.permissions, permission)) {
        return sendError(res, `Permission denied: requires '${permission}'`, 403);
      }

      next();
    } catch (err) {
      console.error('[Auth Middleware Error]', err);
      return sendError(res, 'Internal authentication error', 500);
    }
  };
}

/**
 * Lightweight auth middleware that only verifies the JWT and attaches req.user.
 * Does NOT check any specific permission.
 * Useful for routes where you just need the user identity (e.g., /api/v1/auth/refresh).
 */
export function requireAuth() {
  return async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      let token: string | undefined;

      const authHeader = req.headers.authorization;
      if (authHeader && authHeader.startsWith('Bearer ')) {
        token = authHeader.slice(7);
      }
      if (!token) {
        token = req.cookies?.access_token;
      }

      if (!token) {
        return sendError(res, 'Authentication required', 401);
      }

      let decoded: { userId: string };
      try {
        decoded = jwt.verify(token, config.jwt.accessSecret) as { userId: string };
      } catch {
        return sendError(res, 'Invalid or expired token', 401);
      }

      const user = await prisma.user.findUnique({
        where: { id: decoded.userId },
        include: { role: true },
      });

      if (!user || !user.isActive) {
        return sendError(res, 'User not found or deactivated', 401);
      }

      req.user = {
        userId: user.id,
        email: user.email,
        name: user.name,
        roleId: user.role.id,
        roleName: user.role.name,
        roleType: user.role.type,
        permissions: user.role.permissions,
        organisationId: user.organisationId,
      };

      next();
    } catch (err) {
      console.error('[RequireAuth Error]', err);
      return sendError(res, 'Internal authentication error', 500);
    }
  };
}
