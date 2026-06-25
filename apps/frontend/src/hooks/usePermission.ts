import { useCallback } from 'react';
import { useAuthStore } from '@/store/authStore';

/**
 * Permission checking hook.
 *
 * Matching rules (same as backend):
 *  - "*" grants everything
 *  - "slips:*" grants "slips:read", "slips:create", etc.
 *  - Exact match: "slips:read" grants "slips:read"
 */
export function usePermission() {
  const user = useAuthStore((state) => state.user);

  const hasPermission = useCallback(
    (permission: string): boolean => {
      if (!user?.permissions) return false;
      const perms = user.permissions;

      // Global wildcard
      if (perms.includes('*')) return true;

      // Exact match
      if (perms.includes(permission)) return true;

      // Namespace wildcard: "slips:*" covers "slips:create", "slips:read", etc.
      const parts = permission.split(':');
      if (parts.length >= 2) {
        const namespace = parts[0];
        if (perms.includes(`${namespace}:*`)) return true;
      }

      return false;
    },
    [user?.permissions]
  );

  return { hasPermission };
}
