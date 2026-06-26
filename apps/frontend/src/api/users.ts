import client from './client';
import type { ApiResponse, User, UserQueryParams, CreateUserData, PaginationMeta } from '@/types';

export const usersApi = {
  getUsers: async (
    params: UserQueryParams = {}
  ): Promise<{ data: User[]; meta: PaginationMeta }> => {
    const query = new URLSearchParams();
    if (params.page) query.set('page', String(params.page));
    if (params.perPage) query.set('perPage', String(params.perPage));
    if (params.role) query.set('role', params.role);
    if (params.search) query.set('search', params.search);
    if (params.organisationId) query.set('organisationId', params.organisationId);

    const response = await client.get<ApiResponse<User[]>>(
      `/users?${query.toString()}`
    );
    return {
      data: response.data.data,
      meta: response.data.meta as PaginationMeta,
    };
  },

  createUser: async (data: CreateUserData): Promise<User> => {
    const response = await client.post<ApiResponse<User>>('/users', data);
    return response.data.data;
  },

  updateUser: async (
    id: string,
    data: Partial<CreateUserData>
  ): Promise<User> => {
    const response = await client.put<ApiResponse<User>>(`/users/${id}`, data);
    return response.data.data;
  },

  deactivateUser: async (id: string): Promise<User> => {
    const response = await client.patch<ApiResponse<User>>(
      `/users/${id}/deactivate`
    );
    return response.data.data;
  },
};
