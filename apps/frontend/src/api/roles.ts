import client from './client';
import type { ApiResponse, Role, CreateRoleData } from '@/types';

export const rolesApi = {
  getRoles: async (): Promise<Role[]> => {
    const response = await client.get<ApiResponse<Role[]>>('/roles');
    return response.data.data;
  },

  createRole: async (data: CreateRoleData): Promise<Role> => {
    const response = await client.post<ApiResponse<Role>>('/roles', data);
    return response.data.data;
  },

  updateRole: async (
    id: string,
    data: Partial<CreateRoleData>
  ): Promise<Role> => {
    const response = await client.put<ApiResponse<Role>>(`/roles/${id}`, data);
    return response.data.data;
  },

  deleteRole: async (id: string): Promise<void> => {
    await client.delete(`/roles/${id}`);
  },
};
