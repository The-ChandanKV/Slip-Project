// ─── Enums ───────────────────────────────────────────────────────────────────

export type SlipStatus = 'Draft' | 'Billable' | 'NonBillable' | 'Confirmed';

export type InvoiceStatus =
  | 'NotReconciled'
  | 'PartiallyReconciled'
  | 'Reconciled'
  | 'Paid';

export type OrgType = 'Vendor' | 'Utility';
export type RoleType = 'Vendor' | 'Utility';

// ─── Core Models ─────────────────────────────────────────────────────────────

export interface Organisation {
  id: string;
  name: string;
  type: OrgType;
  createdAt?: string;
}

export interface Role {
  id: string;
  name: string;
  appScope?: string;
  type: RoleType;
  permissions: string[];
}

export interface User {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: Role;
  organisation: Organisation;
  permissions: string[];
  isActive?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

// ─── Police Slip ─────────────────────────────────────────────────────────────

export interface PoliceSlip {
  id: string;
  status: SlipStatus;
  region: string;
  arboristDistrict: string;
  arboristId: string | null;
  workType: string;
  budgetCode: string;
  circuitId: string;

  vendorCompanyId: string;
  crewForeman: string;
  crewForemanPhone: string;

  detailDate: string;
  detailType: string;
  timeFrom: string;
  timeTo: string;
  hoursWorked: number | string;

  officerName: string;
  officerEmail: string;
  officerPhone: string;
  officerRank: string;
  cruiserNumber: string;
  billingDepartment: string;
  hoursToBeBilled: number | string;

  officerSignatureUrl: string | null;

  invoiceId: string | null;
  createdById: string;
  createdAt: string;
  updatedAt: string;

  // Included relations
  vendorCompany?: { id: string; name: string; type?: string };
  arborist?: { id: string; name: string; email?: string } | null;
  createdBy?: { id: string; name: string; email?: string };
  invoice?: { id: string; ngInvoiceNumber: string; status: string } | null;
}

// ─── Invoice ─────────────────────────────────────────────────────────────────

export interface Invoice {
  id: string;
  status: InvoiceStatus;
  contractCompanyId: string;
  ngInvoiceNumber: string;
  vendorInvoiceNumber: string | null;
  totalHours: string;
  invoiceAmount: number | string;
  invoiceDate: string;
  createdById: string;
  createdAt: string;
  updatedAt: string;
  paidAt: string | null;
  paidById: string | null;

  // Included relations
  contractCompany?: { id: string; name: string; type?: string };
  createdBy?: { id: string; name: string; email?: string };
  paidBy?: { id: string; name: string; email?: string } | null;
  slips?: PoliceSlip[];

  // Computed
  reconciledHours?: string;
  difference?: string;
}

// ─── Audit Log ───────────────────────────────────────────────────────────────

export interface AuditLog {
  id: string;
  entityType: string;
  entityId: string;
  actorId: string;
  fromStatus: string | null;
  toStatus: string;
  createdAt: string;
  actor?: { id: string; name: string; email?: string };
}

// ─── API Response Types ──────────────────────────────────────────────────────

export interface PaginationMeta {
  page: number;
  perPage: number;
  total: number;
}

export interface ApiResponse<T> {
  success: boolean;
  data: T;
  meta?: PaginationMeta;
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: PaginationMeta;
}

// ─── Form / Query Params ─────────────────────────────────────────────────────

export interface SlipQueryParams {
  page?: number;
  perPage?: number;
  status?: SlipStatus | '';
  region?: string;
  arboristDistrict?: string;
  vendorCompanyId?: string;
  arboristId?: string;
  dateFrom?: string;
  dateTo?: string;
}

export interface InvoiceQueryParams {
  page?: number;
  perPage?: number;
  status?: InvoiceStatus | '';
  contractCompanyId?: string;
  dateFrom?: string;
  dateTo?: string;
}

export interface UserQueryParams {
  page?: number;
  perPage?: number;
  role?: string;
  search?: string;
  organisationId?: string;
}

export interface CreateSlipData {
  region: string;
  arboristDistrict: string;
  arboristId?: string | null;
  workType: string;
  budgetCode: string;
  circuitId: string;
  vendorCompanyId: string;
  crewForeman: string;
  crewForemanPhone: string;
  detailDate: string;
  detailType: string;
  timeFrom: string;
  timeTo: string;
  hoursWorked: number;
  officerName: string;
  officerEmail: string;
  officerPhone: string;
  officerRank: string;
  cruiserNumber: string;
  billingDepartment: string;
  hoursToBeBilled: number;
  officerSignatureUrl?: string | null;
}

export interface CreateInvoiceData {
  contractCompanyId: string;
  ngInvoiceNumber: string;
  vendorInvoiceNumber?: string | null;
  totalHours: string;
  invoiceAmount: number;
  invoiceDate: string;
}

export interface CreateUserData {
  name: string;
  email: string;
  phone: string;
  organisationId: string;
  roleId: string;
}

export interface CreateRoleData {
  name: string;
  type: RoleType;
  permissions: string[];
  appScope?: string;
}

export interface CreateOrgData {
  name: string;
  type: OrgType;
}

// ─── Auth ────────────────────────────────────────────────────────────────────

export interface LoginResponse {
  accessToken: string;
  user: {
    id: string;
    name: string;
    email: string;
    phone?: string;
    role: {
      id: string;
      name: string;
      type: RoleType;
      permissions: string[];
    };
    organisation: {
      id: string;
      name: string;
      type: OrgType;
    };
  };
}
