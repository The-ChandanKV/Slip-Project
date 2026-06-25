import client from './client';
import type { ApiResponse, LoginResponse } from '@/types';

export const authApi = {
  login: async (email: string, password: string): Promise<LoginResponse> => {
    const response = await client.post<ApiResponse<LoginResponse>>('/auth/login', {
      email,
      password,
    });
    return response.data.data;
  },

  logout: async (): Promise<void> => {
    await client.post('/auth/logout');
  },

  refreshToken: async (): Promise<LoginResponse> => {
    const response = await client.post<ApiResponse<LoginResponse>>('/auth/refresh');
    return response.data.data;
  },
};
