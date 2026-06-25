import { Router, Response } from 'express';
import { z } from 'zod';
import { SlipStatus } from '@prisma/client';
import prisma from '../config/prisma';
import { AuthRequest } from '../types';
import { hasPermission } from '../middleware/auth';
import { scopeToOrg } from '../middleware/scopeToOrg';
import { sendSuccess, sendError, paginationMeta } from '../utils/response';
import { writeAuditLog } from '../utils/auditLog';

const router = Router();

// ─── Zod Schemas ─────────────────────────────────────────────────────────────

const createSlipSchema = z.object({
  region: z.string().min(1, 'Region is required'),
  arboristDistrict: z.string().min(1, 'Arborist district is required'),
  arboristId: z.string().uuid().optional().nullable(),
  workType: z.string().min(1, 'Work type is required'),
  budgetCode: z.string().min(1, 'Budget code is required'),
  circuitId: z.string().min(1, 'Circuit ID is required'),
  vendorCompanyId: z.string().uuid('Invalid vendor company ID'),
  crewForeman: z.string().min(1, 'Crew foreman is required'),
  crewForemanPhone: z.string().min(1, 'Crew foreman phone is required'),
  detailDate: z.string().min(1, 'Detail date is required'),
  detailType: z.string().default('Hourly'),
  timeFrom: z.string().regex(/^\d{2}:\d{2}$/, 'Time must be in HH:MM format'),
  timeTo: z.string().regex(/^\d{2}:\d{2}$/, 'Time must be in HH:MM format'),
  hoursWorked: z.number().positive('Hours worked must be positive'),
  officerName: z.string().min(1, 'Officer name is required'),
  officerEmail: z.string().email('Invalid officer email'),
  officerPhone: z.string().min(1, 'Officer phone is required'),
  officerRank: z.string().min(1, 'Officer rank is required'),
  cruiserNumber: z.string().min(1, 'Cruiser number is required'),
  billingDepartment: z.string().min(1, 'Billing department is required'),
  hoursToBeBilled: z.number().nonnegative('Hours to be billed must be non-negative'),
  officerSignatureUrl: z.string().optional().nullable(),
});

const updateSlipSchema = createSlipSchema.partial();

const transitionSchema = z.object({
  toStatus: z.enum(['Billable', 'NonBillable', 'Confirmed']),
});

// ─── Slip state machine ─────────────────────────────────────────────────────

interface TransitionRule {
  from: SlipStatus;
  to: SlipStatus;
  permission: string;
}

const VALID_TRANSITIONS: TransitionRule[] = [
  { from: SlipStatus.Draft, to: SlipStatus.Billable, permission: 'slips:update' },
  { from: SlipStatus.Draft, to: SlipStatus.NonBillable, permission: 'slips:update' },
  { from: SlipStatus.Billable, to: SlipStatus.Confirmed, permission: 'slips:transition:billable' },
  { from: SlipStatus.Billable, to: SlipStatus.NonBillable, permission: 'slips:transition:billable' },
];

function findTransitionRule(from: SlipStatus, to: SlipStatus): TransitionRule | undefined {
  return VALID_TRANSITIONS.find(t => t.from === from && t.to === to);
}

function userHasPermission(permissions: string[], required: string): boolean {
  if (permissions.includes('*')) return true;
  if (permissions.includes(required)) return true;
  const parts = required.split(':');
  if (parts.length >= 2 && permissions.includes(`${parts[0]}:*`)) return true;
  return false;
}

// ─── GET /api/v1/slips ───────────────────────────────────────────────────────

router.get(
  '/',
  hasPermission('slips:read'),
  scopeToOrg,
  async (req: AuthRequest, res: Response) => {
    try {
      const page = Math.max(1, parseInt(req.query.page as string) || 1);
      const perPage = Math.min(100, Math.max(1, parseInt(req.query.perPage as string) || 20));
      const skip = (page - 1) * perPage;

      // Build where clause
      const where: Record<string, unknown> = {};

      // Org filter for vendor users
      if (req.orgFilter && req.orgFilter.organisationId) {
        where.vendorCompanyId = req.orgFilter.organisationId;
      }

      // Query filters
      if (req.query.status) {
        where.status = req.query.status as string;
      }
      if (req.query.region) {
        where.region = { contains: req.query.region as string, mode: 'insensitive' };
      }
      if (req.query.vendorCompanyId) {
        where.vendorCompanyId = req.query.vendorCompanyId as string;
      }
      if (req.query.arboristId) {
        where.arboristId = req.query.arboristId as string;
      }
      if (req.query.dateFrom || req.query.dateTo) {
        where.detailDate = {};
        if (req.query.dateFrom) {
          (where.detailDate as Record<string, unknown>).gte = new Date(req.query.dateFrom as string);
        }
        if (req.query.dateTo) {
          (where.detailDate as Record<string, unknown>).lte = new Date(req.query.dateTo as string);
        }
      }

      const [total, slips] = await Promise.all([
        prisma.policeSlip.count({ where }),
        prisma.policeSlip.findMany({
          where,
          skip,
          take: perPage,
          orderBy: { createdAt: 'desc' },
          include: {
            vendorCompany: { select: { id: true, name: true } },
            arborist: { select: { id: true, name: true } },
            createdBy: { select: { id: true, name: true } },
          },
        }),
      ]);

      return sendSuccess(res, slips, paginationMeta(total, page, perPage));
    } catch (err) {
      console.error('[Slips List Error]', err);
      return sendError(res, 'Internal server error', 500);
    }
  }
);

// ─── POST /api/v1/slips ──────────────────────────────────────────────────────

router.post(
  '/',
  hasPermission('slips:create'),
  scopeToOrg,
  async (req: AuthRequest, res: Response) => {
    try {
      const parsed = createSlipSchema.safeParse(req.body);
      if (!parsed.success) {
        const messages = parsed.error.errors.map(e => `${e.path.join('.')}: ${e.message}`);
        return sendError(res, messages.join('; '), 422);
      }

      const data = parsed.data;

      // Vendor users can only create slips for their own org
      if (req.orgFilter?.organisationId && data.vendorCompanyId !== req.user!.organisationId) {
        return sendError(res, 'Cannot create slips for another organisation', 403);
      }

      const slip = await prisma.policeSlip.create({
        data: {
          status: SlipStatus.Draft,
          region: data.region,
          arboristDistrict: data.arboristDistrict,
          arboristId: data.arboristId ?? null,
          workType: data.workType,
          budgetCode: data.budgetCode,
          circuitId: data.circuitId,
          vendorCompanyId: data.vendorCompanyId,
          crewForeman: data.crewForeman,
          crewForemanPhone: data.crewForemanPhone,
          detailDate: new Date(data.detailDate),
          detailType: data.detailType,
          timeFrom: data.timeFrom,
          timeTo: data.timeTo,
          hoursWorked: data.hoursWorked,
          officerName: data.officerName,
          officerEmail: data.officerEmail,
          officerPhone: data.officerPhone,
          officerRank: data.officerRank,
          cruiserNumber: data.cruiserNumber,
          billingDepartment: data.billingDepartment,
          hoursToBeBilled: data.hoursToBeBilled,
          officerSignatureUrl: data.officerSignatureUrl ?? null,
          createdById: req.user!.userId,
        },
        include: {
          vendorCompany: { select: { id: true, name: true } },
          createdBy: { select: { id: true, name: true } },
        },
      });

      // Audit log
      await writeAuditLog({
        entityType: 'PoliceSlip',
        entityId: slip.id,
        actorId: req.user!.userId,
        fromStatus: null,
        toStatus: 'Draft',
      });

      return sendSuccess(res, slip, {}, 201);
    } catch (err) {
      console.error('[Slip Create Error]', err);
      return sendError(res, 'Internal server error', 500);
    }
  }
);

// ─── GET /api/v1/slips/:id ───────────────────────────────────────────────────

router.get(
  '/:id',
  hasPermission('slips:read'),
  scopeToOrg,
  async (req: AuthRequest, res: Response) => {
    try {
      const slip = await prisma.policeSlip.findUnique({
        where: { id: (req.params.id as string) },
        include: {
          vendorCompany: { select: { id: true, name: true, type: true } },
          arborist: { select: { id: true, name: true, email: true } },
          createdBy: { select: { id: true, name: true, email: true } },
          invoice: { select: { id: true, ngInvoiceNumber: true, status: true } },
        },
      });

      if (!slip) {
        return sendError(res, 'Slip not found', 404);
      }

      // Org scope check: vendor users can only see their own org's slips
      if (req.orgFilter?.organisationId && slip.vendorCompanyId !== req.user!.organisationId) {
        return sendError(res, 'Access denied', 403);
      }

      return sendSuccess(res, slip);
    } catch (err) {
      console.error('[Slip Detail Error]', err);
      return sendError(res, 'Internal server error', 500);
    }
  }
);

// ─── PUT /api/v1/slips/:id ───────────────────────────────────────────────────

router.put(
  '/:id',
  hasPermission('slips:update'),
  scopeToOrg,
  async (req: AuthRequest, res: Response) => {
    try {
      const slip = await prisma.policeSlip.findUnique({
        where: { id: (req.params.id as string) },
      });

      if (!slip) {
        return sendError(res, 'Slip not found', 404);
      }

      // Org scope check
      if (req.orgFilter?.organisationId && slip.vendorCompanyId !== req.user!.organisationId) {
        return sendError(res, 'Access denied', 403);
      }

      // Only allow editing Draft or Billable slips
      if (slip.status !== SlipStatus.Draft && slip.status !== SlipStatus.Billable) {
        return sendError(res, `Cannot edit slip in '${slip.status}' status. Only Draft or Billable slips can be edited.`, 403);
      }

      const parsed = updateSlipSchema.safeParse(req.body);
      if (!parsed.success) {
        const messages = parsed.error.errors.map(e => `${e.path.join('.')}: ${e.message}`);
        return sendError(res, messages.join('; '), 422);
      }

      const data = parsed.data;
      const updateData: Record<string, unknown> = {};

      // Map validated fields to update
      if (data.region !== undefined) updateData.region = data.region;
      if (data.arboristDistrict !== undefined) updateData.arboristDistrict = data.arboristDistrict;
      if (data.arboristId !== undefined) updateData.arboristId = data.arboristId;
      if (data.workType !== undefined) updateData.workType = data.workType;
      if (data.budgetCode !== undefined) updateData.budgetCode = data.budgetCode;
      if (data.circuitId !== undefined) updateData.circuitId = data.circuitId;
      if (data.crewForeman !== undefined) updateData.crewForeman = data.crewForeman;
      if (data.crewForemanPhone !== undefined) updateData.crewForemanPhone = data.crewForemanPhone;
      if (data.detailDate !== undefined) updateData.detailDate = new Date(data.detailDate);
      if (data.detailType !== undefined) updateData.detailType = data.detailType;
      if (data.timeFrom !== undefined) updateData.timeFrom = data.timeFrom;
      if (data.timeTo !== undefined) updateData.timeTo = data.timeTo;
      if (data.hoursWorked !== undefined) updateData.hoursWorked = data.hoursWorked;
      if (data.officerName !== undefined) updateData.officerName = data.officerName;
      if (data.officerEmail !== undefined) updateData.officerEmail = data.officerEmail;
      if (data.officerPhone !== undefined) updateData.officerPhone = data.officerPhone;
      if (data.officerRank !== undefined) updateData.officerRank = data.officerRank;
      if (data.cruiserNumber !== undefined) updateData.cruiserNumber = data.cruiserNumber;
      if (data.billingDepartment !== undefined) updateData.billingDepartment = data.billingDepartment;
      if (data.hoursToBeBilled !== undefined) updateData.hoursToBeBilled = data.hoursToBeBilled;
      if (data.officerSignatureUrl !== undefined) updateData.officerSignatureUrl = data.officerSignatureUrl;

      const updated = await prisma.policeSlip.update({
        where: { id: (req.params.id as string) },
        data: updateData,
        include: {
          vendorCompany: { select: { id: true, name: true } },
          arborist: { select: { id: true, name: true } },
          createdBy: { select: { id: true, name: true } },
        },
      });

      return sendSuccess(res, updated);
    } catch (err) {
      console.error('[Slip Update Error]', err);
      return sendError(res, 'Internal server error', 500);
    }
  }
);

// ─── PATCH /api/v1/slips/:id/status ──────────────────────────────────────────

router.patch(
  '/:id/status',
  hasPermission('slips:read'), // We do fine-grained permission check below
  scopeToOrg,
  async (req: AuthRequest, res: Response) => {
    try {
      const parsed = transitionSchema.safeParse(req.body);
      if (!parsed.success) {
        return sendError(res, parsed.error.errors[0].message, 422);
      }

      const { toStatus } = parsed.data;

      const slip = await prisma.policeSlip.findUnique({
        where: { id: (req.params.id as string) },
      });

      if (!slip) {
        return sendError(res, 'Slip not found', 404);
      }

      // Org scope check
      if (req.orgFilter?.organisationId && slip.vendorCompanyId !== req.user!.organisationId) {
        return sendError(res, 'Access denied', 403);
      }

      // Find valid transition
      const rule = findTransitionRule(slip.status, toStatus as SlipStatus);
      if (!rule) {
        return sendError(
          res,
          `Invalid transition: ${slip.status} → ${toStatus}. This transition is not allowed.`,
          403
        );
      }

      // Check the specific permission required for this transition
      if (!userHasPermission(req.user!.permissions, rule.permission)) {
        return sendError(
          res,
          `Permission denied: requires '${rule.permission}' for transition ${slip.status} → ${toStatus}`,
          403
        );
      }

      const updated = await prisma.policeSlip.update({
        where: { id: (req.params.id as string) },
        data: { status: toStatus as SlipStatus },
        include: {
          vendorCompany: { select: { id: true, name: true } },
          arborist: { select: { id: true, name: true } },
          createdBy: { select: { id: true, name: true } },
        },
      });

      // Write audit log
      await writeAuditLog({
        entityType: 'PoliceSlip',
        entityId: slip.id,
        actorId: req.user!.userId,
        fromStatus: slip.status,
        toStatus: toStatus,
      });

      return sendSuccess(res, updated);
    } catch (err) {
      console.error('[Slip Transition Error]', err);
      return sendError(res, 'Internal server error', 500);
    }
  }
);

// ─── GET /api/v1/slips/:id/audit ─────────────────────────────────────────────

router.get(
  '/:id/audit',
  hasPermission('slips:read'),
  scopeToOrg,
  async (req: AuthRequest, res: Response) => {
    try {
      // Verify the slip exists and user has access
      const slip = await prisma.policeSlip.findUnique({
        where: { id: (req.params.id as string) },
      });

      if (!slip) {
        return sendError(res, 'Slip not found', 404);
      }

      if (req.orgFilter?.organisationId && slip.vendorCompanyId !== req.user!.organisationId) {
        return sendError(res, 'Access denied', 403);
      }

      const auditLogs = await prisma.auditLog.findMany({
        where: {
          entityType: 'PoliceSlip',
          entityId: (req.params.id as string),
        },
        orderBy: { createdAt: 'desc' },
        include: {
          actor: { select: { id: true, name: true, email: true } },
        },
      });

      return sendSuccess(res, auditLogs);
    } catch (err) {
      console.error('[Slip Audit Error]', err);
      return sendError(res, 'Internal server error', 500);
    }
  }
);

export default router;
