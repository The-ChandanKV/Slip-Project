import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { Eye, Edit2, Plus, Filter, X } from 'lucide-react';
import { slipsApi } from '../api/slips';
import { useAuth } from '../hooks/useAuth';
import { usePermission } from '../hooks/usePermission';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { DataTable } from '../components/ui/DataTable';
import { TabBar } from '../components/ui/TabBar';
import { SlipStatus } from '../types';

export const SlipListPage: React.FC = () => {
  const { user } = useAuth();
  const { hasPermission } = usePermission();
  const navigate = useNavigate();

  // Role-based tabs
  const isArborist = user?.role?.name === 'NG Arborist';
  const isVendor = user?.role?.type === 'Vendor';

  const defaultTabs = [
    { label: 'All', value: '' },
    { label: 'Draft', value: 'Draft' },
    { label: 'Billable', value: 'Billable' },
    { label: 'Confirmed', value: 'Confirmed' },
    { label: 'Non-Billable', value: 'NonBillable' },
  ];

  const arboristTabs = [
    { label: 'Billable', value: 'Billable' },
    { label: 'Confirmed', value: 'Confirmed' },
    { label: 'Non-Billable', value: 'NonBillable' },
  ];

  const tabs = isArborist ? arboristTabs : defaultTabs;
  
  const [activeTab, setActiveTab] = useState<string>(isArborist ? 'Billable' : '');
  const [page, setPage] = useState(1);
  const [showFilters, setShowFilters] = useState(false);
  
  const [filters, setFilters] = useState({
    region: '',
    arboristDistrict: '',
    dateFrom: '',
    dateTo: ''
  });

  const queryParams = {
    page,
    perPage: 20,
    status: activeTab as SlipStatus | '',
    ...filters,
    ...(isVendor ? { vendorCompanyId: user?.organisation?.id } : {})
  };

  const { data, isLoading } = useQuery({
    queryKey: ['slips', queryParams],
    queryFn: () => slipsApi.getSlips(queryParams),
    placeholderData: (prev) => prev,
  });

  const handleClearFilters = () => {
    setFilters({ region: '', arboristDistrict: '', dateFrom: '', dateTo: '' });
    setPage(1);
  };

  const columns: import('../components/ui/DataTable').Column<any>[] = [
    { header: 'Slip ID', accessor: 'id', render: (val: unknown) => <span className="font-mono text-sm">{String(val).split('-')[0]}</span> },
    { header: 'Officer', accessor: 'officerName' },
    { header: 'Date', accessor: 'detailDate' },
    { header: 'Work Type', accessor: 'workType' },
    { header: 'Hrs Worked', accessor: 'hoursWorked' },
    { header: 'Hrs Billed', accessor: 'hoursToBeBilled' },
    { header: 'Status', accessor: 'status', render: (val: unknown) => <Badge status={String(val)} /> },
    { header: 'Vendor', accessor: 'vendorCompany', render: (val: any) => val?.name || '-' },
    { header: 'Arborist', accessor: 'arborist', render: (val: any) => val?.name || '-' },
    { 
      header: 'Actions', 
      accessor: 'id', 
      render: (id: unknown, row: any) => (
        <div className="flex space-x-2">
          <button onClick={() => navigate(`/slips/${id}`)} className="text-gray-500 hover:text-primary">
            <Eye size={18} />
          </button>
          {hasPermission('slips:update') && ['Draft', 'Billable'].includes(row.status) && (
            <button onClick={() => navigate(`/slips/${id}/edit`)} className="text-gray-500 hover:text-primary">
              <Edit2 size={18} />
            </button>
          )}
        </div>
      ) 
    },
  ];

  return (
    <div className="bg-white rounded-lg shadow">
      <div className="p-6 border-b border-gray-200">
        <div className="flex justify-between items-center mb-6">
          <h1 className="text-2xl font-bold text-gray-900">Police Slips</h1>
          <div className="flex space-x-3">
            <Button variant="ghost" onClick={() => setShowFilters(!showFilters)}>
              <Filter size={18} className="mr-2" /> Filters
            </Button>
            {hasPermission('slips:create') && (
              <Button onClick={() => navigate('/slips/new')}>
                <Plus size={18} className="mr-2" /> New Slip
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
          <div className="mt-4 p-4 bg-gray-50 rounded-md grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Region</label>
              <input 
                type="text" 
                value={filters.region} 
                onChange={(e) => setFilters({...filters, region: e.target.value})} 
                className="w-full px-3 py-2 border rounded-md"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">District</label>
              <input 
                type="text" 
                value={filters.arboristDistrict} 
                onChange={(e) => setFilters({...filters, arboristDistrict: e.target.value})} 
                className="w-full px-3 py-2 border rounded-md"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Date From</label>
              <input 
                type="date" 
                value={filters.dateFrom} 
                onChange={(e) => setFilters({...filters, dateFrom: e.target.value})} 
                className="w-full px-3 py-2 border rounded-md"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Date To</label>
              <input 
                type="date" 
                value={filters.dateTo} 
                onChange={(e) => setFilters({...filters, dateTo: e.target.value})} 
                className="w-full px-3 py-2 border rounded-md"
              />
            </div>
            <div className="md:col-span-4 flex justify-end">
              <Button variant="ghost" onClick={handleClearFilters}>
                <X size={16} className="mr-1" /> Clear Filters
              </Button>
            </div>
          </div>
        )}
      </div>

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
  );
};
