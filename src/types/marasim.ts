export type RoleCode =
  | 'super_admin'
  | 'owner'
  | 'branch_manager'
  | 'booking_agent'
  | 'accountant'
  | 'hall_supervisor'
  | 'receptionist'
  | 'setup_staff'
  | 'customer';

export type PermissionCode =
  | 'booking.view'
  | 'booking.create'
  | 'booking.update'
  | 'booking.cancel'
  | 'payment.view'
  | 'payment.create'
  | 'payment.refund'
  | 'guarantee.receive'
  | 'guarantee.return'
  | 'damage.record'
  | 'damage.approve'
  | 'hall.manage'
  | 'employee.manage'
  | 'reports.view'
  | 'platform.admin';

export type LayoutType = 'chairs' | 'majlis';

export type BookingStatus =
  | 'tentative'
  | 'confirmed'
  | 'in_progress'
  | 'completed'
  | 'cancelled'
  | 'expired';

export type GuaranteeType = 'cash' | 'gold' | 'weapon' | 'other';

export type GuaranteeStatus =
  | 'pending'
  | 'held'
  | 'inspecting'
  | 'settled'
  | 'returned_full'
  | 'returned_partial'
  | 'disputed'
  | 'cancelled';

export type SubscriptionStatus =
  | 'trial'
  | 'active'
  | 'expiring'
  | 'expired'
  | 'suspended'
  | 'cancelled';

export interface Tenant {
  id: string;
  name: string;
  tradeName: string;
  ownerName: string;
  phone: string;
  email: string;
  city: string;
  region: string;
  address: string;
  currency: 'YER' | 'SAR' | 'USD';
  timezone: string;
  holdExpiryHours: number;
  cancellationPolicy: string;
  guaranteePolicy: string;
  enabledGuaranteeTypes: GuaranteeType[];
  status: 'active' | 'suspended';
  createdAt: string;
}

export interface Branch {
  id: string;
  tenantId: string;
  name: string;
  code: string;
  city: string;
  address: string;
  phone: string;
  managerName: string;
  status: 'active' | 'inactive' | 'archived';
}

export interface HallLayoutOption {
  supportsChairs: boolean;
  supportsMajlis: boolean;
  defaultLayout: LayoutType;
  chairCount: number;
  majlisUnits: number;
  setupCost: number;
  setupMinutes: number;
  notes: string;
}

export interface Hall {
  id: string;
  tenantId: string;
  branchId: string;
  name: string;
  code: string;
  maxCapacity: number;
  areaSqm: number;
  basePrice: number;
  description: string;
  imageUrl: string;
  setupMinutes: number;
  cleanupMinutes: number;
  bufferMinutes: number;
  status: 'operational' | 'maintenance' | 'archived';
  layout: HallLayoutOption;
}

export interface Customer {
  id: string;
  tenantId: string;
  name: string;
  phone: string;
  altPhone?: string;
  address?: string;
  notes?: string;
  createdAt: string;
}

export interface PackageItem {
  id: string;
  tenantId: string;
  name: string;
  description: string;
  price: number;
  availableHallIds: string[];
  supportedLayouts: LayoutType[];
  includedServices: string[];
  durationHours: number;
  capacity: number;
  isActive: boolean;
}

export interface ServiceAddon {
  id: string;
  tenantId: string;
  name: string;
  category: string;
  description: string;
  pricingMode: 'fixed' | 'per_unit' | 'per_guest';
  price: number;
  estimatedCost: number;
  requiresInventory: boolean;
  isAvailable: boolean;
}

export interface BookingAddonSnapshot {
  serviceId: string;
  serviceNameSnapshot: string;
  unitPriceSnapshot: number;
  quantity: number;
  lineTotal: number;
}

export interface Booking {
  id: string;
  tenantId: string;
  branchId: string;
  hallId: string;
  customerId: string;
  packageId?: string;
  packageNameSnapshot?: string;
  bookingNumber: string;
  eventName: string;
  eventType: string;
  startAt: string;
  endAt: string;
  reservedStartAt: string;
  reservedEndAt: string;
  expectedGuests: number;
  selectedLayout: LayoutType;
  basePrice: number;
  packagePrice: number;
  addonsTotal: number;
  discountAmount: number;
  additionalFees: number;
  totalAmount: number;
  depositRequired: number;
  status: BookingStatus;
  holdExpiresAt?: string;
  addons: BookingAddonSnapshot[];
  notes?: string;
  createdBy: string;
  createdAt: string;
}

export interface Contract {
  id: string;
  tenantId: string;
  bookingId: string;
  contractNumber: string;
  version: number;
  status: 'draft' | 'approved' | 'superseded';
  terms: string;
  cancellationPolicy: string;
  guaranteePolicy: string;
  customerSigned: boolean;
  staffSigned: boolean;
  approvedAt?: string;
  createdAt: string;
}

export interface Payment {
  id: string;
  tenantId: string;
  bookingId: string;
  customerId: string;
  idempotencyKey: string;
  amount: number;
  paymentMethod: 'نقداً' | 'تحويل بنكي' | 'محفظة إلكترونية';
  referenceNumber?: string;
  receivedBy: string;
  notes?: string;
  paidAt: string;
}

export interface Refund {
  id: string;
  tenantId: string;
  bookingId: string;
  paymentId: string;
  idempotencyKey: string;
  amount: number;
  reason: string;
  approvedBy: string;
  refundedAt: string;
}

export interface Guarantee {
  id: string;
  tenantId: string;
  bookingId: string;
  customerId: string;
  guaranteeNumber: string;
  guaranteeType: GuaranteeType;
  description: string;
  estimatedValue: number;
  receivedAt?: string;
  receivedBy?: string;
  deliveredBy?: string;
  status: GuaranteeStatus;
  customerAcknowledgment: boolean;
  staffAcknowledgment: boolean;
  notes?: string;
  createdAt: string;
}

export interface GuaranteeSettlement {
  id: string;
  tenantId: string;
  guaranteeId: string;
  settlementType: 'full_return' | 'partial_deduction' | 'dispute';
  damageId?: string;
  deductedAmount: number;
  returnedAmount: number;
  returnedDescription: string;
  approvedBy: string;
  processedBy: string;
  customerAcknowledgment: boolean;
  settledAt: string;
  notes?: string;
}

export interface HallInspection {
  id: string;
  tenantId: string;
  bookingId: string;
  hallId: string;
  inspectorName: string;
  phase: 'pre_event' | 'post_event';
  floorsWallsOk: boolean;
  seatingOk: boolean;
  tablesOk: boolean;
  lightingSoundOk: boolean;
  restroomsOk: boolean;
  facilitiesOk: boolean;
  notes: string;
  inspectedAt: string;
}

export interface DamageRecord {
  id: string;
  tenantId: string;
  bookingId: string;
  inspectionId?: string;
  damageType: string;
  location: string;
  description: string;
  estimatedCost: number;
  repairCost: number;
  recordedBy: string;
  approvedBy?: string;
  status: 'pending_approval' | 'approved' | 'repaired' | 'rejected';
  createdAt: string;
}

export interface Employee {
  id: string;
  tenantId: string;
  branchId?: string;
  name: string;
  phone: string;
  email: string;
  jobTitle: string;
  roleCode: RoleCode;
  hiredAt: string;
  isActive: boolean;
}

export interface OperationalTask {
  id: string;
  tenantId: string;
  bookingId?: string;
  title: string;
  assigneeName: string;
  dueAt: string;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  status: 'pending' | 'in_progress' | 'completed' | 'overdue';
  notes?: string;
}

export interface Supplier {
  id: string;
  tenantId: string;
  name: string;
  phone: string;
  address: string;
  supplyType: string;
  notes?: string;
  isActive: boolean;
}

export interface InventoryItem {
  id: string;
  tenantId: string;
  name: string;
  sku: string;
  category: string;
  unit: string;
  quantity: number;
  minThreshold: number;
  unitCost: number;
  storageLocation: string;
}

export interface InventoryMovement {
  id: string;
  tenantId: string;
  itemId: string;
  bookingId?: string;
  movementType: 'in' | 'out' | 'adjustment';
  quantity: number;
  reason: string;
  recordedBy: string;
  createdAt: string;
}

export interface Expense {
  id: string;
  tenantId: string;
  branchId?: string;
  bookingId?: string;
  supplierId?: string;
  expenseNumber: string;
  category:
    | 'صيانة'
    | 'كهرباء'
    | 'نظافة'
    | 'رواتب'
    | 'مشتريات'
    | 'ضيافة'
    | 'تجهيزات'
    | 'نقل'
    | 'إدارية'
    | 'أخرى';
  description: string;
  amount: number;
  expenseDate: string;
  paymentMethod: string;
  recordedBy: string;
}

export interface CustomerRequest {
  id: string;
  tenantId: string;
  bookingId: string;
  customerId: string;
  requestType: 'modification' | 'addon' | 'inquiry';
  message: string;
  requestedServiceId?: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewedBy?: string;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  tenantId: string;
  title: string;
  body: string;
  category: string;
  isRead: boolean;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  tenantId: string;
  actorName: string;
  actorRole: RoleCode;
  action: string;
  entityType: string;
  entityId: string;
  details: string;
  createdAt: string;
}

export interface SubscriptionPlan {
  id: string;
  name: string;
  audience: string;
  priceMonthly: number;
  durationDays: number;
  maxBranches: number;
  maxHalls: number;
  maxUsers: number;
  storageGb: number;
  trialDays: number;
  features: string[];
  isActive: boolean;
}

export interface TenantSubscription {
  id: string;
  tenantId: string;
  planId: string;
  startsAt: string;
  endsAt: string;
  amount: number;
  status: SubscriptionStatus;
  renewalCount: number;
}

export interface TenantWorkspaceSnapshot {
  tenant: Tenant;
  branches: Branch[];
  halls: Hall[];
  customers: Customer[];
  packages: PackageItem[];
  services: ServiceAddon[];
  bookings: Booking[];
  contracts: Contract[];
  payments: Payment[];
  refunds: Refund[];
  guarantees: Guarantee[];
  settlements: GuaranteeSettlement[];
  inspections: HallInspection[];
  damages: DamageRecord[];
  employees: Employee[];
  tasks: OperationalTask[];
  suppliers: Supplier[];
  inventoryItems: InventoryItem[];
  inventoryMovements: InventoryMovement[];
  expenses: Expense[];
  customerRequests: CustomerRequest[];
  notifications: NotificationItem[];
  auditLogs: AuditLog[];
  subscription?: TenantSubscription;
}

export interface PlatformOverview {
  tenants: Tenant[];
  plans: SubscriptionPlan[];
  subscriptions: TenantSubscription[];
  stats: {
    totalTenants: number;
    activeTenants: number;
    expiredTenants: number;
    totalMonthlyRevenue: number;
    totalBookingsAcrossPlatform: number;
  };
}
