import client from './client';
import type {
  ApiResponse,
  Invoice,
  InvoiceQueryParams,
  CreateInvoiceData,
  PoliceSlip,
  AuditLog,
  PaginationMeta,
} from '@/types';

export const invoicesApi = {
  getInvoices: async (
    params: InvoiceQueryParams = {}
  ): Promise<{ data: Invoice[]; meta: PaginationMeta }> => {
    const query = new URLSearchParams();
    if (params.page) query.set('page', String(params.page));
    if (params.perPage) query.set('perPage', String(params.perPage));
    if (params.status) query.set('status', params.status);
    if (params.contractCompanyId) query.set('contractCompanyId', params.contractCompanyId);
    if (params.dateFrom) query.set('dateFrom', params.dateFrom);
    if (params.dateTo) query.set('dateTo', params.dateTo);

    const response = await client.get<ApiResponse<Invoice[]>>(
      `/invoices?${query.toString()}`
    );
    return {
      data: response.data.data,
      meta: response.data.meta as PaginationMeta,
    };
  },

  getInvoice: async (id: string): Promise<Invoice> => {
    const response = await client.get<ApiResponse<Invoice>>(`/invoices/${id}`);
    return response.data.data;
  },

  createInvoice: async (data: CreateInvoiceData): Promise<Invoice> => {
    const response = await client.post<ApiResponse<Invoice>>('/invoices', data);
    return response.data.data;
  },

  reconcileInvoice: async (
    id: string,
    slipIds: string[]
  ): Promise<Invoice> => {
    const response = await client.post<ApiResponse<Invoice>>(
      `/invoices/${id}/reconcile`,
      { slipIds }
    );
    return response.data.data;
  },

  markInvoicePaid: async (id: string): Promise<Invoice> => {
    const response = await client.patch<ApiResponse<Invoice>>(
      `/invoices/${id}/mark-paid`
    );
    return response.data.data;
  },

  getAvailableSlips: async (invoiceId: string): Promise<PoliceSlip[]> => {
    const response = await client.get<ApiResponse<PoliceSlip[]>>(
      `/invoices/${invoiceId}/available-slips`
    );
    return response.data.data;
  },

  getInvoiceAudit: async (id: string): Promise<AuditLog[]> => {
    const response = await client.get<ApiResponse<AuditLog[]>>(
      `/invoices/${id}/audit`
    );
    return response.data.data;
  },
};
