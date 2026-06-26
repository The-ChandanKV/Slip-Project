import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { format } from 'date-fns';
import { Edit2, Ban, Plus, Search, Filter, X } from 'lucide-react';

import { usersApi } from '../api/users';
import { rolesApi } from '../api/roles';
import { organisationsApi } from '../api/organisations';
import { useAuth } from '../hooks/useAuth';
import { usePermission } from '../hooks/usePermission';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { DataTable } from '../components/ui/DataTable';
import { Modal } from '../components/ui/Modal';
import { FormField } from '../components/ui/FormField';
import { toast } from '../components/ui/Toast';
import { User } from '../types';

const userSchema = z.object({
  name: z.string().min(1, 'Name is required'),
  email: z.string().email('Invalid email address'),
  phone: z.string().min(1, 'Phone is required'),
  organisationId: z.string().uuid('Organisation is required'),
  roleId: z.string().uuid('Role is required'),
});

type UserFormData = z.infer<typeof userSchema>;

export const UserManagementPage: React.FC = () => {
  const { user: currentUser } = useAuth();
  const queryClient = useQueryClient();
  const { hasPermission } = usePermission();

  const isVendorSuperAdmin = currentUser?.role?.name === 'Vendor Super Admin';

  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState({
    search: '',
    role: '',
    organisationId: isVendorSuperAdmin ? currentUser?.organisation?.id || '' : ''
  });
  
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [deactivatingUser, setDeactivatingUser] = useState<User | null>(null);

  // -- Queries --
  const { data, isLoading } = useQuery({
    queryKey: ['users', { page, ...filters }],
    queryFn: () => usersApi.getUsers({
      page,
      perPage: 20,
      search: filters.search,
      role: filters.role,
      organisationId: filters.organisationId
    }),
    placeholderData: (prev) => prev,
  });

  const { data: roles } = useQuery({
    queryKey: ['roles'],
    queryFn: () => rolesApi.getRoles(),
  });

  const { data: orgs } = useQuery({
    queryKey: ['organisations'],
    queryFn: () => organisationsApi.getOrganisations(),
  });

  // -- Mutations --
  const createMutation = useMutation({
    mutationFn: usersApi.createUser,
    onSuccess: () => {
      toast.success('User created successfully');
      setIsModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['users'] });
      reset();
    },
    onError: (err: any) => toast.error(err?.response?.data?.error || 'Failed to create user')
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string, data: Partial<UserFormData> }) => usersApi.updateUser(id, data),
    onSuccess: () => {
      toast.success('User updated successfully');
      setIsModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['users'] });
      reset();
    },
    onError: (err: any) => toast.error(err?.response?.data?.error || 'Failed to update user')
  });

  const deactivateMutation = useMutation({
    mutationFn: usersApi.deactivateUser,
    onSuccess: () => {
      toast.success('User deactivated successfully');
      setDeactivatingUser(null);
      queryClient.invalidateQueries({ queryKey: ['users'] });
    },
    onError: (err: any) => toast.error(err?.response?.data?.error || 'Failed to deactivate user')
  });

  // -- Form --
  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors }
  } = useForm<UserFormData>({
    resolver: zodResolver(userSchema),
    defaultValues: {
      organisationId: isVendorSuperAdmin ? currentUser?.organisation?.id || '' : ''
    }
  });

  const selectedOrgId = watch('organisationId');
  const selectedOrg = orgs?.find(o => o.id === selectedOrgId);
  const filteredRoles = roles?.filter(r => selectedOrg ? r.type === selectedOrg.type : true) || [];

  const openAddModal = () => {
    setEditingUser(null);
    reset({
      name: '', email: '', phone: '', roleId: '',
      organisationId: isVendorSuperAdmin ? currentUser?.organisation?.id || '' : ''
    });
    setIsModalOpen(true);
  };

  const openEditModal = (user: User) => {
    setEditingUser(user);
    reset({
      name: user.name,
      email: user.email,
      phone: user.phone || '',
      organisationId: user.organisation?.id || '',
      roleId: user.role?.id || ''
    });
    setIsModalOpen(true);
  };

  const onSubmit = (data: UserFormData) => {
    if (editingUser) {
      updateMutation.mutate({ id: editingUser.id, data: {
        name: data.name, phone: data.phone, organisationId: data.organisationId, roleId: data.roleId
      }});
    } else {
      createMutation.mutate(data);
    }
  };

  const columns: import('../components/ui/DataTable').Column<any>[] = [
    { header: 'Name', accessor: 'name', render: (val: unknown, row: User) => (
      <div>
        <div className="font-medium text-gray-900">{val as string}</div>
      </div>
    )},
    { header: 'Email', accessor: 'email' },
    { header: 'Phone', accessor: 'phone', render: (val: unknown) => <>{(val as string) || '-'}</> },
    { header: 'Organisation', accessor: 'organisation.name' },
    { header: 'Role', accessor: 'role.name' },
    { header: 'Status', accessor: 'isActive', render: (val: unknown) => (
      <Badge status={val ? 'Active' : 'Inactive'} />
    )},
    { header: 'Created At', accessor: 'createdAt', render: (val: unknown) => (
      val ? format(new Date(String(val)), 'MMM d, yyyy') : '-'
    )},
    { header: 'Actions', accessor: 'id', render: (id: unknown, row: User) => (
      <div className="flex space-x-2">
        <button onClick={() => openEditModal(row)} className="text-gray-500 hover:text-primary p-1">
          <Edit2 size={18} />
        </button>
        {row.isActive && (
          <button onClick={() => setDeactivatingUser(row)} className="text-gray-500 hover:text-danger p-1">
            <Ban size={18} />
          </button>
        )}
      </div>
    )},
  ];

  if (!hasPermission('users:*')) {
    return <div className="p-8 text-center text-red-500 font-medium">Access Denied</div>;
  }

  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-200">
      <div className="p-6 border-b border-gray-200">
        <div className="flex justify-between items-center mb-6">
          <h1 className="text-2xl font-bold text-gray-900">User Management</h1>
          <Button onClick={openAddModal}>
            <Plus size={18} className="mr-2" /> Add User
          </Button>
        </div>

        <div className="flex flex-col md:flex-row gap-4 bg-gray-50 p-4 rounded-lg border border-gray-100">
          <div className="flex-1 relative">
            <Search className="absolute left-3 top-2.5 text-gray-400" size={18} />
            <input 
              type="text" 
              placeholder="Search by name or email..." 
              value={filters.search}
              onChange={(e) => { setFilters({...filters, search: e.target.value}); setPage(1); }}
              className="w-full pl-10 pr-3 py-2 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-primary"
            />
          </div>
          
          {!isVendorSuperAdmin && (
            <div className="w-full md:w-64">
              <select 
                value={filters.organisationId} 
                onChange={(e) => { setFilters({...filters, organisationId: e.target.value}); setPage(1); }}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-primary bg-white"
              >
                <option value="">All Organisations</option>
                {orgs?.map(org => <option key={org.id} value={org.id}>{org.name}</option>)}
              </select>
            </div>
          )}
          
          <div className="w-full md:w-64">
            <select 
              value={filters.role} 
              onChange={(e) => { setFilters({...filters, role: e.target.value}); setPage(1); }}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-primary bg-white"
            >
              <option value="">All Roles</option>
              {roles?.map(role => <option key={role.name} value={role.name}>{role.name}</option>)}
            </select>
          </div>
        </div>
      </div>

      <div className="p-0">
        <DataTable 
          columns={columns}
          data={data?.data || []}
          loading={isLoading}
          pagination={{
            page: data?.meta?.page || 1,
            perPage: data?.meta?.perPage || 20,
            total: data?.meta?.total || 0,
            onPageChange: (p) => setPage(p)
          }}
        />
      </div>

      <Modal
        open={isModalOpen}
        title={editingUser ? "Edit User" : "Add New User"}
        onClose={() => setIsModalOpen(false)}
        onConfirm={handleSubmit(onSubmit)}
        confirmLabel={editingUser ? "Save Changes" : "Create User"}
        confirmLoading={createMutation.isPending || updateMutation.isPending}
      >
        <form className="space-y-4 py-2">
          <FormField label="Name" required error={errors.name?.message}>
            <input
              type="text"
              {...register('name')}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary outline-none"
            />
          </FormField>
          
          <FormField label="Email" required error={errors.email?.message}>
            <input
              type="email"
              {...register('email')}
              disabled={!!editingUser}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary outline-none disabled:bg-gray-100 disabled:text-gray-500"
            />
          </FormField>
          
          <FormField label="Phone" required error={errors.phone?.message}>
            <input
              type="text"
              {...register('phone')}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary outline-none"
            />
          </FormField>
          
          <FormField label="Organisation" required error={errors.organisationId?.message}>
            <select
              {...register('organisationId')}
              disabled={isVendorSuperAdmin}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary outline-none disabled:bg-gray-100 bg-white"
            >
              <option value="">Select Organisation</option>
              {orgs?.map(org => <option key={org.id} value={org.id}>{org.name}</option>)}
            </select>
          </FormField>
          
          <FormField label="Role" required error={errors.roleId?.message}>
            <select
              {...register('roleId')}
              disabled={!selectedOrgId}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary outline-none disabled:bg-gray-100 bg-white"
            >
              <option value="">Select Role</option>
              {filteredRoles?.map(role => <option key={role.id} value={role.id}>{role.name}</option>)}
            </select>
          </FormField>

          {!editingUser && (
            <div className="mt-4 p-3 bg-blue-50 border border-blue-100 rounded-lg text-sm text-blue-800">
              A temporary password <strong>Welcome123!</strong> will be assigned. User should change it on first login.
            </div>
          )}
        </form>
      </Modal>

      <Modal
        open={!!deactivatingUser}
        title="Deactivate User"
        onClose={() => setDeactivatingUser(null)}
        onConfirm={() => deactivatingUser && deactivateMutation.mutate(deactivatingUser.id)}
        confirmLabel="Deactivate"
        confirmVariant="danger"
        confirmLoading={deactivateMutation.isPending}
      >
        <p className="text-gray-600">
          Are you sure you want to deactivate <strong>{deactivatingUser?.name}</strong>? 
          They will no longer be able to log in.
        </p>
      </Modal>
    </div>
  );
};
