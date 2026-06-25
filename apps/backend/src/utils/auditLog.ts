import prisma from '../config/prisma';

interface AuditParams {
  entityType: 'PoliceSlip' | 'Invoice';
  entityId: string;
  actorId: string;
  fromStatus?: string | null;
  toStatus: string;
}

/**
 * Write an audit log entry for any status transition
 */
export async function writeAuditLog(params: AuditParams): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        entityType: params.entityType,
        entityId: params.entityId,
        actorId: params.actorId,
        fromStatus: params.fromStatus ?? null,
        toStatus: params.toStatus,
      },
    });
  } catch (err) {
    // Audit log failure should NOT break the main operation
    console.error('[AuditLog] Write failed:', err);
  }
}
