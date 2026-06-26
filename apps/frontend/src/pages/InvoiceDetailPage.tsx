import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { ArrowLeft, DollarSign, GripVertical, ArrowRight, ArrowLeft as ArrowLeftIcon } from 'lucide-react';
import { 
  DndContext, 
  DragOverlay,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragStartEvent,
  DragEndEvent,
} from '@dnd-kit/core';
import { 
  SortableContext, 
  arrayMove, 
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

import { invoicesApi } from '../api/invoices';
import { useAuth } from '../hooks/useAuth';
import { usePermission } from '../hooks/usePermission';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { toast } from '../components/ui/Toast';
import { PoliceSlip } from '../types';

// --- Helper Functions ---

const parseToMinutes = (hhMM: string): number => {
  if (!hhMM) return 0;
  const parts = hhMM.split(':');
  if (parts.length !== 2) return 0;
  const hours = parseInt(parts[0], 10) || 0;
  const minutes = parseInt(parts[1], 10) || 0;
  return (hours * 60) + minutes;
};

const formatMinutes = (totalMinutes: number): string => {
  const isNegative = totalMinutes < 0;
  const absMinutes = Math.abs(totalMinutes);
  const h = Math.floor(absMinutes / 60);
  const m = Math.floor(absMinutes % 60);
  const hStr = h.toString().padStart(2, '0');
  const mStr = m.toString().padStart(2, '0');
  return isNegative ? `-${hStr}:${mStr}` : `${hStr}:${mStr}`;
};

// --- Sortable Slip Card Component ---

interface SortableSlipCardProps {
  slip: PoliceSlip;
  pane: 'left' | 'right';
  onMove: (slipId: string, toPane: 'left' | 'right') => void;
  disabled?: boolean;
}

const SortableSlipCard: React.FC<SortableSlipCardProps> = ({ slip, pane, onMove, disabled }) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging
  } = useSortable({ 
    id: slip.id,
    data: { slip, pane },
    disabled 
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.4 : 1,
  };

  const hoursDisplay = typeof slip.hoursToBeBilled === 'number' 
    ? slip.hoursToBeBilled.toFixed(1)
    : Number(slip.hoursToBeBilled).toFixed(1);

  return (
    <div 
      ref={setNodeRef} 
      style={style} 
      className={`bg-white border ${isDragging ? 'border-primary' : 'border-gray-200'} rounded-lg p-3 mb-3 shadow-sm flex items-center justify-between group`}
    >
      <div className="flex items-center gap-3">
        {!disabled && (
          <div {...attributes} {...listeners} className="cursor-grab text-gray-400 hover:text-gray-600 focus:outline-none touch-none">
            <GripVertical size={16} />
          </div>
        )}
        <div>
          <div className="font-semibold text-gray-900">{slip.officerName}</div>
          <div className="text-xs text-gray-500">{format(new Date(slip.detailDate), 'MMM d, yyyy')}</div>
          <div className="font-mono text-xs text-gray-400 mt-1">{slip.id.split('-')[0]}</div>
        </div>
      </div>
      
      <div className="flex items-center gap-4">
        <div className="text-right">
          <div className="text-sm font-medium text-gray-900">{hoursDisplay} hrs</div>
        </div>
        {!disabled && (
          <button
            onClick={() => onMove(slip.id, pane === 'left' ? 'right' : 'left')}
            className={`p-1.5 rounded-md opacity-0 group-hover:opacity-100 transition-opacity focus:opacity-100 ${
              pane === 'left' 
                ? 'bg-blue-50 text-blue-600 hover:bg-blue-100' 
                : 'bg-gray-50 text-gray-600 hover:bg-gray-100'
            }`}
            title={pane === 'left' ? 'Add to Invoice' : 'Remove from Invoice'}
          >
            {pane === 'left' ? <ArrowRight size={16} /> : <ArrowLeftIcon size={16} />}
          </button>
        )}
      </div>
    </div>
  );
};

// --- Main Component ---

export const InvoiceDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { hasPermission } = usePermission();

  const [leftPaneSlips, setLeftPaneSlips] = useState<PoliceSlip[]>([]);
  const [rightPaneSlips, setRightPaneSlips] = useState<PoliceSlip[]>([]);
  const [activeDragSlip, setActiveDragSlip] = useState<PoliceSlip | null>(null);
  const [markPaidModalOpen, setMarkPaidModalOpen] = useState(false);

  // -- Queries --
  const { data: invoice, isLoading: isInvoiceLoading } = useQuery({
    queryKey: ['invoice', id],
    queryFn: () => invoicesApi.getInvoice(id!),
    enabled: !!id,
  });

  const { data: availableSlips, isLoading: isAvailableLoading } = useQuery({
    queryKey: ['invoice', id, 'available-slips'],
    queryFn: () => invoicesApi.getAvailableSlips(id!),
    enabled: !!id && !!invoice,
  });

  // -- Derived state & Roles --
  const isNGDetailAdmin = user?.role?.name === 'NG Detail Admin';
  const canReconcile = hasPermission('invoices:update') && !isNGDetailAdmin;
  const isReadOnlyMode = isNGDetailAdmin || invoice?.status === 'Paid';

  // Initialize panes when data loads
  useEffect(() => {
    if (invoice && availableSlips) {
      setRightPaneSlips(invoice.slips || []);
      setLeftPaneSlips(availableSlips || []);
    }
  }, [invoice, availableSlips]);

  // -- Metrics Calculation --
  const invoiceMinutes = invoice ? parseToMinutes(invoice.totalHours) : 0;
  
  const reconciledMinutes = rightPaneSlips.reduce((sum, slip) => {
    return sum + (Number(slip.hoursToBeBilled) * 60);
  }, 0);

  const differenceMinutes = invoiceMinutes - reconciledMinutes;
  const differenceDisplay = formatMinutes(differenceMinutes);
  const isDifferenceZero = differenceMinutes === 0;

  // -- Mutations --
  const reconcileMutation = useMutation({
    mutationFn: () => invoicesApi.reconcileInvoice(id!, rightPaneSlips.map(s => s.id)),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['invoice', id] });
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      
      if (data.status === 'Reconciled') {
        toast.success('Invoice reconciled successfully ✓');
      } else {
        toast.success('Invoice partially reconciled — difference remains');
      }
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || 'Failed to reconcile invoice');
    }
  });

  const markPaidMutation = useMutation({
    mutationFn: () => invoicesApi.markInvoicePaid(id!),
    onSuccess: () => {
      setMarkPaidModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['invoice', id] });
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      toast.success('Invoice marked as Paid');
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || 'Failed to mark as paid');
    }
  });

  // -- Drag and Drop Handlers --
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const handleDragStart = (event: DragStartEvent) => {
    const { active } = event;
    const slip = [...leftPaneSlips, ...rightPaneSlips].find(s => s.id === active.id);
    if (slip) setActiveDragSlip(slip);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveDragSlip(null);
    
    if (!over) return;

    const activeId = active.id as string;
    const overId = over.id as string;

    // Determine source and destination panes
    const activeData = active.data.current;
    const overData = over.data.current;
    
    // If dropping on a container directly
    const isOverLeftContainer = overId === 'left-pane';
    const isOverRightContainer = overId === 'right-pane';

    let sourcePane = activeData?.pane;
    let destPane = overData?.pane || (isOverLeftContainer ? 'left' : isOverRightContainer ? 'right' : sourcePane);

    if (sourcePane !== destPane) {
      moveSlip(activeId, destPane as 'left' | 'right');
    } else if (activeId !== overId) {
      // Reordering within the same pane
      const items = sourcePane === 'left' ? leftPaneSlips : rightPaneSlips;
      const setItems = sourcePane === 'left' ? setLeftPaneSlips : setRightPaneSlips;
      
      const oldIndex = items.findIndex((s) => s.id === activeId);
      const newIndex = items.findIndex((s) => s.id === overId);
      
      setItems(arrayMove(items, oldIndex, newIndex));
    }
  };

  const moveSlip = (slipId: string, toPane: 'left' | 'right') => {
    if (isReadOnlyMode) return;

    if (toPane === 'right') {
      const slip = leftPaneSlips.find(s => s.id === slipId);
      if (slip) {
        setLeftPaneSlips(prev => prev.filter(s => s.id !== slipId));
        setRightPaneSlips(prev => [slip, ...prev]);
      }
    } else {
      const slip = rightPaneSlips.find(s => s.id === slipId);
      if (slip) {
        setRightPaneSlips(prev => prev.filter(s => s.id !== slipId));
        setLeftPaneSlips(prev => [slip, ...prev]);
      }
    }
  };

  if (isInvoiceLoading) {
    return <div className="p-8 text-center text-gray-500">Loading invoice...</div>;
  }

  if (!invoice) {
    return <div className="p-8 text-center text-red-500">Invoice not found</div>;
  }

  return (
    <div className="max-w-6xl mx-auto py-6">
      {/* Navigation & Header */}
      <div className="mb-6 flex items-center justify-between">
        <div className="flex items-center">
          <button
            onClick={() => navigate('/invoices')}
            className="mr-4 p-2 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-full transition-colors"
          >
            <ArrowLeft size={20} />
          </button>
          <h1 className="text-2xl font-bold text-gray-900">Reconciliation</h1>
        </div>
      </div>

      {/* Paid Banner */}
      {invoice.status === 'Paid' && (
        <div className="mb-6 bg-success-light/10 border border-success-light text-success-light px-4 py-3 rounded-lg flex items-center shadow-sm">
          <DollarSign className="mr-2 h-5 w-5" />
          <span className="font-medium">
            Paid on {format(new Date(invoice.paidAt!), 'MMM d, yyyy')} 
            {invoice.paidBy?.name ? ` by ${invoice.paidBy.name}` : ''}
          </span>
        </div>
      )}

      {/* Section A: Invoice Header Card */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 mb-6">
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
          <div>
            <p className="text-xs text-gray-500 mb-1">NG Invoice #</p>
            <p className="font-medium text-gray-900">{invoice.ngInvoiceNumber}</p>
          </div>
          <div>
            <p className="text-xs text-gray-500 mb-1">Vendor Invoice #</p>
            <p className="font-medium text-gray-900">{invoice.vendorInvoiceNumber || '-'}</p>
          </div>
          <div>
            <p className="text-xs text-gray-500 mb-1">Contract Company</p>
            <p className="font-medium text-gray-900">{invoice.contractCompany?.name}</p>
          </div>
          <div>
            <p className="text-xs text-gray-500 mb-1">Invoice Date</p>
            <p className="font-medium text-gray-900">{format(new Date(invoice.invoiceDate), 'MMM d, yyyy')}</p>
          </div>
          <div>
            <p className="text-xs text-gray-500 mb-1">Invoice Amount</p>
            <p className="font-medium text-gray-900">${Number(invoice.invoiceAmount).toFixed(2)}</p>
          </div>
          <div>
            <p className="text-xs text-gray-500 mb-1">Status</p>
            <Badge status={invoice.status} />
          </div>
        </div>
      </div>

      {/* Section B: Reconciliation Metrics Bar */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <div className="bg-white rounded-xl shadow-sm border border-blue-100 p-4 border-l-4 border-l-primary">
          <p className="text-sm text-gray-500 mb-1 font-medium">Invoice Hours</p>
          <p className="text-3xl font-bold text-primary">{invoice.totalHours}</p>
        </div>
        
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4 border-l-4 border-l-gray-400">
          <p className="text-sm text-gray-500 mb-1 font-medium">Reconciled Hours</p>
          <p className="text-3xl font-bold text-gray-700">{formatMinutes(reconciledMinutes)}</p>
        </div>
        
        <div className={`bg-white rounded-xl shadow-sm border p-4 border-l-4 ${
          isDifferenceZero 
            ? 'border-green-100 border-l-success-light' 
            : 'border-red-100 border-l-danger-light'
        }`}>
          <p className="text-sm text-gray-500 mb-1 font-medium">Difference</p>
          <p className={`text-3xl font-bold ${
            isDifferenceZero ? 'text-success-light' : 'text-danger-light'
          }`}>
            {differenceDisplay}
          </p>
        </div>
      </div>

      {/* Section C: Two-Pane Interface */}
      <DndContext 
        sensors={sensors} 
        collisionDetection={closestCenter}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
      >
        <div className="flex flex-col md:flex-row gap-6 mb-8">
          
          {/* LEFT PANE */}
          <div className="flex-1 flex flex-col bg-gray-50 rounded-xl border border-gray-200 overflow-hidden h-[500px]">
            <div className="bg-white border-b border-gray-200 px-4 py-3 flex justify-between items-center z-10 shadow-sm">
              <h3 className="font-semibold text-gray-900">Available Police Slips</h3>
              <Badge status={leftPaneSlips.length.toString()} size="sm" />
            </div>
            
            <div 
              id="left-pane"
              className="flex-1 overflow-y-auto p-4 custom-scrollbar"
            >
              <SortableContext 
                id="left-pane"
                items={leftPaneSlips.map(s => s.id)} 
                strategy={verticalListSortingStrategy}
              >
                {leftPaneSlips.map(slip => (
                  <SortableSlipCard 
                    key={slip.id} 
                    slip={slip} 
                    pane="left" 
                    onMove={moveSlip}
                    disabled={isReadOnlyMode}
                  />
                ))}
              </SortableContext>
              
              {leftPaneSlips.length === 0 && !isAvailableLoading && (
                <div className="h-full flex items-center justify-center text-gray-400 text-sm">
                  No available slips found.
                </div>
              )}
              {isAvailableLoading && (
                <div className="text-center py-4 text-gray-500">Loading...</div>
              )}
            </div>
          </div>

          {/* RIGHT PANE */}
          <div className="flex-1 flex flex-col bg-blue-50/30 rounded-xl border border-blue-100 overflow-hidden h-[500px]">
            <div className="bg-white border-b border-blue-100 px-4 py-3 flex justify-between items-center z-10 shadow-sm">
              <h3 className="font-semibold text-primary">Reconciliation List</h3>
              <Badge status={rightPaneSlips.length.toString()} size="sm" />
            </div>
            
            <div 
              id="right-pane"
              className="flex-1 overflow-y-auto p-4 custom-scrollbar"
            >
              <SortableContext 
                id="right-pane"
                items={rightPaneSlips.map(s => s.id)} 
                strategy={verticalListSortingStrategy}
              >
                {rightPaneSlips.map(slip => (
                  <SortableSlipCard 
                    key={slip.id} 
                    slip={slip} 
                    pane="right" 
                    onMove={moveSlip}
                    disabled={isReadOnlyMode}
                  />
                ))}
              </SortableContext>
              
              {rightPaneSlips.length === 0 && (
                <div className="h-full flex items-center justify-center text-gray-400 text-sm text-center px-8">
                  No slips added yet. Move confirmed slips from the left panel.
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Drag Overlay */}
        <DragOverlay>
          {activeDragSlip ? (
            <SortableSlipCard 
              slip={activeDragSlip} 
              pane="left" 
              onMove={() => {}} 
              disabled={true} 
            />
          ) : null}
        </DragOverlay>
      </DndContext>

      {/* Section D: Action Buttons */}
      {!isReadOnlyMode && (
        <div className="flex justify-end gap-3 sticky bottom-0 bg-gray-50/90 backdrop-blur-sm p-4 border-t border-gray-200 rounded-t-xl -mx-6 sm:mx-0">
          <Button 
            variant="secondary" 
            onClick={() => {
              // Reset
              if (invoice && availableSlips) {
                setRightPaneSlips(invoice.slips || []);
                setLeftPaneSlips(availableSlips || []);
              }
            }}
            disabled={reconcileMutation.isPending}
          >
            Discard Changes
          </Button>
          <Button 
            variant="primary" 
            onClick={() => reconcileMutation.mutate()}
            loading={reconcileMutation.isPending}
            disabled={!canReconcile}
          >
            Save Reconciliation
          </Button>
        </div>
      )}

      {/* NG Detail Admin Paid Action */}
      {isNGDetailAdmin && invoice.status === 'Reconciled' && (
        <div className="flex justify-end gap-3 sticky bottom-0 bg-gray-50/90 backdrop-blur-sm p-4 border-t border-gray-200 rounded-t-xl -mx-6 sm:mx-0">
          <Button 
            variant="pay" 
            onClick={() => setMarkPaidModalOpen(true)}
          >
            Mark as Paid
          </Button>
        </div>
      )}

      <Modal
        open={markPaidModalOpen}
        title="Mark Invoice as Paid"
        onClose={() => setMarkPaidModalOpen(false)}
        onConfirm={() => markPaidMutation.mutate()}
        confirmLabel="Mark as Paid"
        confirmVariant="pay"
        confirmLoading={markPaidMutation.isPending}
      >
        <p className="text-gray-600">
          Are you sure you want to mark invoice <strong>{invoice.ngInvoiceNumber}</strong> as Paid? 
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
