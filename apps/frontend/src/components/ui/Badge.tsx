import React from 'react';
import type { SlipStatus, InvoiceStatus } from '@/types';

interface BadgeProps {
  status: SlipStatus | InvoiceStatus | string;
  size?: 'sm' | 'md';
}

const STATUS_CONFIG: Record<string, { bg: string; text: string; label: string }> = {
  Draft: {
    bg: 'bg-gray-200',
    text: 'text-gray-700',
    label: 'Draft',
  },
  Billable: {
    bg: 'bg-primary-light/15',
    text: 'text-primary-light',
    label: 'Billable',
  },
  Confirmed: {
    bg: 'bg-success-light/15',
    text: 'text-success-light',
    label: 'Confirmed',
  },
  NonBillable: {
    bg: 'bg-danger-light/15',
    text: 'text-danger-light',
    label: 'Non-Billable',
  },
  NotReconciled: {
    bg: 'bg-warning/15',
    text: 'text-warning',
    label: 'Not Reconciled',
  },
  PartiallyReconciled: {
    bg: 'bg-warning-light/15',
    text: 'text-yellow-700',
    label: 'Partially Reconciled',
  },
  Reconciled: {
    bg: 'bg-success-light/15',
    text: 'text-success-light',
    label: 'Reconciled',
  },
  Paid: {
    bg: 'bg-success',
    text: 'text-white',
    label: 'Paid',
  },
};

export const Badge: React.FC<BadgeProps> = ({ status, size = 'sm' }) => {
  const config = STATUS_CONFIG[status] || {
    bg: 'bg-gray-200',
    text: 'text-gray-700',
    label: status,
  };

  const sizeClasses = size === 'sm' ? 'px-2 py-0.5 text-xs' : 'px-3 py-1 text-sm';

  return (
    <span
      className={`inline-flex items-center rounded-full font-medium whitespace-nowrap ${config.bg} ${config.text} ${sizeClasses}`}
    >
      {config.label}
    </span>
  );
};
