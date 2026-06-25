import { Router, Response } from 'express';
import { z } from 'zod';
import prisma from '../config/prisma';
import { AuthRequest } from '../types';
import { hasPermission } from '../middleware/auth';
import { sendSuccess, sendError } from '../utils/response';

const router = Router();

// All role routes require NG Super Admin ("*" permission)

// ─── Zod Schemas ─────────────────────────────────────────────────────────────

const createRoleSchema = z.object({
  name: z.string().min(1, 'Role name is required'),
  type: z.enum(['Vendor', 'Utility']),
  permissions: z.array(z.string()).min(1, 'At least one permission is required'),
  appScope: z.string().default('pdm'),
});

const updateRoleSchema = z.object({
  name: z.string().min(1).optional(),
  permissions: z.array(z.string()).optional(),
  appScope: z.string().optional(),
});

// ─── GET /api/v1/roles ───────────────────────────────────────────────────────

router.get(
  '/',
  hasPermission('*'),
  async (_req: AuthRequest, res: Response) => {
    try {
      const roles = await prisma.role.findMany({
        orderBy: { name: 'asc' },
        include: {
          _count: { select: { users: true } },
        },
      });

      return sendSuccess(res, roles);
    } catch (err) {
      console.error('[Roles List Error]', err);
      return sendError(res, 'Internal server error', 500);
    }
  }
);

// ─── POST /api/v1/roles ──────────────────────────────────────────────────────

router.post(
  '/',
  hasPermission('*'),
  async (req: AuthRequest, res: Response) => {
    try {
      const parsed = createRoleSchema.safeParse(req.body);
      if (!parsed.success) {
        const messages = parsed.error.errors.map(e => `${e.path.join('.')}: ${e.message}`);
        return sendError(res, messages.join('; '), 422);
      }

      const data = parsed.data;

      const role = await prisma.role.create({
        data: {
          name: data.name,
          type: data.type,
          permissions: data.permissions,
          appScope: data.appScope,
        },
      });

      return sendSuccess(res, role, {}, 201);
    } catch (err) {
      console.error('[Role Create Error]', err);
      return sendError(res, 'Internal server error', 500);
    }
  }
);

// ─── PUT /api/v1/roles/:id ───────────────────────────────────────────────────

router.put(
  '/:id',
  hasPermission('*'),
  async (req: AuthRequest, res: Response) => {
    try {
      const role = await prisma.role.findUnique({ where: { id: (req.params.id as string) } });
      if (!role) {
        return sendError(res, 'Role not found', 404);
      }

      const parsed = updateRoleSchema.safeParse(req.body);
      if (!parsed.success) {
        const messages = parsed.error.errors.map(e => `${e.path.join('.')}: ${e.message}`);
        return sendError(res, messages.join('; '), 422);
      }

      const data = parsed.data;
      const updateData: Record<string, unknown> = {};
      if (data.name !== undefined) updateData.name = data.name;
      if (data.permissions !== undefined) updateData.permissions = data.permissions;
      if (data.appScope !== undefined) updateData.appScope = data.appScope;

      const updated = await prisma.role.update({
        where: { id: (req.params.id as string) },
        data: updateData,
      });

      return sendSuccess(res, updated);
    } catch (err) {
      console.error('[Role Update Error]', err);
      return sendError(res, 'Internal server error', 500);
    }
  }
);

// ─── DELETE /api/v1/roles/:id ────────────────────────────────────────────────

router.delete(
  '/:id',
  hasPermission('*'),
  async (req: AuthRequest, res: Response) => {
    try {
      const role = await prisma.role.findUnique({
        where: { id: (req.params.id as string) },
        include: { _count: { select: { users: true } } },
      });

      if (!role) {
        return sendError(res, 'Role not found', 404);
      }

      if (role._count.users > 0) {
        return sendError(
          res,
          `Cannot delete role: ${role._count.users} user(s) still assigned to it`,
          409
        );
      }

      await prisma.role.delete({ where: { id: (req.params.id as string) } });

      return sendSuccess(res, { message: 'Role deleted successfully' });
    } catch (err) {
      console.error('[Role Delete Error]', err);
      return sendError(res, 'Internal server error', 500);
    }
  }
);

export default router;
