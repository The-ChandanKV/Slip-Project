import { Router, Response } from 'express';
import { z } from 'zod';
import { InvoiceStatus, SlipStatus } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import prisma from '../config/prisma';
import { AuthRequest } from '../types';
import { hasPermission } from '../middleware/auth';
import { scopeToOrg } from '../middleware/scopeToOrg';
import { sendSuccess, sendError, paginationMeta, parseHHMM, formatMinutesToHHMM } from '../utils/response';
import { writeAuditLog } from '../utils/auditLog';

const router = Router();

// ─── Zod Schemas ─────────────────────────────────────────────────────────────

const createInvoiceSchema = z.object({
  contractCompanyId: z.string().uuid('Invalid contract company ID'),
  ngInvoiceNumber: z.string().min(1, 'NG invoice number is required'),
  vendorInvoiceNumber: z.string().optional().nullable(),
  totalHours: z.string().regex(/^\d{1,5}:\d{2}$/, 'Total hours must be in HH:MM format'),
  invoiceAmount: z.number().nonnegative('Invoice amount must be non-negative'),
  invoiceDate: z.string().min(1, 'Invoice date is required'),
});

const updateInvoiceSchema = createInvoiceSchema.partial();

const reconcileSchema = z.object({
  slipIds: z.array(z.string().uuid()).min(1, 'At least one slip ID is required'),
});

// ─── GET /api/v1/invoices ────────────────────────────────────────────────────

router.get(
  '/',
  hasPermission('invoices:read'),
  scopeToOrg,
  async (req: AuthRequest, res: Response) => {
    try {
      const page = Math.max(1, parseInt(req.query.page as string) || 1);
      const perPage = Math.min(100, Math.max(1, parseInt(req.query.perPage as string) || 20));
      const skip = (page - 1) * perPage;

      const where: Record<string, unknown> = {};

      // Org filter for vendor users
      if (req.orgFilter?.organisationId) {
        where.contractCompanyId = req.orgFilter.organisationId;
      }

      if (req.query.status) {
        where.status = req.query.status as string;
      }
      if (req.query.contractCompanyId) {
        where.contractCompanyId = req.query.contractCompanyId as string;
      }
      if (req.query.dateFrom || req.query.dateTo) {
        where.invoiceDate = {};
        if (req.query.dateFrom) {
          (where.invoiceDate as Record<string, unknown>).gte = new Date(req.query.dateFrom as string);
        }
        if (req.query.dateTo) {
          (where.invoiceDate as Record<string, unknown>).lte = new Date(req.query.dateTo as string);
        }
      }

      const [total, invoices] = await Promise.all([
        prisma.invoice.count({ where }),
        prisma.invoice.findMany({
          where,
          skip,
          take: perPage,
          orderBy: { createdAt: 'desc' },
          include: {
            contractCompany: { select: { id: true, name: true } },
            createdBy: { select: { id: true, name: true } },
            slips: {
              select: { id: true, status: true, hoursToBeBilled: true, officerName: true },
            },
          },
        }),
      ]);

      return sendSuccess(res, invoices, paginationMeta(total, page, perPage));
    } catch (err) {
      console.error('[Invoice List Error]', err);
      return sendError(res, 'Internal server error', 500);
    }
  }
);

// ─── POST /api/v1/invoices ───────────────────────────────────────────────────

router.post(
  '/',
  hasPermission('invoices:create'),
  scopeToOrg,
  async (req: AuthRequest, res: Response) => {
    try {
      const parsed = createInvoiceSchema.safeParse(req.body);
      if (!parsed.success) {
        const messages = parsed.error.errors.map(e => `${e.path.join('.')}: ${e.message}`);
        return sendError(res, messages.join('; '), 422);
      }

      const data = parsed.data;

      // Vendor users can only create invoices for their own org
      if (req.orgFilter?.organisationId && data.contractCompanyId !== req.user!.organisationId) {
        return sendError(res, 'Cannot create invoices for another organisation', 403);
      }

      const invoice = await prisma.invoice.create({
        data: {
          status: InvoiceStatus.NotReconciled,
          contractCompanyId: data.contractCompanyId,
          ngInvoiceNumber: data.ngInvoiceNumber,
          vendorInvoiceNumber: data.vendorInvoiceNumber ?? null,
          totalHours: data.totalHours,
          invoiceAmount: data.invoiceAmount,
          invoiceDate: new Date(data.invoiceDate),
          createdById: req.user!.userId,
        },
        include: {
          contractCompany: { select: { id: true, name: true } },
          createdBy: { select: { id: true, name: true } },
        },
      });

      await writeAuditLog({
        entityType: 'Invoice',
        entityId: invoice.id,
        actorId: req.user!.userId,
        fromStatus: null,
        toStatus: 'NotReconciled',
      });

      return sendSuccess(res, invoice, {}, 201);
    } catch (err) {
      console.error('[Invoice Create Error]', err);
      return sendError(res, 'Internal server error', 500);
    }
  }
);

// ─── GET /api/v1/invoices/:id ────────────────────────────────────────────────

router.get(
  '/:id',
  hasPermission('invoices:read'),
  scopeToOrg,
  async (req: AuthRequest, res: Response) => {
    try {
      const invoice = await prisma.invoice.findUnique({
        where: { id: (req.params.id as string) },
        include: {
          contractCompany: { select: { id: true, name: true, type: true } },
          createdBy: { select: { id: true, name: true, email: true } },
          paidBy: { select: { id: true, name: true, email: true } },
          slips: {
            include: {
              vendorCompany: { select: { id: true, name: true } },
              createdBy: { select: { id: true, name: true } },
            },
          },
        },
      });

      if (!invoice) {
        return sendError(res, 'Invoice not found', 404);
      }

      // Org scope check
      if (req.orgFilter?.organisationId && invoice.contractCompanyId !== req.user!.organisationId) {
        return sendError(res, 'Access denied', 403);
      }

      // Compute reconciled hours and difference
      const invoiceMinutes = parseHHMM(invoice.totalHours);
      let reconciledMinutes = 0;
      for (const slip of invoice.slips) {
        reconciledMinutes += Number(slip.hoursToBeBilled) * 60;
      }

      const differenceMinutes = invoiceMinutes - reconciledMinutes;

      return sendSuccess(res, {
        ...invoice,
        reconciledHours: formatMinutesToHHMM(Math.round(reconciledMinutes)),
        difference: formatMinutesToHHMM(Math.round(differenceMinutes)),
      });
    } catch (err) {
      console.error('[Invoice Detail Error]', err);
      return sendError(res, 'Internal server error', 500);
    }
  }
);

// ─── PUT /api/v1/invoices/:id ────────────────────────────────────────────────

router.put(
  '/:id',
  hasPermission('invoices:update'),
  scopeToOrg,
  async (req: AuthRequest, res: Response) => {
    try {
      const invoice = await prisma.invoice.findUnique({
        where: { id: (req.params.id as string) },
      });

      if (!invoice) {
        return sendError(res, 'Invoice not found', 404);
      }

      if (req.orgFilter?.organisationId && invoice.contractCompanyId !== req.user!.organisationId) {
        return sendError(res, 'Access denied', 403);
      }

      if (invoice.status !== InvoiceStatus.NotReconciled) {
        return sendError(res, `Cannot edit invoice in '${invoice.status}' status. Only NotReconciled invoices can be edited.`, 403);
      }

      const parsed = updateInvoiceSchema.safeParse(req.body);
      if (!parsed.success) {
        const messages = parsed.error.errors.map(e => `${e.path.join('.')}: ${e.message}`);
        return sendError(res, messages.join('; '), 422);
      }

      const data = parsed.data;
      const updateData: Record<string, unknown> = {};

      if (data.ngInvoiceNumber !== undefined) updateData.ngInvoiceNumber = data.ngInvoiceNumber;
      if (data.vendorInvoiceNumber !== undefined) updateData.vendorInvoiceNumber = data.vendorInvoiceNumber;
      if (data.totalHours !== undefined) updateData.totalHours = data.totalHours;
      if (data.invoiceAmount !== undefined) updateData.invoiceAmount = data.invoiceAmount;
      if (data.invoiceDate !== undefined) updateData.invoiceDate = new Date(data.invoiceDate);

      const updated = await prisma.invoice.update({
        where: { id: (req.params.id as string) },
        data: updateData,
        include: {
          contractCompany: { select: { id: true, name: true } },
          createdBy: { select: { id: true, name: true } },
        },
      });

      return sendSuccess(res, updated);
    } catch (err) {
      console.error('[Invoice Update Error]', err);
      return sendError(res, 'Internal server error', 500);
    }
  }
);

// ─── POST /api/v1/invoices/:id/reconcile ─────────────────────────────────────

router.post(
  '/:id/reconcile',
  hasPermission('invoices:update'),
  scopeToOrg,
  async (req: AuthRequest, res: Response) => {
    try {
      const parsed = reconcileSchema.safeParse(req.body);
      if (!parsed.success) {
        return sendError(res, parsed.error.errors[0].message, 422);
      }

      const { slipIds } = parsed.data;

      // Load the invoice
      const invoice = await prisma.invoice.findUnique({
        where: { id: (req.params.id as string) },
      });

      if (!invoice) {
        return sendError(res, 'Invoice not found', 404);
      }

      if (req.orgFilter?.organisationId && invoice.contractCompanyId !== req.user!.organisationId) {
        return sendError(res, 'Access denied', 403);
      }

      // Only allow reconciliation on NotReconciled or PartiallyReconciled
      if (invoice.status === InvoiceStatus.Paid) {
        return sendError(res, 'Cannot reconcile a Paid invoice', 403);
      }

      // Fetch all specified slips
      const slips = await prisma.policeSlip.findMany({
        where: { id: { in: slipIds } },
      });

      // Validate all slips exist
      if (slips.length !== slipIds.length) {
        const foundIds = slips.map(s => s.id);
        const missing = slipIds.filter(id => !foundIds.includes(id));
        return sendError(res, `Slips not found: ${missing.join(', ')}`, 404);
      }

      // Validate all slips are Confirmed
      const nonConfirmed = slips.filter(s => s.status !== SlipStatus.Confirmed);
      if (nonConfirmed.length > 0) {
        return sendError(
          res,
          `All slips must be in Confirmed status. Non-confirmed: ${nonConfirmed.map(s => s.id).join(', ')}`,
          422
        );
      }

      // Validate all slips belong to the same org as the invoice
      const wrongOrg = slips.filter(s => s.vendorCompanyId !== invoice.contractCompanyId);
      if (wrongOrg.length > 0) {
        return sendError(res, 'All slips must belong to the same organisation as the invoice', 422);
      }

      // Calculate reconciled hours (sum of hoursToBeBilled in minutes)
      let reconciledMinutes = 0;
      for (const slip of slips) {
        // hoursToBeBilled is stored as Decimal (hours as a number, e.g., 8.5)
        reconciledMinutes += Number(slip.hoursToBeBilled) * 60;
      }
      reconciledMinutes = Math.round(reconciledMinutes);

      // Parse invoice totalHours to minutes
      const invoiceMinutes = parseHHMM(invoice.totalHours);

      // Calculate difference
      const differenceMinutes = invoiceMinutes - reconciledMinutes;

      // Determine new status
      const newStatus = differenceMinutes === 0
        ? InvoiceStatus.Reconciled
        : InvoiceStatus.PartiallyReconciled;

      // First, detach all previously attached slips (reset their invoiceId)
      await prisma.policeSlip.updateMany({
        where: { invoiceId: invoice.id },
        data: { invoiceId: null },
      });

      // Then attach the new set of slips
      await prisma.policeSlip.updateMany({
        where: { id: { in: slipIds } },
        data: { invoiceId: invoice.id },
      });

      // Update the invoice status
      const previousStatus = invoice.status;
      const updated = await prisma.invoice.update({
        where: { id: invoice.id },
        data: { status: newStatus },
        include: {
          contractCompany: { select: { id: true, name: true } },
          createdBy: { select: { id: true, name: true } },
          slips: {
            select: { id: true, status: true, hoursToBeBilled: true, officerName: true, region: true, detailDate: true },
          },
        },
      });

      // Write audit log
      await writeAuditLog({
        entityType: 'Invoice',
        entityId: invoice.id,
        actorId: req.user!.userId,
        fromStatus: previousStatus,
        toStatus: newStatus,
      });

      return sendSuccess(res, {
        ...updated,
        reconciledHours: formatMinutesToHHMM(reconciledMinutes),
        invoiceHours: invoice.totalHours,
        difference: formatMinutesToHHMM(differenceMinutes),
        reconciledSlipCount: slipIds.length,
      });
    } catch (err) {
      console.error('[Invoice Reconcile Error]', err);
      return sendError(res, 'Internal server error', 500);
    }
  }
);

// ─── PATCH /api/v1/invoices/:id/mark-paid ────────────────────────────────────

router.patch(
  '/:id/mark-paid',
  hasPermission('invoices:reconcile'),
  scopeToOrg,
  async (req: AuthRequest, res: Response) => {
    try {
      const invoice = await prisma.invoice.findUnique({
        where: { id: (req.params.id as string) },
      });

      if (!invoice) {
        return sendError(res, 'Invoice not found', 404);
      }

      // Only Reconciled invoices can be marked as Paid
      if (invoice.status !== InvoiceStatus.Reconciled) {
        return sendError(
          res,
          `Cannot mark as paid: invoice is '${invoice.status}'. Only Reconciled invoices can be marked as Paid.`,
          403
        );
      }

      const previousStatus = invoice.status;
      const updated = await prisma.invoice.update({
        where: { id: invoice.id },
        data: {
          status: InvoiceStatus.Paid,
          paidAt: new Date(),
          paidById: req.user!.userId,
        },
        include: {
          contractCompany: { select: { id: true, name: true } },
          createdBy: { select: { id: true, name: true } },
          paidBy: { select: { id: true, name: true } },
        },
      });

      await writeAuditLog({
        entityType: 'Invoice',
        entityId: invoice.id,
        actorId: req.user!.userId,
        fromStatus: previousStatus,
        toStatus: 'Paid',
      });

      return sendSuccess(res, updated);
    } catch (err) {
      console.error('[Invoice MarkPaid Error]', err);
      return sendError(res, 'Internal server error', 500);
    }
  }
);

// ─── GET /api/v1/invoices/:id/available-slips ────────────────────────────────

router.get(
  '/:id/available-slips',
  hasPermission('invoices:read'),
  scopeToOrg,
  async (req: AuthRequest, res: Response) => {
    try {
      const invoice = await prisma.invoice.findUnique({
        where: { id: (req.params.id as string) },
      });

      if (!invoice) {
        return sendError(res, 'Invoice not found', 404);
      }

      if (req.orgFilter?.organisationId && invoice.contractCompanyId !== req.user!.organisationId) {
        return sendError(res, 'Access denied', 403);
      }

      // Find all Confirmed slips for the same org that are NOT attached to any invoice
      const availableSlips = await prisma.policeSlip.findMany({
        where: {
          status: SlipStatus.Confirmed,
          vendorCompanyId: invoice.contractCompanyId,
          invoiceId: null,
        },
        orderBy: { detailDate: 'desc' },
        include: {
          vendorCompany: { select: { id: true, name: true } },
          createdBy: { select: { id: true, name: true } },
        },
      });

      return sendSuccess(res, availableSlips);
    } catch (err) {
      console.error('[Available Slips Error]', err);
      return sendError(res, 'Internal server error', 500);
    }
  }
);

// ─── GET /api/v1/invoices/:id/audit ──────────────────────────────────────────

router.get(
  '/:id/audit',
  hasPermission('invoices:read'),
  scopeToOrg,
  async (req: AuthRequest, res: Response) => {
    try {
      const invoice = await prisma.invoice.findUnique({
        where: { id: (req.params.id as string) },
      });

      if (!invoice) {
        return sendError(res, 'Invoice not found', 404);
      }

      if (req.orgFilter?.organisationId && invoice.contractCompanyId !== req.user!.organisationId) {
        return sendError(res, 'Access denied', 403);
      }

      const auditLogs = await prisma.auditLog.findMany({
        where: {
          entityType: 'Invoice',
          entityId: (req.params.id as string),
        },
        orderBy: { createdAt: 'desc' },
        include: {
          actor: { select: { id: true, name: true, email: true } },
        },
      });

      return sendSuccess(res, auditLogs);
    } catch (err) {
      console.error('[Invoice Audit Error]', err);
      return sendError(res, 'Internal server error', 500);
    }
  }
);

export default router;
