import React from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { organisationsApi } from '../api/organisations';
import { invoicesApi } from '../api/invoices';
import { useAuth } from '../hooks/useAuth';
import { Button } from '../components/ui/Button';
import { FormField } from '../components/ui/FormField';
import { toast } from '../components/ui/Toast';

const invoiceSchema = z.object({
  contractCompanyId: z.string().min(1, 'Contract Company is required'),
  ngInvoiceNumber: z.string().min(1, 'NG Invoice Number is required'),
  vendorInvoiceNumber: z.string().optional(),
  totalHours: z.string().regex(/^\d{2}:\d{2}$/, 'Must be in HH:MM format').refine((val) => {
    const [, minutes] = val.split(':');
    return parseInt(minutes, 10) < 60;
  }, 'Minutes must be between 00 and 59'),
  invoiceAmount: z.number().positive('Invoice Amount must be positive'),
  invoiceDate: z.string().min(1, 'Invoice Date is required').refine((val) => {
    return new Date(val) <= new Date();
  }, 'Invoice Date cannot be in the future'),
});

type InvoiceFormData = z.infer<typeof invoiceSchema>;

export const InvoiceFormPage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  
  const isVendorBilling = user?.role?.name === 'Vendor Billing';
  const prefilledOrgId = isVendorBilling ? user?.organisation?.id : '';

  const { data: orgs, isLoading: orgsLoading } = useQuery({
    queryKey: ['organisations', 'vendor'],
    queryFn: () => organisationsApi.getOrganisations(),
    select: (data) => data.filter(o => o.type === 'Vendor'),
  });

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<InvoiceFormData>({
    resolver: zodResolver(invoiceSchema),
    defaultValues: {
      contractCompanyId: prefilledOrgId,
      ngInvoiceNumber: '',
      vendorInvoiceNumber: '',
      totalHours: '',
      invoiceDate: new Date().toISOString().split('T')[0],
    },
  });

  const createMutation = useMutation({
    mutationFn: invoicesApi.createInvoice,
    onSuccess: (data) => {
      toast.success('Invoice created successfully');
      navigate(`/invoices/${data.id}`);
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || 'Failed to create invoice');
    },
  });

  const onSubmit = (data: InvoiceFormData) => {
    createMutation.mutate({
      contractCompanyId: data.contractCompanyId,
      ngInvoiceNumber: data.ngInvoiceNumber,
      vendorInvoiceNumber: data.vendorInvoiceNumber || null,
      totalHours: data.totalHours,
      invoiceAmount: data.invoiceAmount,
      invoiceDate: data.invoiceDate,
    });
  };

  return (
    <div className="max-w-2xl mx-auto py-8">
      <div className="mb-6 flex items-center">
        <button
          onClick={() => navigate('/invoices')}
          className="mr-4 p-2 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-full transition-colors"
        >
          <ArrowLeft size={20} />
        </button>
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Create New Invoice</h1>
          <p className="text-gray-500 text-sm mt-1">Fill in the details to add a new invoice to the system.</p>
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 md:p-8">
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <FormField label="Contract Company" required error={errors.contractCompanyId?.message}>
              <select
                {...register('contractCompanyId')}
                disabled={isVendorBilling || orgsLoading}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white focus:ring-2 focus:ring-primary focus:border-primary disabled:bg-gray-100 disabled:text-gray-500 transition-all outline-none"
              >
                <option value="">Select Company</option>
                {orgs?.map(org => (
                  <option key={org.id} value={org.id}>{org.name}</option>
                ))}
              </select>
            </FormField>

            <FormField label="Invoice Date" required error={errors.invoiceDate?.message}>
              <input
                type="date"
                {...register('invoiceDate')}
                max={new Date().toISOString().split('T')[0]}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary transition-all outline-none"
              />
            </FormField>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <FormField label="NG Invoice Number" required error={errors.ngInvoiceNumber?.message}>
              <input
                type="text"
                {...register('ngInvoiceNumber')}
                placeholder="e.g. INV-2024-001"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary transition-all outline-none"
              />
            </FormField>

            <FormField label="Vendor Invoice Number" error={errors.vendorInvoiceNumber?.message}>
              <input
                type="text"
                {...register('vendorInvoiceNumber')}
                placeholder="Optional external ref"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary transition-all outline-none"
              />
            </FormField>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <FormField label="Total Hours" required error={errors.totalHours?.message}>
              <input
                type="text"
                {...register('totalHours')}
                placeholder="HH:MM"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg font-mono focus:ring-2 focus:ring-primary focus:border-primary transition-all outline-none"
              />
            </FormField>

            <FormField label="Invoice Amount" required error={errors.invoiceAmount?.message}>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <span className="text-gray-500 sm:text-sm">$</span>
                </div>
                <input
                  type="number"
                  step="0.01"
                  {...register('invoiceAmount', { valueAsNumber: true })}
                  placeholder="0.00"
                  className="w-full pl-7 pr-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary transition-all outline-none"
                />
              </div>
            </FormField>
          </div>

          <div className="pt-6 border-t border-gray-200 flex items-center justify-end gap-3">
            <Button
              type="button"
              variant="ghost"
              onClick={() => navigate('/invoices')}
              disabled={createMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              loading={createMutation.isPending}
            >
              Create Invoice
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};
