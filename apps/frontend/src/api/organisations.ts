import client from './client';
import type { ApiResponse, Organisation, CreateOrgData } from '@/types';

export const organisationsApi = {
  getOrganisations: async (): Promise<Organisation[]> => {
    const response = await client.get<ApiResponse<Organisation[]>>('/organisations');
    return response.data.data;
  },

  createOrganisation: async (data: CreateOrgData): Promise<Organisation> => {
    const response = await client.post<ApiResponse<Organisation>>(
      '/organisations',
      data
    );
    return response.data.data;
  },
};
