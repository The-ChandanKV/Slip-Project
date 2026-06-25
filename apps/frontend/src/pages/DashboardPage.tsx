import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { formatDistanceToNow } from 'date-fns';
import { FileText, ArrowUp, CheckCircle, Receipt, Plus } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { usePermission } from '../hooks/usePermission';
import { slipsApi } from '../api/slips';
import { invoicesApi } from '../api/invoices';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';

export const DashboardPage: React.FC = () => {
  const { user } = useAuth();
  const { hasPermission } = usePermission();
  const navigate = useNavigate();

  // Determine query parameters based on role (Vendor sees only their org)
  const isVendor = user?.role?.type === 'Vendor';
  const queryParams = isVendor ? { vendorCompanyId: user?.organisation?.id } : {};
  const invoiceParams = isVendor ? { contractCompanyId: user?.organisation?.id } : {};

  // Fetch totals
  const { data: totalSlipsRes } = useQuery({
    queryKey: ['slips', 'total', queryParams],
    queryFn: () => slipsApi.getSlips({ ...queryParams, page: 1, perPage: 1 })
  });

  const { data: billableSlipsRes } = useQuery({
    queryKey: ['slips', 'billable', queryParams],
    queryFn: () => slipsApi.getSlips({ ...queryParams, status: 'Billable', page: 1, perPage: 1 })
  });

  const { data: confirmedSlipsRes } = useQuery({
    queryKey: ['slips', 'confirmed', queryParams],
    queryFn: () => slipsApi.getSlips({ ...queryParams, status: 'Confirmed', page: 1, perPage: 1 })
  });

  const { data: reconciledInvoicesRes } = useQuery({
    queryKey: ['invoices', 'reconciled', invoiceParams],
    queryFn: () => invoicesApi.getInvoices({ ...invoiceParams, status: 'Reconciled', page: 1, perPage: 1 })
  });

  // Fetch recent activity (latest 10 slips)
  const { data: recentSlipsRes, isLoading: isLoadingRecent } = useQuery({
    queryKey: ['slips', 'recent', queryParams],
    queryFn: () => slipsApi.getSlips({ ...queryParams, page: 1, perPage: 10 })
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-100 flex items-center">
          <div className="p-3 bg-blue-100 text-blue-600 rounded-full mr-4">
            <FileText size={24} />
          </div>
          <div>
            <p className="text-sm font-medium text-gray-500">Total Slips</p>
            <p className="text-2xl font-bold text-gray-900">{totalSlipsRes?.meta?.total || 0}</p>
          </div>
        </div>
        
        <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-100 flex items-center">
          <div className="p-3 bg-orange-100 text-orange-600 rounded-full mr-4">
            <ArrowUp size={24} />
          </div>
          <div>
            <p className="text-sm font-medium text-gray-500">Billable Slips</p>
            <p className="text-2xl font-bold text-gray-900">{billableSlipsRes?.meta?.total || 0}</p>
          </div>
        </div>

        <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-100 flex items-center">
          <div className="p-3 bg-green-100 text-green-600 rounded-full mr-4">
            <CheckCircle size={24} />
          </div>
          <div>
            <p className="text-sm font-medium text-gray-500">Confirmed Slips</p>
            <p className="text-2xl font-bold text-gray-900">{confirmedSlipsRes?.meta?.total || 0}</p>
          </div>
        </div>

        <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-100 flex items-center">
          <div className="p-3 bg-green-100 text-green-600 rounded-full mr-4">
            <Receipt size={24} />
          </div>
          <div>
            <p className="text-sm font-medium text-gray-500">Reconciled Invoices</p>
            <p className="text-2xl font-bold text-gray-900">{reconciledInvoicesRes?.meta?.total || 0}</p>
          </div>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-100">
        <h2 className="text-lg font-semibold mb-4">Quick Actions</h2>
        <div className="flex flex-wrap gap-4">
          {hasPermission('slips:create') && (
            <Button onClick={() => navigate('/slips/new')} className="flex items-center">
              <Plus size={18} className="mr-2" /> New Slip
            </Button>
          )}
          {hasPermission('invoices:create') && (
            <Button onClick={() => navigate('/invoices/new')} className="flex items-center">
              <Plus size={18} className="mr-2" /> Add Invoice
            </Button>
          )}
          {hasPermission('slips:transition:billable') && (
            <Button variant="secondary" onClick={() => navigate('/slips?status=Billable')}>
              Review Billable Slips
            </Button>
          )}
          {hasPermission('invoices:reconcile') && (
            <Button variant="secondary" onClick={() => navigate('/invoices?status=Reconciled')}>
              Review Reconciled Invoices
            </Button>
          )}
        </div>
      </div>

      {/* Recent Activity */}
      <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-100">
        <h2 className="text-lg font-semibold mb-4">Recent Activity</h2>
        {isLoadingRecent ? (
          <div className="space-y-4">
             <div className="h-10 skeleton w-full"></div>
             <div className="h-10 skeleton w-full"></div>
             <div className="h-10 skeleton w-full"></div>
          </div>
        ) : (
          <div className="space-y-4">
            {recentSlipsRes?.data?.length === 0 ? (
              <p className="text-gray-500">No recent activity found.</p>
            ) : (
              recentSlipsRes?.data?.map(slip => (
                <div key={slip.id} className="flex items-center justify-between border-b pb-4 last:border-0 last:pb-0">
                  <div>
                    <p className="font-medium">Slip #{slip.id.split('-')[0]}</p>
                    <p className="text-sm text-gray-500">Officer: {slip.officerName}</p>
                  </div>
                  <div className="flex items-center space-x-4">
                    <Badge status={slip.status} />
                    <span className="text-sm text-gray-400">
                      {formatDistanceToNow(new Date(slip.updatedAt || slip.createdAt), { addSuffix: true })}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
};
