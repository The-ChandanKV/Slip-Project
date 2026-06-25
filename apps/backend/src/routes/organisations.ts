import { Router, Response } from 'express';
import { z } from 'zod';
import prisma from '../config/prisma';
import { AuthRequest } from '../types';
import { hasPermission } from '../middleware/auth';
import { sendSuccess, sendError } from '../utils/response';

const router = Router();

// All organisation routes require NG Super Admin ("*" permission)

// ─── Zod Schema ──────────────────────────────────────────────────────────────

const createOrgSchema = z.object({
  name: z.string().min(1, 'Organisation name is required'),
  type: z.enum(['Vendor', 'Utility']),
});

// ─── GET /api/v1/organisations ───────────────────────────────────────────────

router.get(
  '/',
  hasPermission('*'),
  async (_req: AuthRequest, res: Response) => {
    try {
      const orgs = await prisma.organisation.findMany({
        orderBy: { name: 'asc' },
        include: {
          _count: { select: { users: true } },
        },
      });

      return sendSuccess(res, orgs);
    } catch (err) {
      console.error('[Organisations List Error]', err);
      return sendError(res, 'Internal server error', 500);
    }
  }
);

// ─── POST /api/v1/organisations ──────────────────────────────────────────────

router.post(
  '/',
  hasPermission('*'),
  async (req: AuthRequest, res: Response) => {
    try {
      const parsed = createOrgSchema.safeParse(req.body);
      if (!parsed.success) {
        const messages = parsed.error.errors.map(e => `${e.path.join('.')}: ${e.message}`);
        return sendError(res, messages.join('; '), 422);
      }

      const org = await prisma.organisation.create({
        data: parsed.data,
      });

      return sendSuccess(res, org, {}, 201);
    } catch (err) {
      console.error('[Organisation Create Error]', err);
      return sendError(res, 'Internal server error', 500);
    }
  }
);

// ─── GET /api/v1/organisations/:id ───────────────────────────────────────────

router.get(
  '/:id',
  hasPermission('*'),
  async (req: AuthRequest, res: Response) => {
    try {
      const org = await prisma.organisation.findUnique({
        where: { id: (req.params.id as string) },
        include: {
          users: {
            select: { id: true, name: true, email: true, isActive: true },
          },
          _count: { select: { users: true, slips: true, invoices: true } },
        },
      });

      if (!org) {
        return sendError(res, 'Organisation not found', 404);
      }

      return sendSuccess(res, org);
    } catch (err) {
      console.error('[Organisation Detail Error]', err);
      return sendError(res, 'Internal server error', 500);
    }
  }
);

export default router;
