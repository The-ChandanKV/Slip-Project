import { Response } from 'express';

/**
 * Standard success response
 * { success: true, data: {}, meta: {} }
 */
export function sendSuccess(res: Response, data: unknown, meta?: unknown, status = 200) {
  return res.status(status).json({
    success: true,
    data,
    meta: meta || {},
  });
}

/**
 * Standard error response
 * { success: false, error: { code: "", message: "" } }
 */
export function sendError(res: Response, message: string, status = 400, code?: string) {
  return res.status(status).json({
    success: false,
    error: {
      code: code || statusCodeToCode(status),
      message,
    },
  });
}

function statusCodeToCode(status: number): string {
  switch (status) {
    case 400: return 'BAD_REQUEST';
    case 401: return 'UNAUTHORIZED';
    case 403: return 'FORBIDDEN';
    case 404: return 'NOT_FOUND';
    case 409: return 'CONFLICT';
    case 422: return 'VALIDATION_ERROR';
    case 500: return 'INTERNAL_ERROR';
    default: return 'ERROR';
  }
}

/**
 * Build pagination meta
 */
export function paginationMeta(total: number, page: number, perPage: number) {
  return {
    total,
    page,
    perPage,
    totalPages: Math.ceil(total / perPage),
  };
}

/**
 * Parse "HH:MM" to total minutes
 */
export function parseHHMM(timeStr: string): number {
  const parts = timeStr.split(':');
  if (parts.length !== 2) return 0;
  const hours = parseInt(parts[0], 10);
  const minutes = parseInt(parts[1], 10);
  if (isNaN(hours) || isNaN(minutes)) return 0;
  return hours * 60 + minutes;
}

/**
 * Format total minutes back to "HH:MM"
 */
export function formatMinutesToHHMM(totalMinutes: number): string {
  const sign = totalMinutes < 0 ? '-' : '';
  const abs = Math.abs(totalMinutes);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  return `${sign}${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
