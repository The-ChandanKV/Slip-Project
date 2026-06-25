import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '@/store/authStore';
import { authApi } from '@/api/auth';
import type { User } from '@/types';

export function useAuth() {
  const navigate = useNavigate();
  const { user, isAuthenticated, setAuth, clearAuth } = useAuthStore();

  const login = useCallback(
    async (email: string, password: string) => {
      const response = await authApi.login(email, password);

      // Map the login response to our User type
      const userData: User = {
        id: response.user.id,
        name: response.user.name,
        email: response.user.email,
        phone: response.user.phone,
        role: {
          id: response.user.role.id,
          name: response.user.role.name,
          type: response.user.role.type,
          permissions: response.user.role.permissions,
        },
        organisation: {
          id: response.user.organisation.id,
          name: response.user.organisation.name,
          type: response.user.organisation.type,
        },
        permissions: response.user.role.permissions,
      };

      setAuth(userData, response.accessToken);
      navigate('/dashboard');
    },
    [setAuth, navigate]
  );

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      // Even if logout API fails, clear local state
    }
    clearAuth();
    navigate('/login');
  }, [clearAuth, navigate]);

  return {
    user,
    isAuthenticated,
    login,
    logout,
  };
}
