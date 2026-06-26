import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { Eye, Plus, Filter, X } from 'lucide-react';
import { format } from 'date-fns';
import { invoicesApi } from '../api/invoices';
import { organisationsApi } from '../api/organisations';
import { useAuth } from '../hooks/useAuth';
import { usePermission } from '../hooks/usePermission';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { DataTable } from '../components/ui/DataTable';
import { TabBar } from '../components/ui/TabBar';
import { Modal } from '../components/ui/Modal';
import { toast } from '../components/ui/Toast';
import { InvoiceStatus, Invoice } from '../types';

export const InvoiceListPage: React.FC = () => {
  const { user } = useAuth();
  const { hasPermission } = usePermission();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const isNG = user?.role?.type === 'Utility';
  const isNGDetailAdmin = user?.role?.name === 'NG Detail Admin';

  const tabs = [
    { label: 'All', value: '' },
    { label: 'Not Reconciled', value: 'NotReconciled' },
    { label: 'Partially Reconciled', value: 'PartiallyReconciled' },
    { label: 'Reconciled', value: 'Reconciled' },
    { label: 'Paid', value: 'Paid' },
  ];

  const [activeTab, setActiveTab] = useState<string>('');
  const [page, setPage] = useState(1);
  const [showFilters, setShowFilters] = useState(false);
  
  const [filters, setFilters] = useState({
    contractCompanyId: '',
    status: '',
    dateFrom: '',
    dateTo: ''
  });

  const [invoiceToPay, setInvoiceToPay] = useState<Invoice | null>(null);

  const queryParams = {
    page,
    perPage: 20,
    status: activeTab ? activeTab as InvoiceStatus : filters.status as InvoiceStatus | '',
    contractCompanyId: filters.contractCompanyId,
    dateFrom: filters.dateFrom,
    dateTo: filters.dateTo
  };

  const { data, isLoading } = useQuery({
    queryKey: ['invoices', queryParams],
    queryFn: () => invoicesApi.getInvoices(queryParams),
    placeholderData: (prev) => prev,
  });

  const { data: orgs } = useQuery({
    queryKey: ['organisations', 'vendor'],
    queryFn: () => organisationsApi.getOrganisations(),
    enabled: isNG,
    select: (data) => data.filter(o => o.type === 'Vendor')
  });

  const markPaidMutation = useMutation({
    mutationFn: (id: string) => invoicesApi.markInvoicePaid(id),
    onSuccess: () => {
      toast.success('Invoice marked as Paid');
      setInvoiceToPay(null);
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
    },
    onError: () => {
      toast.error('Failed to mark invoice as paid');
    }
  });

  const handleClearFilters = () => {
    setFilters({ contractCompanyId: '', status: '', dateFrom: '', dateTo: '' });
    setPage(1);
  };

  const columns: import('../components/ui/DataTable').Column<any>[] = [
    { 
      header: 'Invoice ID', 
      accessor: 'id', 
      render: (val: unknown) => <span className="font-mono text-xs">{String(val).split('-')[0]}</span> 
    },
    { header: 'NG Invoice #', accessor: 'ngInvoiceNumber' },
    { header: 'Vendor Invoice #', accessor: 'vendorInvoiceNumber', render: (val: unknown) => <>{(val as string) || '-'}</> },
    { header: 'Vendor Company', accessor: 'contractCompany.name' },
    { 
      header: 'Invoice Date', 
      accessor: 'invoiceDate',
      render: (val: unknown) => format(new Date(String(val)), 'MMM d, yyyy')
    },
    { header: 'Total Hours', accessor: 'totalHours' },
    { 
      header: 'Amount', 
      accessor: 'invoiceAmount',
      render: (val: unknown) => `$${Number(val).toFixed(2)}`
    },
    { 
      header: 'Status', 
      accessor: 'status', 
      render: (val: unknown) => <Badge status={String(val)} /> 
    },
    { 
      header: 'Actions', 
      accessor: 'id', 
      render: (id: unknown, row: any) => (
        <div className="flex space-x-2">
          <button 
            onClick={() => navigate(`/invoices/${id}`)} 
            className="text-gray-500 hover:text-primary transition-colors p-1"
            title="View Details"
          >
            <Eye size={18} />
          </button>
          
          {isNGDetailAdmin && row.status === 'Reconciled' && (
            <Button 
              variant="pay" 
              size="sm"
              onClick={(e) => {
                e.stopPropagation();
                setInvoiceToPay(row);
              }}
              title="Mark as Paid"
            >
              Mark Paid
            </Button>
          )}
        </div>
      ) 
    },
  ];

  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-200">
      <div className="p-6 border-b border-gray-200">
        <div className="flex justify-between items-center mb-6">
          <h1 className="text-2xl font-bold text-gray-900">Invoices & Reconciliation</h1>
          <div className="flex space-x-3">
            <Button variant="secondary" onClick={() => setShowFilters(!showFilters)}>
              <Filter size={18} className="mr-2" /> Filters
            </Button>
            {hasPermission('invoices:create') && (
              <Button onClick={() => navigate('/invoices/new')}>
                <Plus size={18} className="mr-2" /> Add Invoice
              </Button>
            )}
          </div>
        </div>

        <TabBar 
          tabs={tabs} 
          activeTab={activeTab} 
          onChange={(tab) => { setActiveTab(tab); setPage(1); }} 
        />

        {showFilters && (
          <div className="mt-4 p-4 bg-gray-50 rounded-lg border border-gray-100 grid grid-cols-1 md:grid-cols-4 gap-4 items-end animate-in fade-in slide-in-from-top-2 duration-200">
            {isNG && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">Vendor Company</label>
                <select 
                  value={filters.contractCompanyId} 
                  onChange={(e) => setFilters({...filters, contractCompanyId: e.target.value})} 
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white focus:ring-2 focus:ring-primary focus:border-primary outline-none transition-all"
                >
                  <option value="">All Vendors</option>
                  {orgs?.map(org => (
                    <option key={org.id} value={org.id}>{org.name}</option>
                  ))}
                </select>
              </div>
            )}
            
            {!activeTab && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">Status</label>
                <select 
                  value={filters.status} 
                  onChange={(e) => setFilters({...filters, status: e.target.value})} 
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white focus:ring-2 focus:ring-primary focus:border-primary outline-none transition-all"
                >
                  <option value="">All Statuses</option>
                  <option value="NotReconciled">Not Reconciled</option>
                  <option value="PartiallyReconciled">Partially Reconciled</option>
                  <option value="Reconciled">Reconciled</option>
                  <option value="Paid">Paid</option>
                </select>
              </div>
            )}

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Date From</label>
              <input 
                type="date" 
                value={filters.dateFrom} 
                onChange={(e) => setFilters({...filters, dateFrom: e.target.value})} 
                className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white focus:ring-2 focus:ring-primary focus:border-primary outline-none transition-all"
              />
            </div>
            
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Date To</label>
              <input 
                type="date" 
                value={filters.dateTo} 
                onChange={(e) => setFilters({...filters, dateTo: e.target.value})} 
                className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white focus:ring-2 focus:ring-primary focus:border-primary outline-none transition-all"
              />
            </div>
            
            <div className="md:col-span-full flex justify-end pt-2">
              <Button variant="ghost" onClick={handleClearFilters}>
                <X size={16} className="mr-1" /> Clear Filters
              </Button>
            </div>
          </div>
        )}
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
          onRowClick={(row) => navigate(`/invoices/${row.id}`)}
        />
      </div>

      <Modal
        open={!!invoiceToPay}
        title="Mark Invoice as Paid"
        onClose={() => setInvoiceToPay(null)}
        onConfirm={() => {
          if (invoiceToPay) {
            markPaidMutation.mutate(invoiceToPay.id);
          }
        }}
        confirmLabel="Mark as Paid"
        confirmVariant="pay"
        confirmLoading={markPaidMutation.isPending}
      >
        <p className="text-gray-600">
          Are you sure you want to mark invoice <strong>{invoiceToPay?.ngInvoiceNumber}</strong> as Paid? 
          This action cannot be undone.
        </p>
      </Modal>
    </div>
  );
};
