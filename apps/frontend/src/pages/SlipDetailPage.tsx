import React, { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import toast from 'react-hot-toast';
import { slipsApi } from '../api/slips';
import { useAuth } from '../hooks/useAuth';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';

export const SlipDetailPage: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [confirmModal, setConfirmModal] = useState<{ open: boolean, type: 'Confirmed' | 'NonBillable' | 'Billable' | null }>({
    open: false, type: null
  });

  const { data: slip, isLoading } = useQuery({
    queryKey: ['slip', id],
    queryFn: () => slipsApi.getSlip(id!)
  });

  const { data: auditLogs } = useQuery({
    queryKey: ['slip', id, 'audit'],
    queryFn: () => slipsApi.getSlipAudit(id!),
    enabled: !!id
  });

  const transitionMutation = useMutation({
    mutationFn: (status: string) => slipsApi.transitionSlip(id!, status),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['slip', id] });
      queryClient.invalidateQueries({ queryKey: ['slip', id, 'audit'] });
      toast.success('Status updated successfully');
      setConfirmModal({ open: false, type: null });
    },
    onError: (err: any) => {
      toast.error(err.message || 'Failed to update status');
      setConfirmModal({ open: false, type: null });
    }
  });

  const handleConfirmAction = () => {
    if (confirmModal.type) {
      transitionMutation.mutate(confirmModal.type);
    }
  };

  if (isLoading || !slip) return <div className="p-6">Loading...</div>;

  const isNGArborist = user?.role?.name === 'NG Arborist';
  const isVendorGF = user?.role?.name === 'Vendor GF';

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Police Slip #{slip.id.split('-')[0]}</h1>
        <Button variant="ghost" onClick={() => navigate('/slips')}>Back to List</Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column - Details */}
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-100">
            <h2 className="text-lg font-semibold mb-4 border-b pb-2">Location & Metadata</h2>
            <div className="grid grid-cols-2 gap-y-4">
              <div><p className="text-sm text-gray-500">Region</p><p className="font-medium">{slip.region}</p></div>
              <div><p className="text-sm text-gray-500">Arborist District</p><p className="font-medium">{slip.arboristDistrict}</p></div>
              <div><p className="text-sm text-gray-500">Arborist</p><p className="font-medium">{slip.arborist?.name || '-'}</p></div>
              <div><p className="text-sm text-gray-500">Work Type</p><p className="font-medium">{slip.workType}</p></div>
              <div><p className="text-sm text-gray-500">Budget Code</p><p className="font-medium">{slip.budgetCode}</p></div>
              <div><p className="text-sm text-gray-500">Circuit ID</p><p className="font-medium">{slip.circuitId}</p></div>
            </div>
          </div>

          <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-100">
            <h2 className="text-lg font-semibold mb-4 border-b pb-2">Vendor Details</h2>
            <div className="grid grid-cols-2 gap-y-4">
              <div><p className="text-sm text-gray-500">Vendor Company</p><p className="font-medium">{slip.vendorCompany?.name}</p></div>
              <div><p className="text-sm text-gray-500">Crew Foreman</p><p className="font-medium">{slip.crewForeman}</p></div>
              <div><p className="text-sm text-gray-500">Foreman Phone</p><p className="font-medium">{slip.crewForemanPhone}</p></div>
            </div>
          </div>

          <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-100">
            <h2 className="text-lg font-semibold mb-4 border-b pb-2">Time Tracking</h2>
            <div className="grid grid-cols-2 gap-y-4">
              <div><p className="text-sm text-gray-500">Detail Date</p><p className="font-medium">{format(new Date(slip.detailDate), 'MMM d, yyyy')}</p></div>
              <div><p className="text-sm text-gray-500">Detail Type</p><p className="font-medium">{slip.detailType}</p></div>
              <div><p className="text-sm text-gray-500">Time From</p><p className="font-medium">{slip.timeFrom}</p></div>
              <div><p className="text-sm text-gray-500">Time To</p><p className="font-medium">{slip.timeTo}</p></div>
              <div><p className="text-sm text-gray-500">Hours Worked</p><p className="font-medium">{slip.hoursWorked}</p></div>
            </div>
          </div>

          <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-100">
            <h2 className="text-lg font-semibold mb-4 border-b pb-2">Officer Details & Signature</h2>
            <div className="grid grid-cols-2 gap-y-4 mb-4">
              <div><p className="text-sm text-gray-500">Officer Name</p><p className="font-medium">{slip.officerName}</p></div>
              <div><p className="text-sm text-gray-500">Rank</p><p className="font-medium">{slip.officerRank}</p></div>
              <div><p className="text-sm text-gray-500">Email</p><p className="font-medium">{slip.officerEmail}</p></div>
              <div><p className="text-sm text-gray-500">Phone</p><p className="font-medium">{slip.officerPhone}</p></div>
              <div><p className="text-sm text-gray-500">Cruiser #</p><p className="font-medium">{slip.cruiserNumber}</p></div>
              <div><p className="text-sm text-gray-500">Billing Dept</p><p className="font-medium">{slip.billingDepartment}</p></div>
              <div><p className="text-sm text-gray-500">Billed Hours</p><p className="font-medium">{slip.hoursToBeBilled}</p></div>
            </div>
            {slip.officerSignatureUrl && (
              <div>
                <p className="text-sm text-gray-500 mb-2">Officer Signature</p>
                <img src={slip.officerSignatureUrl} alt="Signature" className="h-24 bg-gray-50 border rounded object-contain p-2" />
              </div>
            )}
          </div>
        </div>

        {/* Right Column - Status & Actions & Audit */}
        <div className="space-y-6">
          <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-100">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold">Status</h2>
              <Badge status={slip.status} size="md" />
            </div>
            <div className="space-y-2 text-sm text-gray-600">
              <p>Created by: {slip.createdBy?.name}</p>
              <p>Last updated: {format(new Date(slip.updatedAt), 'MMM d, yyyy h:mm a')}</p>
            </div>
          </div>

          {/* Action Card */}
          {((isNGArborist && slip.status === 'Billable') || (isVendorGF && ['Draft', 'Billable'].includes(slip.status))) && (
            <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-100 space-y-3">
              <h2 className="text-lg font-semibold mb-2">Actions</h2>
              
              {isNGArborist && slip.status === 'Billable' && (
                <>
                  <Button className="w-full bg-green-600 hover:bg-green-700 text-white" onClick={() => setConfirmModal({ open: true, type: 'Confirmed' })}>
                    Mark as Confirmed
                  </Button>
                  <Button variant="danger" className="w-full" onClick={() => setConfirmModal({ open: true, type: 'NonBillable' })}>
                    Mark as Non-Billable
                  </Button>
                </>
              )}

              {isVendorGF && slip.status === 'Draft' && (
                <>
                  <Button variant="primary" className="w-full" onClick={() => navigate(`/slips/${id}/edit`)}>Edit Slip</Button>
                  <Button variant="secondary" className="w-full" onClick={() => setConfirmModal({ open: true, type: 'Billable' })}>Submit as Billable</Button>
                </>
              )}

              {isVendorGF && slip.status === 'Billable' && (
                <Button variant="primary" className="w-full" onClick={() => navigate(`/slips/${id}/edit`)}>Edit Slip</Button>
              )}
            </div>
          )}

          {/* Audit Trail */}
          <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-100">
            <h2 className="text-lg font-semibold mb-4">Audit Trail</h2>
            <div className="space-y-4">
              {auditLogs?.map((log) => (
                <div key={log.id} className="text-sm border-l-2 border-gray-200 pl-3">
                  <p className="font-medium text-gray-900">{log.actor?.name}</p>
                  <p className="text-gray-600">
                    {log.fromStatus ? `${log.fromStatus} → ` : 'Created as '}
                    <span className="font-medium">{log.toStatus}</span>
                  </p>
                  <p className="text-xs text-gray-400 mt-1">{format(new Date(log.createdAt), "MMM d, yyyy 'at' h:mm a")}</p>
                </div>
              ))}
              {(!auditLogs || auditLogs.length === 0) && (
                <p className="text-sm text-gray-500">No activity recorded.</p>
              )}
            </div>
          </div>
        </div>
      </div>

      <Modal 
        open={confirmModal.open} 
        title="Confirm Action" 
        onClose={() => setConfirmModal({ open: false, type: null })}
        onConfirm={handleConfirmAction}
        confirmLabel={`Mark as ${confirmModal.type}`}
        confirmVariant={confirmModal.type === 'NonBillable' ? 'danger' : 'primary'}
      >
        <p>Are you sure you want to mark this slip as {confirmModal.type}? This action cannot be undone here.</p>
      </Modal>
    </div>
  );
};
