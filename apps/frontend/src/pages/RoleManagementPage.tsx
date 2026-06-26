import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Edit2, Trash2, Plus } from 'lucide-react';

import { rolesApi } from '../api/roles';
import { useAuth } from '../hooks/useAuth';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { DataTable } from '../components/ui/DataTable';
import { Modal } from '../components/ui/Modal';
import { FormField } from '../components/ui/FormField';
import { toast } from '../components/ui/Toast';
import { Role } from '../types';

const roleSchema = z.object({
  name: z.string().min(1, 'Name is required'),
  type: z.enum(['Vendor', 'Utility'], { required_error: 'Type is required' }),
  appScope: z.string().default('pdm'),
  permissions: z.array(z.string()).min(1, 'At least one permission is required'),
});

type RoleFormData = z.infer<typeof roleSchema>;

const ALL_PERMISSIONS = {
  'Slip Permissions': [
    { id: 'slips:read', label: 'slips:read' },
    { id: 'slips:create', label: 'slips:create' },
    { id: 'slips:update', label: 'slips:update' },
    { id: 'slips:delete', label: 'slips:delete' },
    { id: 'slips:transition:billable', label: 'slips:transition:billable' },
    { id: 'slips:*', label: 'slips:* (select all slips)' },
  ],
  'Invoice Permissions': [
    { id: 'invoices:read', label: 'invoices:read' },
    { id: 'invoices:create', label: 'invoices:create' },
    { id: 'invoices:update', label: 'invoices:update' },
    { id: 'invoices:reconcile', label: 'invoices:reconcile' },
    { id: 'invoices:*', label: 'invoices:* (select all invoices)' },
  ],
  'Admin Permissions': [
    { id: 'users:*', label: 'users:*' },
    { id: 'roles:*', label: 'roles:*' },
    { id: '*', label: '* (all permissions — super admin)' },
  ]
};

export const RoleManagementPage: React.FC = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<Role | null>(null);
  const [deletingRole, setDeletingRole] = useState<Role | null>(null);

  const { data: roles, isLoading } = useQuery({
    queryKey: ['roles'],
    queryFn: () => rolesApi.getRoles(),
  });

  const createMutation = useMutation({
    mutationFn: rolesApi.createRole,
    onSuccess: () => {
      toast.success('Role created successfully');
      setIsModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['roles'] });
      reset();
    },
    onError: (err: any) => toast.error(err?.response?.data?.error || 'Failed to create role')
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string, data: Partial<RoleFormData> }) => rolesApi.updateRole(id, data),
    onSuccess: () => {
      toast.success('Role updated successfully');
      setIsModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['roles'] });
      reset();
    },
    onError: (err: any) => toast.error(err?.response?.data?.error || 'Failed to update role')
  });

  const deleteMutation = useMutation({
    mutationFn: rolesApi.deleteRole,
    onSuccess: () => {
      toast.success('Role deleted successfully');
      setDeletingRole(null);
      queryClient.invalidateQueries({ queryKey: ['roles'] });
    },
    onError: (err: any) => {
      setDeletingRole(null);
      toast.error(err?.response?.data?.error || 'Failed to delete role');
    }
  });

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors }
  } = useForm<RoleFormData>({
    resolver: zodResolver(roleSchema),
    defaultValues: {
      appScope: 'pdm',
      permissions: []
    }
  });

  const currentPermissions = watch('permissions') || [];

  const handlePermissionChange = (permId: string, checked: boolean) => {
    let newPerms = [...currentPermissions];

    if (checked) {
      newPerms.push(permId);
      
      // Auto-check logic
      if (permId === '*') {
        // If super admin is checked, we can optionally check everything
        // But the logic requires only checking '*' is enough. We'll add it and let it be.
      } else if (permId === 'slips:*') {
        const slipPerms = ALL_PERMISSIONS['Slip Permissions'].map(p => p.id);
        newPerms = [...new Set([...newPerms, ...slipPerms])];
      } else if (permId === 'invoices:*') {
        const invoicePerms = ALL_PERMISSIONS['Invoice Permissions'].map(p => p.id);
        newPerms = [...new Set([...newPerms, ...invoicePerms])];
      }
    } else {
      newPerms = newPerms.filter(p => p !== permId);
      
      // Uncheck logic
      if (permId.startsWith('slips:') && permId !== 'slips:*') {
        newPerms = newPerms.filter(p => p !== 'slips:*');
      } else if (permId === 'slips:*') {
        const slipPerms = ALL_PERMISSIONS['Slip Permissions'].map(p => p.id);
        newPerms = newPerms.filter(p => !slipPerms.includes(p));
      }
      
      if (permId.startsWith('invoices:') && permId !== 'invoices:*') {
        newPerms = newPerms.filter(p => p !== 'invoices:*');
      } else if (permId === 'invoices:*') {
        const invoicePerms = ALL_PERMISSIONS['Invoice Permissions'].map(p => p.id);
        newPerms = newPerms.filter(p => !invoicePerms.includes(p));
      }

      newPerms = newPerms.filter(p => p !== '*');
    }

    setValue('permissions', newPerms, { shouldValidate: true });
  };

  const openAddModal = () => {
    setEditingRole(null);
    reset({ name: '', type: 'Vendor', appScope: 'pdm', permissions: [] });
    setIsModalOpen(true);
  };

  const openEditModal = (role: Role) => {
    setEditingRole(role);
    reset({
      name: role.name,
      type: role.type,
      appScope: role.appScope || 'pdm',
      permissions: role.permissions
    });
    setIsModalOpen(true);
  };

  const onSubmit = (data: RoleFormData) => {
    if (editingRole) {
      updateMutation.mutate({ id: editingRole.id, data });
    } else {
      createMutation.mutate(data);
    }
  };

  const columns: import('../components/ui/DataTable').Column<any>[] = [
    { header: 'Role Name', accessor: 'name', render: (val: unknown) => <span className="font-medium text-gray-900">{String(val)}</span> },
    { header: 'App Scope', accessor: 'appScope', render: (val: unknown) => <>{(val as string) || 'pdm'}</> },
    { header: 'Type', accessor: 'type', render: (val: unknown) => <Badge status={String(val) === 'Vendor' ? 'Billable' : 'Confirmed'} /> }, // Using existing badge colors
    { 
      header: 'Permissions', 
      accessor: 'permissions', 
      render: (val: unknown) => {
        const perms = val as string[];
        if (perms.includes('*')) return <span className="text-primary font-medium">Super Admin (*)</span>;
        
        const display = perms.slice(0, 3).join(', ');
        const remaining = perms.length - 3;
        
        return (
          <span className="text-gray-600 text-sm">
            {display}
            {remaining > 0 && <span className="text-gray-400 ml-1">(+{remaining} more)</span>}
          </span>
        );
      }
    },
    { 
      header: 'Actions', 
      accessor: 'id', 
      render: (id: unknown, row: Role) => (
        <div className="flex space-x-2">
          <button onClick={() => openEditModal(row)} className="text-gray-500 hover:text-primary p-1">
            <Edit2 size={18} />
          </button>
          <button onClick={() => setDeletingRole(row)} className="text-gray-500 hover:text-danger p-1">
            <Trash2 size={18} />
          </button>
        </div>
      ) 
    },
  ];

  if (user?.role?.name !== 'NG Super Admin') {
    return <div className="p-8 text-center text-red-500 font-medium">Access Denied</div>;
  }

  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-200">
      <div className="p-6 border-b border-gray-200 flex justify-between items-center">
        <h1 className="text-2xl font-bold text-gray-900">Role Management</h1>
        <Button onClick={openAddModal}>
          <Plus size={18} className="mr-2" /> Add Role
        </Button>
      </div>

      <div className="p-0">
        <DataTable 
          columns={columns}
          data={roles || []}
          loading={isLoading}
        />
      </div>

      <Modal
        open={isModalOpen}
        title={editingRole ? "Edit Role" : "Add New Role"}
        onClose={() => setIsModalOpen(false)}
        onConfirm={handleSubmit(onSubmit)}
        confirmLabel={editingRole ? "Save Changes" : "Create Role"}
        confirmLoading={createMutation.isPending || updateMutation.isPending}
      >
        <form className="space-y-4 py-2">
          <FormField label="Role Name" required error={errors.name?.message}>
            <input
              type="text"
              {...register('name')}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary outline-none"
            />
          </FormField>
          
          <FormField label="App Scope" required error={errors.appScope?.message}>
            <input
              type="text"
              {...register('appScope')}
              readOnly
              className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-gray-50 text-gray-500 outline-none cursor-not-allowed"
            />
          </FormField>
          
          <FormField label="Type" required error={errors.type?.message}>
            <div className="flex gap-4 mt-2">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="radio" value="Vendor" {...register('type')} className="text-primary focus:ring-primary" />
                <span className="text-sm text-gray-700">Vendor</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="radio" value="Utility" {...register('type')} className="text-primary focus:ring-primary" />
                <span className="text-sm text-gray-700">Utility</span>
              </label>
            </div>
          </FormField>
          
          <div className="pt-2">
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Permissions <span className="text-danger ml-0.5">*</span>
            </label>
            {errors.permissions?.message && (
              <p className="text-xs text-danger mb-2">{errors.permissions.message}</p>
            )}
            
            <div className="border border-gray-200 rounded-lg max-h-60 overflow-y-auto p-4 space-y-6 custom-scrollbar bg-gray-50/50">
              {Object.entries(ALL_PERMISSIONS).map(([group, perms]) => (
                <div key={group}>
                  <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-3">{group}</h4>
                  <div className="space-y-2">
                    {perms.map(perm => (
                      <label key={perm.id} className="flex items-start gap-3 cursor-pointer group">
                        <div className="flex items-center h-5">
                          <input
                            type="checkbox"
                            checked={currentPermissions.includes(perm.id) || currentPermissions.includes('*')}
                            onChange={(e) => handlePermissionChange(perm.id, e.target.checked)}
                            disabled={currentPermissions.includes('*') && perm.id !== '*'}
                            className="w-4 h-4 text-primary bg-white border-gray-300 rounded focus:ring-primary focus:ring-2 cursor-pointer disabled:opacity-50"
                          />
                        </div>
                        <span className={`text-sm ${
                          perm.id.includes('*') ? 'font-medium text-gray-900' : 'text-gray-600'
                        } group-hover:text-gray-900 transition-colors`}>
                          {perm.label}
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </form>
      </Modal>

      <Modal
        open={!!deletingRole}
        title="Delete Role"
        onClose={() => setDeletingRole(null)}
        onConfirm={() => deletingRole && deleteMutation.mutate(deletingRole.id)}
        confirmLabel="Delete"
        confirmVariant="danger"
        confirmLoading={deleteMutation.isPending}
      >
        <p className="text-gray-600">
          Are you sure you want to delete the role <strong>{deletingRole?.name}</strong>? 
          This action cannot be undone.
        </p>
      </Modal>

      <style>{`
        .custom-scrollbar::-webkit-scrollbar {
          width: 6px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: transparent;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background-color: #cbd5e1;
          border-radius: 20px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background-color: #94a3b8;
        }
      `}</style>
    </div>
  );
};
