import client from './client';
import type {
  ApiResponse,
  PoliceSlip,
  SlipQueryParams,
  CreateSlipData,
  AuditLog,
  PaginationMeta,
} from '@/types';

export const slipsApi = {
  getSlips: async (
    params: SlipQueryParams = {}
  ): Promise<{ data: PoliceSlip[]; meta: PaginationMeta }> => {
    const query = new URLSearchParams();
    if (params.page) query.set('page', String(params.page));
    if (params.perPage) query.set('perPage', String(params.perPage));
    if (params.status) query.set('status', params.status);
    if (params.region) query.set('region', params.region);
    if (params.arboristDistrict) query.set('arboristDistrict', params.arboristDistrict);
    if (params.vendorCompanyId) query.set('vendorCompanyId', params.vendorCompanyId);
    if (params.arboristId) query.set('arboristId', params.arboristId);
    if (params.dateFrom) query.set('dateFrom', params.dateFrom);
    if (params.dateTo) query.set('dateTo', params.dateTo);

    const response = await client.get<ApiResponse<PoliceSlip[]>>(
      `/slips?${query.toString()}`
    );
    return {
      data: response.data.data,
      meta: response.data.meta as PaginationMeta,
    };
  },

  getSlip: async (id: string): Promise<PoliceSlip> => {
    const response = await client.get<ApiResponse<PoliceSlip>>(`/slips/${id}`);
    return response.data.data;
  },

  createSlip: async (data: CreateSlipData): Promise<PoliceSlip> => {
    const response = await client.post<ApiResponse<PoliceSlip>>('/slips', data);
    return response.data.data;
  },

  updateSlip: async (
    id: string,
    data: Partial<CreateSlipData>
  ): Promise<PoliceSlip> => {
    const response = await client.put<ApiResponse<PoliceSlip>>(
      `/slips/${id}`,
      data
    );
    return response.data.data;
  },

  transitionSlip: async (
    id: string,
    toStatus: string
  ): Promise<PoliceSlip> => {
    const response = await client.patch<ApiResponse<PoliceSlip>>(
      `/slips/${id}/status`,
      { toStatus }
    );
    return response.data.data;
  },

  getSlipAudit: async (id: string): Promise<AuditLog[]> => {
    const response = await client.get<ApiResponse<AuditLog[]>>(
      `/slips/${id}/audit`
    );
    return response.data.data;
  },

  uploadSignature: async (base64Data: string): Promise<string> => {
    const response = await client.post<ApiResponse<{ url: string }>>(
      '/slips/upload-signature',
      { signature: base64Data }
    );
    return response.data.data.url;
  },
};
