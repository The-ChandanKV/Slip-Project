import { Router, Response } from 'express';
import { z } from 'zod';
import bcrypt from 'bcrypt';
import prisma from '../config/prisma';
import { config } from '../config';
import { AuthRequest } from '../types';
import { hasPermission } from '../middleware/auth';
import { scopeToOrg } from '../middleware/scopeToOrg';
import { sendSuccess, sendError, paginationMeta } from '../utils/response';

const router = Router();

// ─── Zod Schemas ─────────────────────────────────────────────────────────────

const createUserSchema = z.object({
  name: z.string().min(1, 'Name is required'),
  email: z.string().email('Invalid email'),
  phone: z.string().min(1, 'Phone is required'),
  organisationId: z.string().uuid('Invalid organisation ID'),
  roleId: z.string().uuid('Invalid role ID'),
});

const updateUserSchema = z.object({
  name: z.string().min(1).optional(),
  phone: z.string().min(1).optional(),
  organisationId: z.string().uuid().optional(),
  roleId: z.string().uuid().optional(),
});

// ─── GET /api/v1/users ───────────────────────────────────────────────────────

router.get(
  '/',
  hasPermission('users:*'),
  scopeToOrg,
  async (req: AuthRequest, res: Response) => {
    try {
      const page = Math.max(1, parseInt(req.query.page as string) || 1);
      const perPage = Math.min(100, Math.max(1, parseInt(req.query.perPage as string) || 20));
      const skip = (page - 1) * perPage;

      const where: Record<string, unknown> = {};

      // Org scope for Vendor Super Admin
      if (req.orgFilter?.organisationId) {
        where.organisationId = req.orgFilter.organisationId;
      }

      const [total, users] = await Promise.all([
        prisma.user.count({ where }),
        prisma.user.findMany({
          where,
          skip,
          take: perPage,
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            isActive: true,
            createdAt: true,
            updatedAt: true,
            role: { select: { id: true, name: true, type: true, permissions: true } },
            organisation: { select: { id: true, name: true, type: true } },
          },
        }),
      ]);

      return sendSuccess(res, users, paginationMeta(total, page, perPage));
    } catch (err) {
      console.error('[Users List Error]', err);
      return sendError(res, 'Internal server error', 500);
    }
  }
);

// ─── POST /api/v1/users ──────────────────────────────────────────────────────

router.post(
  '/',
  hasPermission('users:*'),
  scopeToOrg,
  async (req: AuthRequest, res: Response) => {
    try {
      const parsed = createUserSchema.safeParse(req.body);
      if (!parsed.success) {
        const messages = parsed.error.errors.map(e => `${e.path.join('.')}: ${e.message}`);
        return sendError(res, messages.join('; '), 422);
      }

      const data = parsed.data;

      // Check if email already taken
      const existing = await prisma.user.findUnique({ where: { email: data.email } });
      if (existing) {
        return sendError(res, 'Email is already in use', 409);
      }

      // Vendor admins can only create users in their own org
      if (req.orgFilter?.organisationId && data.organisationId !== req.user!.organisationId) {
        return sendError(res, 'Cannot create users for another organisation', 403);
      }

      // Hash temporary password
      const passwordHash = await bcrypt.hash('Welcome123!', config.bcrypt.rounds);

      const user = await prisma.user.create({
        data: {
          name: data.name,
          email: data.email,
          phone: data.phone,
          passwordHash,
          organisationId: data.organisationId,
          roleId: data.roleId,
        },
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          isActive: true,
          createdAt: true,
          role: { select: { id: true, name: true, type: true } },
          organisation: { select: { id: true, name: true, type: true } },
        },
      });

      return sendSuccess(res, user, {}, 201);
    } catch (err) {
      console.error('[User Create Error]', err);
      return sendError(res, 'Internal server error', 500);
    }
  }
);

// ─── PUT /api/v1/users/:id ───────────────────────────────────────────────────

router.put(
  '/:id',
  hasPermission('users:*'),
  scopeToOrg,
  async (req: AuthRequest, res: Response) => {
    try {
      const user = await prisma.user.findUnique({ where: { id: (req.params.id as string) } });
      if (!user) {
        return sendError(res, 'User not found', 404);
      }

      // Vendor admin scope check
      if (req.orgFilter?.organisationId && user.organisationId !== req.user!.organisationId) {
        return sendError(res, 'Access denied', 403);
      }

      const parsed = updateUserSchema.safeParse(req.body);
      if (!parsed.success) {
        const messages = parsed.error.errors.map(e => `${e.path.join('.')}: ${e.message}`);
        return sendError(res, messages.join('; '), 422);
      }

      const data = parsed.data;
      const updateData: Record<string, unknown> = {};

      // Cannot change email per spec
      if (data.name !== undefined) updateData.name = data.name;
      if (data.phone !== undefined) updateData.phone = data.phone;
      if (data.organisationId !== undefined) updateData.organisationId = data.organisationId;
      if (data.roleId !== undefined) updateData.roleId = data.roleId;

      const updated = await prisma.user.update({
        where: { id: (req.params.id as string) },
        data: updateData,
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          isActive: true,
          updatedAt: true,
          role: { select: { id: true, name: true, type: true } },
          organisation: { select: { id: true, name: true, type: true } },
        },
      });

      return sendSuccess(res, updated);
    } catch (err) {
      console.error('[User Update Error]', err);
      return sendError(res, 'Internal server error', 500);
    }
  }
);

// ─── PATCH /api/v1/users/:id/deactivate ──────────────────────────────────────

router.patch(
  '/:id/deactivate',
  hasPermission('users:*'),
  scopeToOrg,
  async (req: AuthRequest, res: Response) => {
    try {
      const user = await prisma.user.findUnique({ where: { id: (req.params.id as string) } });
      if (!user) {
        return sendError(res, 'User not found', 404);
      }

      if (req.orgFilter?.organisationId && user.organisationId !== req.user!.organisationId) {
        return sendError(res, 'Access denied', 403);
      }

      const updated = await prisma.user.update({
        where: { id: (req.params.id as string) },
        data: { isActive: false },
        select: {
          id: true,
          name: true,
          email: true,
          isActive: true,
        },
      });

      return sendSuccess(res, updated);
    } catch (err) {
      console.error('[User Deactivate Error]', err);
      return sendError(res, 'Internal server error', 500);
    }
  }
);

export default router;
