import crypto from 'crypto';
import type {
  AuditLog,
  Booking,
  BookingAddonSnapshot,
  Branch,
  Contract,
  Customer,
  CustomerRequest,
  DamageRecord,
  Employee,
  Expense,
  Guarantee,
  GuaranteeSettlement,
  GuaranteeType,
  Hall,
  HallInspection,
  InventoryItem,
  InventoryMovement,
  LayoutType,
  NotificationItem,
  OperationalTask,
  PackageItem,
  Payment,
  PermissionCode,
  PlatformOverview,
  Refund,
  RoleCode,
  ServiceAddon,
  SubscriptionPlan,
  Supplier,
  Tenant,
  TenantSubscription,
  TenantWorkspaceSnapshot,
} from '../types/marasim.ts';

export const ROLE_PERMISSIONS: Record<RoleCode, PermissionCode[]> = {
  super_admin: [
    'booking.view',
    'booking.create',
    'booking.update',
    'booking.cancel',
    'payment.view',
    'payment.create',
    'payment.refund',
    'guarantee.receive',
    'guarantee.return',
    'damage.record',
    'damage.approve',
    'hall.manage',
    'employee.manage',
    'reports.view',
    'platform.admin',
  ],
  owner: [
    'booking.view',
    'booking.create',
    'booking.update',
    'booking.cancel',
    'payment.view',
    'payment.create',
    'payment.refund',
    'guarantee.receive',
    'guarantee.return',
    'damage.record',
    'damage.approve',
    'hall.manage',
    'employee.manage',
    'reports.view',
  ],
  branch_manager: [
    'booking.view',
    'booking.create',
    'booking.update',
    'booking.cancel',
    'payment.view',
    'payment.create',
    'payment.refund',
    'guarantee.receive',
    'guarantee.return',
    'damage.record',
    'damage.approve',
    'hall.manage',
    'reports.view',
  ],
  booking_agent: ['booking.view', 'booking.create', 'booking.update', 'payment.view'],
  accountant: ['booking.view', 'payment.view', 'payment.create', 'payment.refund', 'reports.view'],
  hall_supervisor: [
    'booking.view',
    'guarantee.receive',
    'guarantee.return',
    'damage.record',
    'hall.manage',
  ],
  receptionist: ['booking.view', 'booking.create', 'payment.view'],
  setup_staff: ['booking.view'],
  customer: ['booking.view'],
};

export function hasPermission(role: RoleCode, permission: PermissionCode): boolean {
  return (ROLE_PERMISSIONS[role] ?? []).includes(permission);
}

const todayIso = new Date().toISOString().slice(0, 10);
function addDaysIso(baseDate: string, days: number, time: string): string {
  const d = new Date(`${baseDate}T00:00:00`);
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}T${time}:00`;
}

function computeReservedWindow(
  startIso: string,
  endIso: string,
  hall: Hall,
): { reservedStartAt: string; reservedEndAt: string } {
  const startMs = new Date(startIso).getTime() - hall.setupMinutes * 60_000;
  const endMs = new Date(endIso).getTime() + (hall.cleanupMinutes + hall.bufferMinutes) * 60_000;
  return {
    reservedStartAt: new Date(startMs).toISOString(),
    reservedEndAt: new Date(endMs).toISOString(),
  };
}

class MarasimStore {
  tenants: Tenant[] = [];
  branches: Branch[] = [];
  halls: Hall[] = [];
  customers: Customer[] = [];
  packages: PackageItem[] = [];
  services: ServiceAddon[] = [];
  bookings: Booking[] = [];
  contracts: Contract[] = [];
  payments: Payment[] = [];
  refunds: Refund[] = [];
  guarantees: Guarantee[] = [];
  settlements: GuaranteeSettlement[] = [];
  inspections: HallInspection[] = [];
  damages: DamageRecord[] = [];
  employees: Employee[] = [];
  tasks: OperationalTask[] = [];
  suppliers: Supplier[] = [];
  inventoryItems: InventoryItem[] = [];
  inventoryMovements: InventoryMovement[] = [];
  expenses: Expense[] = [];
  customerRequests: CustomerRequest[] = [];
  notifications: NotificationItem[] = [];
  auditLogs: AuditLog[] = [];
  plans: SubscriptionPlan[] = [];
  subscriptions: TenantSubscription[] = [];

  constructor() {
    this.seed();
  }

  private seed() {
    const t1 = 'tenant-saeed';
    const t2 = 'tenant-aden';
    const t3 = 'tenant-mukalla';

    this.plans = [
      {
        id: 'plan-basic',
        name: 'الباقة الأساسية',
        audience: 'للقاعة الواحدة والمنشآت الناشئة',
        priceMonthly: 45000,
        durationDays: 30,
        maxBranches: 1,
        maxHalls: 2,
        maxUsers: 6,
        storageGb: 10,
        trialDays: 14,
        features: ['منع تضارب الحجوزات', 'التقويم التفاعلي', 'العقود والدفعات', 'نظام الضمانات'],
        isActive: true,
      },
      {
        id: 'plan-business',
        name: 'باقة الأعمال المتكاملة',
        audience: 'للمنشآت متعددة القاعات والفروع',
        priceMonthly: 95000,
        durationDays: 30,
        maxBranches: 5,
        maxHalls: 12,
        maxUsers: 25,
        storageGb: 50,
        trialDays: 14,
        features: [
          'فروع وقاعات متعددة',
          'إصدارات العقود المتقدمة',
          'الفحص والأضرار والمخزون',
          'بوابة العميل والعمل دون اتصال',
        ],
        isActive: true,
      },
      {
        id: 'plan-enterprise',
        name: 'باقة القصور والمجموعات',
        audience: 'لمجموعات الضيافة الكبرى',
        priceMonthly: 180000,
        durationDays: 30,
        maxBranches: 20,
        maxHalls: 60,
        maxUsers: 100,
        storageGb: 250,
        trialDays: 30,
        features: ['فروع غير محدودة عملياً', 'صلاحيات مخصصة متقدمة', 'تقارير تنفيذية شاملة', 'أولوية الدعم'],
        isActive: true,
      },
    ];

    this.tenants = [
      {
        id: t1,
        name: 'مؤسسة قصر السعيد للضيافة والمناسبات',
        tradeName: 'قاعات قصر السعيد',
        ownerName: 'أحمد صالح الحداد',
        phone: '777123456',
        email: 'admin@qasralsaeed.ye',
        city: 'صنعاء',
        region: 'أمانة العاصمة',
        address: 'شارع حدة - جولة المصباحي',
        currency: 'YER',
        timezone: 'Asia/Aden',
        holdExpiryHours: 24,
        cancellationPolicy: 'يخصم 25% من العربون عند الإلغاء قبل المناسبة بأقل من 14 يوماً.',
        guaranteePolicy: 'يسلم الضمان قبل دخول القاعة بساعتين ويعاد بعد الفحص الميداني واعتماد السلامة.',
        enabledGuaranteeTypes: ['cash', 'gold', 'weapon', 'other'],
        status: 'active',
        createdAt: '2025-11-01T09:00:00Z',
      },
      {
        id: t2,
        name: 'مؤسسة ليالي عدن للمناسبات والفعاليات',
        tradeName: 'ليالي عدن',
        ownerName: 'سالم عبدالله باوزير',
        phone: '733456789',
        email: 'info@layaliaden.ye',
        city: 'عدن',
        region: 'خور مكسر',
        address: 'شارع الكورنيش - خور مكسر',
        currency: 'YER',
        timezone: 'Asia/Aden',
        holdExpiryHours: 12,
        cancellationPolicy: 'إمكانية ترحيل الموعد مرة واحدة قبل المناسبة بـ 10 أيام.',
        guaranteePolicy: 'ضمان نقدي أو ذهبي مسترد بالكامل بعد فحص القاعة.',
        enabledGuaranteeTypes: ['cash', 'gold', 'other'],
        status: 'active',
        createdAt: '2026-01-15T10:00:00Z',
      },
      {
        id: t3,
        name: 'قاعة المهرة الملكية للأعراس',
        tradeName: 'المهرة الملكية',
        ownerName: 'خالد سعيد بن عفرار',
        phone: '711987654',
        email: 'contact@mahrahall.ye',
        city: 'المكلا',
        region: 'حضرموت',
        address: 'منطقة فوه - الطريق البحري',
        currency: 'SAR',
        timezone: 'Asia/Aden',
        holdExpiryHours: 24,
        cancellationPolicy: 'العربون غير مسترد في حال الإلغاء خلال أسبوع المناسبة.',
        guaranteePolicy: 'يلتزم المستأجر بتسليم الضمان المعتمد قبل استلام مفاتيح القاعة.',
        enabledGuaranteeTypes: ['cash', 'gold', 'weapon', 'other'],
        status: 'active',
        createdAt: '2026-02-01T08:00:00Z',
      },
    ];

    this.subscriptions = [
      {
        id: 'sub-1',
        tenantId: t1,
        planId: 'plan-business',
        startsAt: addDaysIso(todayIso, -20, '00:00'),
        endsAt: addDaysIso(todayIso, 340, '23:59'),
        amount: 95000,
        status: 'active',
        renewalCount: 4,
      },
      {
        id: 'sub-2',
        tenantId: t2,
        planId: 'plan-basic',
        startsAt: addDaysIso(todayIso, -25, '00:00'),
        endsAt: addDaysIso(todayIso, 5, '23:59'),
        amount: 45000,
        status: 'expiring',
        renewalCount: 2,
      },
      {
        id: 'sub-3',
        tenantId: t3,
        planId: 'plan-business',
        startsAt: addDaysIso(todayIso, -10, '00:00'),
        endsAt: addDaysIso(todayIso, 4, '23:59'),
        amount: 0,
        status: 'trial',
        renewalCount: 0,
      },
    ];

    // Branches
    this.branches = [
      {
        id: 'br-saeed-1',
        tenantId: t1,
        name: 'فرع حدة الرئيسي',
        code: 'BR-HD',
        city: 'صنعاء',
        address: 'شارع حدة - جوار حديقة السبعين',
        phone: '01445566',
        managerName: 'محمد يحيى المؤيد',
        status: 'active',
      },
      {
        id: 'br-saeed-2',
        tenantId: t1,
        name: 'فرع الستين الغربي',
        code: 'BR-60',
        city: 'صنعاء',
        address: 'شارع الستين - جولة عصر',
        phone: '01556677',
        managerName: 'عبدالكريم الذماري',
        status: 'active',
      },
      {
        id: 'br-aden-1',
        tenantId: t2,
        name: 'فرع خور مكسر',
        code: 'BR-AD',
        city: 'عدن',
        address: 'ساحة العروض - خور مكسر',
        phone: '02234567',
        managerName: 'سالم باوزير',
        status: 'active',
      },
      {
        id: 'br-mukalla-1',
        tenantId: t3,
        name: 'فرع فوه البحري',
        code: 'BR-MK',
        city: 'المكلا',
        address: 'فوه - الشارع العام',
        phone: '05345678',
        managerName: 'خالد بن عفرار',
        status: 'active',
      },
    ];

    // Halls with independent layout configurations
    this.halls = [
      {
        id: 'hall-royal',
        tenantId: t1,
        branchId: 'br-saeed-1',
        name: 'قاعة السعيد الملكية',
        code: 'H-RYL',
        maxCapacity: 650,
        areaSqm: 920,
        basePrice: 450000,
        description: 'القاعة الكبرى للأعراس والمناسبات الرسمية مع جناح خاص للعروس ومنصة استقبال.',
        imageUrl: '/src/assets/images/hall_royal_majlis_1797448509143.jpg',
        setupMinutes: 120,
        cleanupMinutes: 90,
        bufferMinutes: 30,
        status: 'operational',
        layout: {
          supportsChairs: true,
          supportsMajlis: true,
          defaultLayout: 'majlis',
          chairCount: 600,
          majlisUnits: 48,
          setupCost: 25000,
          setupMinutes: 120,
          notes: 'يتوفر فرش مجلس مخملي أو طاولات وكراسي فاخرة حسب طلب العميل.',
        },
      },
      {
        id: 'hall-nukhba',
        tenantId: t1,
        branchId: 'br-saeed-1',
        name: 'قاعة النخبة للاحتفالات',
        code: 'H-NKH',
        maxCapacity: 400,
        areaSqm: 620,
        basePrice: 320000,
        description: 'قاعة مجهزة بنظام طاولات وكراسي دائرية مع إضاءة معمارية حديثة.',
        imageUrl: '/src/assets/images/hall_banquet_chairs_1797448509946.jpg',
        setupMinutes: 90,
        cleanupMinutes: 60,
        bufferMinutes: 30,
        status: 'operational',
        layout: {
          supportsChairs: true,
          supportsMajlis: false,
          defaultLayout: 'chairs',
          chairCount: 400,
          majlisUnits: 0,
          setupCost: 15000,
          setupMinutes: 90,
          notes: 'قاعة مخصصة لنظام الكراسي والطاولات فقط.',
        },
      },
      {
        id: 'hall-conf',
        tenantId: t1,
        branchId: 'br-saeed-2',
        name: 'قاعة اللؤلؤة للمجالس والندوات',
        code: 'H-LUL',
        maxCapacity: 300,
        areaSqm: 480,
        basePrice: 240000,
        description: 'مناسبة للمجالس واللقاءات والولائم الرسمية والندوات الثقافية.',
        imageUrl: '/src/assets/images/hall_conference_vip_1797448510630.jpg',
        setupMinutes: 60,
        cleanupMinutes: 60,
        bufferMinutes: 30,
        status: 'operational',
        layout: {
          supportsChairs: false,
          supportsMajlis: true,
          defaultLayout: 'majlis',
          chairCount: 0,
          majlisUnits: 32,
          setupCost: 10000,
          setupMinutes: 60,
          notes: 'قاعة بنظام المجلس اليمني التقليدي الثابت.',
        },
      },
      {
        id: 'hall-aden-1',
        tenantId: t2,
        branchId: 'br-aden-1',
        name: 'قاعة عدن الكبرى',
        code: 'H-ADN',
        maxCapacity: 500,
        areaSqm: 750,
        basePrice: 380000,
        description: 'قاعة مطلة على البحر مجهزة للأعراس والفعاليات الكبرى.',
        imageUrl: '/src/assets/images/hall_banquet_chairs_1797448509946.jpg',
        setupMinutes: 90,
        cleanupMinutes: 60,
        bufferMinutes: 30,
        status: 'operational',
        layout: {
          supportsChairs: true,
          supportsMajlis: true,
          defaultLayout: 'chairs',
          chairCount: 500,
          majlisUnits: 30,
          setupCost: 20000,
          setupMinutes: 90,
          notes: 'مرونة كاملة بين الكراسي والمجلس.',
        },
      },
      {
        id: 'hall-mukalla-1',
        tenantId: t3,
        branchId: 'br-mukalla-1',
        name: 'قاعة المهرة الذهبية',
        code: 'H-MHR',
        maxCapacity: 450,
        areaSqm: 680,
        basePrice: 4500,
        description: 'قاعة احتفالات متكاملة بمدينة المكلا.',
        imageUrl: '/src/assets/images/hall_royal_majlis_1797448509143.jpg',
        setupMinutes: 90,
        cleanupMinutes: 60,
        bufferMinutes: 30,
        status: 'operational',
        layout: {
          supportsChairs: true,
          supportsMajlis: true,
          defaultLayout: 'majlis',
          chairCount: 450,
          majlisUnits: 36,
          setupCost: 300,
          setupMinutes: 90,
          notes: 'تدعم الكراسي والمجلس.',
        },
      },
    ];

    // Customers
    this.customers = [
      {
        id: 'cust-1',
        tenantId: t1,
        name: 'عبدالرحمن علي المتوكل',
        phone: '771234567',
        altPhone: '711234567',
        address: 'صنعاء - حي الأصبحي',
        notes: 'عميل دائم، يفضل التواصل عبر الهاتف مساءً',
        createdAt: '2026-09-10T11:00:00Z',
      },
      {
        id: 'cust-2',
        tenantId: t1,
        name: 'طارق محمد الشامي',
        phone: '774567890',
        address: 'صنعاء - شارع الخمسين',
        notes: 'طلب باقة الضيافة الملكية',
        createdAt: '2026-10-02T14:00:00Z',
      },
      {
        id: 'cust-3',
        tenantId: t1,
        name: 'شركة سبأ للتجارة والتنمية',
        phone: '01223344',
        altPhone: '777889900',
        address: 'صنعاء - شارع الزبيري',
        notes: 'فعالية مؤتمر سنوي للشركة',
        createdAt: '2026-11-05T09:30:00Z',
      },
      {
        id: 'cust-aden-1',
        tenantId: t2,
        name: 'وضاح ناصر العولقي',
        phone: '735112233',
        address: 'عدن - المنصورة',
        createdAt: '2026-11-12T10:00:00Z',
      },
    ];

    // Packages & Add-ons
    this.packages = [
      {
        id: 'pkg-royal',
        tenantId: t1,
        name: 'الباقة الملكية المتكاملة',
        description: 'تشمل الضيافة الفاخرة، نظام الصوت والإضاءة الاحترافي، الكوشة، وخدمة الضيافة.',
        price: 180000,
        availableHallIds: ['hall-royal', 'hall-nukhba'],
        supportedLayouts: ['chairs', 'majlis'],
        includedServices: ['ضيافة شاي وقهوة عربية', 'منظومة صوت وإضاءة LED', 'طاقم خدمة 12 مضيفاً', 'تزيين المدخل'],
        durationHours: 6,
        capacity: 600,
        isActive: true,
      },
      {
        id: 'pkg-silver',
        tenantId: t1,
        name: 'الباقة الفضية للمناسبات',
        description: 'تجهيز أساسي متوازن يشمل الضيافة والصوتيات والتنظيم.',
        price: 95000,
        availableHallIds: ['hall-royal', 'hall-nukhba', 'hall-conf'],
        supportedLayouts: ['chairs', 'majlis'],
        includedServices: ['ضيافة مياه وعصائر', 'نظام صوت أساسي', 'مشرف قاعة'],
        durationHours: 5,
        capacity: 400,
        isActive: true,
      },
      {
        id: 'pkg-aden-1',
        tenantId: t2,
        name: 'باقة العروس الذهبية',
        description: 'تجهيز كامل لحفلات الزفاف في عدن.',
        price: 150000,
        availableHallIds: ['hall-aden-1'],
        supportedLayouts: ['chairs', 'majlis'],
        includedServices: ['كوشة وتنسيق زهور', 'تصوير فوتوغرافي', 'ضيافة شاملة'],
        durationHours: 6,
        capacity: 500,
        isActive: true,
      },
    ];

    this.services = [
      {
        id: 'srv-photo',
        tenantId: t1,
        name: 'تغطية تصوير فوتوغرافي وفيديو 4K',
        category: 'التصوير',
        description: 'مصوران محترفان مع مونتاج كامل للمناسبة.',
        pricingMode: 'fixed',
        price: 75000,
        estimatedCost: 45000,
        requiresInventory: false,
        isAvailable: true,
      },
      {
        id: 'srv-kosha',
        tenantId: t1,
        name: 'تصميم وتنفيذ كوشة ورد طبيعي',
        category: 'الزينة والكوشة',
        description: 'كوشة مخصصة مع تنسيق زهور طبيعية وإضاءة دافئة.',
        pricingMode: 'fixed',
        price: 110000,
        estimatedCost: 65000,
        requiresInventory: true,
        isAvailable: true,
      },
      {
        id: 'srv-hospitality',
        tenantId: t1,
        name: 'صواني تمر وبخور وحلويات يمانية',
        category: 'الضيافة',
        description: 'تحسب بالوحدة لكل طاولة أو جلسة مجلس.',
        pricingMode: 'per_unit',
        price: 6500,
        estimatedCost: 3800,
        requiresInventory: true,
        isAvailable: true,
      },
      {
        id: 'srv-sound',
        tenantId: t1,
        name: 'وحدة إضاءة مسرحية ودخان سحابي',
        category: 'الصوتيات والإضاءة',
        description: 'مؤثرات دخول العروسين مع مهندس تحكم.',
        pricingMode: 'fixed',
        price: 40000,
        estimatedCost: 15000,
        requiresInventory: false,
        isAvailable: true,
      },
    ];

    // Bookings for Tenant 1
    const hRoyal = this.halls[0];
    const hNukhba = this.halls[1];
    const hConf = this.halls[2];
    const hAden = this.halls[3];

    const b1Start = addDaysIso(todayIso, 0, '15:00');
    const b1End = addDaysIso(todayIso, 0, '21:00');
    const b1Win = computeReservedWindow(b1Start, b1End, hRoyal);

    const b2Start = addDaysIso(todayIso, 2, '14:00');
    const b2End = addDaysIso(todayIso, 2, '20:00');
    const b2Win = computeReservedWindow(b2Start, b2End, hNukhba);

    const b3Start = addDaysIso(todayIso, -2, '15:00');
    const b3End = addDaysIso(todayIso, -2, '21:00');
    const b3Win = computeReservedWindow(b3Start, b3End, hConf);

    const b4Start = addDaysIso(todayIso, 5, '09:00');
    const b4End = addDaysIso(todayIso, 5, '14:00');
    const b4Win = computeReservedWindow(b4Start, b4End, hRoyal);

    const bAdenStart = addDaysIso(todayIso, 1, '16:00');
    const bAdenEnd = addDaysIso(todayIso, 1, '22:00');
    const bAdenWin = computeReservedWindow(bAdenStart, bAdenEnd, hAden);

    const b1Addons: BookingAddonSnapshot[] = [
      {
        serviceId: 'srv-photo',
        serviceNameSnapshot: 'تغطية تصوير فوتوغرافي وفيديو 4K',
        unitPriceSnapshot: 75000,
        quantity: 1,
        lineTotal: 75000,
      },
      {
        serviceId: 'srv-hospitality',
        serviceNameSnapshot: 'صواني تمر وبخور وحلويات يمانية',
        unitPriceSnapshot: 6500,
        quantity: 10,
        lineTotal: 65000,
      },
    ];

    this.bookings = [
      {
        id: 'bk-1001',
        tenantId: t1,
        branchId: 'br-saeed-1',
        hallId: 'hall-royal',
        customerId: 'cust-1',
        packageId: 'pkg-royal',
        packageNameSnapshot: 'الباقة الملكية المتكاملة',
        bookingNumber: 'MRS-2026-1001',
        eventName: 'زفاف آل المتوكل',
        eventType: 'زفاف رجال',
        startAt: b1Start,
        endAt: b1End,
        reservedStartAt: b1Win.reservedStartAt,
        reservedEndAt: b1Win.reservedEndAt,
        expectedGuests: 520,
        selectedLayout: 'majlis',
        basePrice: 450000,
        packagePrice: 180000,
        addonsTotal: 140000,
        discountAmount: 20000,
        additionalFees: 0,
        totalAmount: 750000,
        depositRequired: 250000,
        status: 'in_progress',
        addons: b1Addons,
        notes: 'تجهيز مدخل كبار الضيوف وموقف خاص.',
        createdBy: 'محمد يحيى المؤيد',
        createdAt: addDaysIso(todayIso, -15, '10:00'),
      },
      {
        id: 'bk-1002',
        tenantId: t1,
        branchId: 'br-saeed-1',
        hallId: 'hall-nukhba',
        customerId: 'cust-2',
        packageId: 'pkg-silver',
        packageNameSnapshot: 'الباقة الفضية للمناسبات',
        bookingNumber: 'MRS-2026-1002',
        eventName: 'حفل خطوبة طارق الشامي',
        eventType: 'عرس نساء',
        startAt: b2Start,
        endAt: b2End,
        reservedStartAt: b2Win.reservedStartAt,
        reservedEndAt: b2Win.reservedEndAt,
        expectedGuests: 340,
        selectedLayout: 'chairs',
        basePrice: 320000,
        packagePrice: 95000,
        addonsTotal: 110000,
        discountAmount: 0,
        additionalFees: 15000,
        totalAmount: 540000,
        depositRequired: 180000,
        status: 'tentative',
        holdExpiresAt: new Date(Date.now() + 18 * 3600 * 1000).toISOString(),
        addons: [
          {
            serviceId: 'srv-kosha',
            serviceNameSnapshot: 'تصميم وتنفيذ كوشة ورد طبيعي',
            unitPriceSnapshot: 110000,
            quantity: 1,
            lineTotal: 110000,
          },
        ],
        notes: 'بانتظار استكمال العربون خلال المهلة المحددة.',
        createdBy: 'سارة أحمد القباطي',
        createdAt: addDaysIso(todayIso, -1, '13:30'),
      },
      {
        id: 'bk-1003',
        tenantId: t1,
        branchId: 'br-saeed-2',
        hallId: 'hall-conf',
        customerId: 'cust-3',
        packageId: 'pkg-silver',
        packageNameSnapshot: 'الباقة الفضية للمناسبات',
        bookingNumber: 'MRS-2026-1003',
        eventName: 'المؤتمر السنوي لشركة سبأ',
        eventType: 'مؤتمر واجتماع',
        startAt: b3Start,
        endAt: b3End,
        reservedStartAt: b3Win.reservedStartAt,
        reservedEndAt: b3Win.reservedEndAt,
        expectedGuests: 240,
        selectedLayout: 'majlis',
        basePrice: 240000,
        packagePrice: 95000,
        addonsTotal: 0,
        discountAmount: 15000,
        additionalFees: 0,
        totalAmount: 320000,
        depositRequired: 100000,
        status: 'completed',
        addons: [],
        notes: 'تم فحص القاعة وتوثيق ضرر بسيط قيد الاعتماد.',
        createdBy: 'عبدالكريم الذماري',
        createdAt: addDaysIso(todayIso, -20, '09:00'),
      },
      {
        id: 'bk-1004',
        tenantId: t1,
        branchId: 'br-saeed-1',
        hallId: 'hall-royal',
        customerId: 'cust-3',
        bookingNumber: 'MRS-2026-1004',
        eventName: 'حفل تكريم الشركاء',
        eventType: 'حفل تخرج / تكريم',
        startAt: b4Start,
        endAt: b4End,
        reservedStartAt: b4Win.reservedStartAt,
        reservedEndAt: b4Win.reservedEndAt,
        expectedGuests: 400,
        selectedLayout: 'chairs',
        basePrice: 450000,
        packagePrice: 0,
        addonsTotal: 40000,
        discountAmount: 0,
        additionalFees: 0,
        totalAmount: 490000,
        depositRequired: 150000,
        status: 'confirmed',
        addons: [
          {
            serviceId: 'srv-sound',
            serviceNameSnapshot: 'وحدة إضاءة مسرحية ودخان سحابي',
            unitPriceSnapshot: 40000,
            quantity: 1,
            lineTotal: 40000,
          },
        ],
        createdBy: 'محمد يحيى المؤيد',
        createdAt: addDaysIso(todayIso, -3, '16:15'),
      },
      {
        id: 'bk-aden-1',
        tenantId: t2,
        branchId: 'br-aden-1',
        hallId: 'hall-aden-1',
        customerId: 'cust-aden-1',
        packageId: 'pkg-aden-1',
        packageNameSnapshot: 'باقة العروس الذهبية',
        bookingNumber: 'ADN-2026-2001',
        eventName: 'زفاف وضاح العولقي',
        eventType: 'زفاف',
        startAt: bAdenStart,
        endAt: bAdenEnd,
        reservedStartAt: bAdenWin.reservedStartAt,
        reservedEndAt: bAdenWin.reservedEndAt,
        expectedGuests: 420,
        selectedLayout: 'chairs',
        basePrice: 380000,
        packagePrice: 150000,
        addonsTotal: 0,
        discountAmount: 0,
        additionalFees: 0,
        totalAmount: 530000,
        depositRequired: 200000,
        status: 'confirmed',
        addons: [],
        createdBy: 'سالم باوزير',
        createdAt: addDaysIso(todayIso, -7, '11:00'),
      },
    ];

    // Contracts
    this.contracts = [
      {
        id: 'cnt-1001-v1',
        tenantId: t1,
        bookingId: 'bk-1001',
        contractNumber: 'CNT-2026-1001',
        version: 1,
        status: 'superseded',
        terms: 'يلتزم الطرف الثاني بالمحافظة على تجهيزات القاعة وعدم إدخال الألعاب النارية داخل الصالة.',
        cancellationPolicy: 'يخصم 25% من العربون عند الإلغاء قبل المناسبة بأقل من 14 يوماً.',
        guaranteePolicy: 'يسلم الضمان قبل دخول القاعة بساعتين ويعاد بعد الفحص الميداني واعتماد السلامة.',
        customerSigned: true,
        staffSigned: true,
        approvedAt: addDaysIso(todayIso, -14, '12:00'),
        createdAt: addDaysIso(todayIso, -14, '11:30'),
      },
      {
        id: 'cnt-1001-v2',
        tenantId: t1,
        bookingId: 'bk-1001',
        contractNumber: 'CNT-2026-1001',
        version: 2,
        status: 'approved',
        terms: 'تم تحديث عدد الضيوف إلى 520 ضيفاً وإضافة خدمة التصوير و10 صواني ضيافة. يلتزم الطرف الثاني بالمحافظة على تجهيزات القاعة.',
        cancellationPolicy: 'يخصم 25% من العربون عند الإلغاء قبل المناسبة بأقل من 14 يوماً.',
        guaranteePolicy: 'يسلم الضمان قبل دخول القاعة بساعتين ويعاد بعد الفحص الميداني واعتماد السلامة.',
        customerSigned: true,
        staffSigned: true,
        approvedAt: addDaysIso(todayIso, -10, '17:00'),
        createdAt: addDaysIso(todayIso, -10, '16:40'),
      },
      {
        id: 'cnt-1003-v1',
        tenantId: t1,
        bookingId: 'bk-1003',
        contractNumber: 'CNT-2026-1003',
        version: 1,
        status: 'approved',
        terms: 'عقد إيجار قاعة اللؤلؤة للمؤتمر السنوي لشركة سبأ بنظام المجلس.',
        cancellationPolicy: 'يخصم 25% من العربون عند الإلغاء قبل المناسبة بأقل من 14 يوماً.',
        guaranteePolicy: 'يسلم الضمان قبل دخول القاعة ويعاد بعد الفحص.',
        customerSigned: true,
        staffSigned: true,
        approvedAt: addDaysIso(todayIso, -18, '10:00'),
        createdAt: addDaysIso(todayIso, -18, '09:45'),
      },
    ];

    // Payments & Refunds (Strictly separate from Guarantees!)
    this.payments = [
      {
        id: 'pay-1',
        tenantId: t1,
        bookingId: 'bk-1001',
        customerId: 'cust-1',
        idempotencyKey: 'seed-pay-1',
        amount: 250000,
        paymentMethod: 'نقداً',
        referenceNumber: 'REC-8801',
        receivedBy: 'نبيل الصبري (المحاسب)',
        notes: 'عربون تأكيد الحجز',
        paidAt: addDaysIso(todayIso, -15, '10:15'),
      },
      {
        id: 'pay-2',
        tenantId: t1,
        bookingId: 'bk-1001',
        customerId: 'cust-1',
        idempotencyKey: 'seed-pay-2',
        amount: 350000,
        paymentMethod: 'تحويل بنكي',
        referenceNumber: 'KRM-994210',
        receivedBy: 'نبيل الصبري (المحاسب)',
        notes: 'الدفعة الثانية عبر بنك الكريمي',
        paidAt: addDaysIso(todayIso, -3, '12:30'),
      },
      {
        id: 'pay-3',
        tenantId: t1,
        bookingId: 'bk-1002',
        customerId: 'cust-2',
        idempotencyKey: 'seed-pay-3',
        amount: 100000,
        paymentMethod: 'محفظة إلكترونية',
        referenceNumber: 'JAW-44120',
        receivedBy: 'سارة أحمد القباطي',
        notes: 'دفعة أولية لحجز مبدئي',
        paidAt: addDaysIso(todayIso, -1, '13:45'),
      },
      {
        id: 'pay-4',
        tenantId: t1,
        bookingId: 'bk-1003',
        customerId: 'cust-3',
        idempotencyKey: 'seed-pay-4',
        amount: 320000,
        paymentMethod: 'تحويل بنكي',
        referenceNumber: 'CAC-77102',
        receivedBy: 'نبيل الصبري (المحاسب)',
        notes: 'سداد كامل قيمة المؤتمر',
        paidAt: addDaysIso(todayIso, -4, '11:20'),
      },
      {
        id: 'pay-5',
        tenantId: t1,
        bookingId: 'bk-1004',
        customerId: 'cust-3',
        idempotencyKey: 'seed-pay-5',
        amount: 200000,
        paymentMethod: 'نقداً',
        referenceNumber: 'REC-8855',
        receivedBy: 'نبيل الصبري (المحاسب)',
        notes: 'دفعة تأكيد حجز حفل التكريم',
        paidAt: addDaysIso(todayIso, -3, '16:30'),
      },
      {
        id: 'pay-aden-1',
        tenantId: t2,
        bookingId: 'bk-aden-1',
        customerId: 'cust-aden-1',
        idempotencyKey: 'seed-pay-aden-1',
        amount: 250000,
        paymentMethod: 'تحويل بنكي',
        referenceNumber: 'ADN-1009',
        receivedBy: 'سالم باوزير',
        notes: 'عربون الزفاف',
        paidAt: addDaysIso(todayIso, -7, '11:30'),
      },
    ];

    this.refunds = [];

    // Guarantees (Custody only - strictly excluded from revenue!)
    this.guarantees = [
      {
        id: 'grn-1',
        tenantId: t1,
        bookingId: 'bk-1001',
        customerId: 'cust-1',
        guaranteeNumber: 'GRN-2026-001',
        guaranteeType: 'gold',
        description: 'طقم ذهب عيار 21 (وزن تقديري 45 جرام) مودع في خزنة الأمانات رقم 4',
        estimatedValue: 850000,
        receivedAt: addDaysIso(todayIso, 0, '13:15'),
        receivedBy: 'رشاد الحميري (مشرف القاعة)',
        deliveredBy: 'عبدالرحمن علي المتوكل',
        status: 'held',
        customerAcknowledgment: true,
        staffAcknowledgment: true,
        notes: 'تم فحص ومطابقة الحرز بحضور الطرفين وتوقيع سند الاستلام.',
        createdAt: addDaysIso(todayIso, 0, '13:15'),
      },
      {
        id: 'grn-2',
        tenantId: t1,
        bookingId: 'bk-1003',
        customerId: 'cust-3',
        guaranteeNumber: 'GRN-2026-002',
        guaranteeType: 'cash',
        description: 'مبلغ ضمان نقدي مستقل عن الإيرادات في صندوق العهد',
        estimatedValue: 150000,
        receivedAt: addDaysIso(todayIso, -2, '08:00'),
        receivedBy: 'عبدالكريم الذماري',
        deliveredBy: 'مندوب شركة سبأ',
        status: 'inspecting',
        customerAcknowledgment: true,
        staffAcknowledgment: true,
        notes: 'بانتظار اعتماد قيمة ضرر الطاولة لإجراء التسوية وإعادة المتبقي.',
        createdAt: addDaysIso(todayIso, -2, '08:00'),
      },
      {
        id: 'grn-3',
        tenantId: t1,
        bookingId: 'bk-1004',
        customerId: 'cust-3',
        guaranteeNumber: 'GRN-2026-003',
        guaranteeType: 'weapon',
        description: 'عهدة أمانة شخصية (قطعة مرخصة مغلفة ومختومة) تحفظ للتوثيق في خزنة الأمانات وفق السياسة المحلية دون تداول',
        estimatedValue: 350000,
        status: 'pending',
        customerAcknowledgment: false,
        staffAcknowledgment: false,
        notes: 'منتظر الاستلام قبل دخول المناسبة.',
        createdAt: addDaysIso(todayIso, -1, '09:00'),
      },
    ];

    this.inspections = [
      {
        id: 'insp-1',
        tenantId: t1,
        bookingId: 'bk-1003',
        hallId: 'hall-conf',
        inspectorName: 'رشاد الحميري',
        phase: 'post_event',
        floorsWallsOk: true,
        seatingOk: true,
        tablesOk: false,
        lightingSoundOk: true,
        restroomsOk: true,
        facilitiesOk: true,
        notes: 'كسر في لوح زجاج طاولة الضيافة الرئيسية في القاعة.',
        inspectedAt: addDaysIso(todayIso, -2, '22:15'),
      },
    ];

    this.damages = [
      {
        id: 'dmg-1',
        tenantId: t1,
        bookingId: 'bk-1003',
        inspectionId: 'insp-1',
        damageType: 'كسر أثاث / طاولة ضيافة',
        location: 'وسط قاعة اللؤلؤة - قطاع ب',
        description: 'تلف لوح الزجاج المقسى لطاولة الضيافة الرئيسية نتيجة سقوط معدات.',
        estimatedCost: 25000,
        repairCost: 22000,
        recordedBy: 'رشاد الحميري',
        status: 'pending_approval',
        createdAt: addDaysIso(todayIso, -2, '22:25'),
      },
    ];

    this.settlements = [];

    // Employees
    this.employees = [
      {
        id: 'emp-1',
        tenantId: t1,
        branchId: 'br-saeed-1',
        name: 'أحمد صالح الحداد',
        phone: '777123456',
        email: 'owner@qasralsaeed.ye',
        jobTitle: 'مالك المنشأة والمدير العام',
        roleCode: 'owner',
        hiredAt: '2024-01-01',
        isActive: true,
      },
      {
        id: 'emp-2',
        tenantId: t1,
        branchId: 'br-saeed-1',
        name: 'محمد يحيى المؤيد',
        phone: '777223344',
        email: 'manager@qasralsaeed.ye',
        jobTitle: 'مدير فرع حدة',
        roleCode: 'branch_manager',
        hiredAt: '2024-03-15',
        isActive: true,
      },
      {
        id: 'emp-3',
        tenantId: t1,
        branchId: 'br-saeed-1',
        name: 'نبيل الصبري',
        phone: '770112233',
        email: 'acc@qasralsaeed.ye',
        jobTitle: 'محاسب مالي',
        roleCode: 'accountant',
        hiredAt: '2024-06-01',
        isActive: true,
      },
      {
        id: 'emp-4',
        tenantId: t1,
        branchId: 'br-saeed-1',
        name: 'رشاد الحميري',
        phone: '773445566',
        email: 'sup@qasralsaeed.ye',
        jobTitle: 'مشرف القاعات والضمانات',
        roleCode: 'hall_supervisor',
        hiredAt: '2024-08-10',
        isActive: true,
      },
      {
        id: 'emp-5',
        tenantId: t1,
        branchId: 'br-saeed-2',
        name: 'سارة أحمد القباطي',
        phone: '771998877',
        email: 'sales@qasralsaeed.ye',
        jobTitle: 'مسؤولة الحجوزات والعقود',
        roleCode: 'booking_agent',
        hiredAt: '2025-02-01',
        isActive: true,
      },
    ];

    // Tasks
    this.tasks = [
      {
        id: 'tsk-1',
        tenantId: t1,
        bookingId: 'bk-1001',
        title: 'اختبار منظومة الصوت والإضاءة قبل الزفاف',
        assigneeName: 'رشاد الحميري',
        dueAt: addDaysIso(todayIso, 0, '13:30'),
        priority: 'high',
        status: 'completed',
        notes: 'تم الاختبار بنجاح على جميع السماعات.',
      },
      {
        id: 'tsk-2',
        tenantId: t1,
        bookingId: 'bk-1001',
        title: 'فحص القاعة بعد انتهاء المناسبة وإعداد محضر التسليم',
        assigneeName: 'رشاد الحميري',
        dueAt: addDaysIso(todayIso, 0, '21:30'),
        priority: 'urgent',
        status: 'pending',
        notes: 'مرتبط بتسوية الضمان الذهبي رقم GRN-2026-001.',
      },
      {
        id: 'tsk-3',
        tenantId: t1,
        bookingId: 'bk-1002',
        title: 'متابعة تحصيل باقي العربون قبل انتهاء الحجز المبدئي',
        assigneeName: 'سارة أحمد القباطي',
        dueAt: addDaysIso(todayIso, 1, '12:00'),
        priority: 'high',
        status: 'in_progress',
      },
    ];

    // Suppliers & Inventory
    this.suppliers = [
      {
        id: 'sup-1',
        tenantId: t1,
        name: 'مؤسسة بلقيس للزهور والديكور',
        phone: '777554433',
        address: 'صنعاء - شارع تعز',
        supplyType: 'كوشات وزهور طبيعية',
        isActive: true,
      },
      {
        id: 'sup-2',
        tenantId: t1,
        name: 'مخابز وحلويات صنعاء الملكية',
        phone: '771665544',
        address: 'صنعاء - شارع حدة',
        supplyType: 'ضيافة وحلويات',
        isActive: true,
      },
    ];

    this.inventoryItems = [
      {
        id: 'inv-1',
        tenantId: t1,
        name: 'أطقم فناجين قهوة وشاي ذهبية',
        sku: 'INV-CUP-01',
        category: 'أدوات ضيافة',
        unit: 'طقم',
        quantity: 45,
        minThreshold: 15,
        unitCost: 8500,
        storageLocation: 'مخزن حدة الرئيسي - رف A2',
      },
      {
        id: 'inv-2',
        tenantId: t1,
        name: 'عبوات بخور عود فاخر للمناسبات',
        sku: 'INV-INC-02',
        category: 'مواد مستهلكة',
        unit: 'عبوة',
        quantity: 8,
        minThreshold: 12,
        unitCost: 4200,
        storageLocation: 'مخزن الضيافة - خزانة B1',
      },
      {
        id: 'inv-3',
        tenantId: t1,
        name: 'مفارش طاولات دائرية بيضاء',
        sku: 'INV-LIN-03',
        category: 'مفروشات',
        unit: 'قطعة',
        quantity: 64,
        minThreshold: 20,
        unitCost: 6000,
        storageLocation: 'مغسلة ومخزن القاعة',
      },
    ];

    this.inventoryMovements = [
      {
        id: 'mov-1',
        tenantId: t1,
        itemId: 'inv-2',
        bookingId: 'bk-1001',
        movementType: 'out',
        quantity: 4,
        reason: 'صرف ضيافة زفاف آل المتوكل',
        recordedBy: 'رشاد الحميري',
        createdAt: addDaysIso(todayIso, 0, '12:00'),
      },
    ];

    // Expenses
    this.expenses = [
      {
        id: 'exp-1',
        tenantId: t1,
        branchId: 'br-saeed-1',
        bookingId: 'bk-1001',
        supplierId: 'sup-2',
        expenseNumber: 'EXP-2026-401',
        category: 'ضيافة',
        description: 'توريد حلويات ومعجنات ضيافة زفاف آل المتوكل',
        amount: 65000,
        expenseDate: todayIso,
        paymentMethod: 'نقداً',
        recordedBy: 'نبيل الصبري',
      },
      {
        id: 'exp-2',
        tenantId: t1,
        branchId: 'br-saeed-1',
        expenseNumber: 'EXP-2026-402',
        category: 'كهرباء',
        description: 'وقود مولد الكهرباء الاحتياطي (ديزل)',
        amount: 48000,
        expenseDate: todayIso,
        paymentMethod: 'نقداً',
        recordedBy: 'محمد يحيى المؤيد',
      },
      {
        id: 'exp-3',
        tenantId: t1,
        branchId: 'br-saeed-2',
        expenseNumber: 'EXP-2026-403',
        category: 'صيانة',
        description: 'صيانة دورية لوحدات التكييف المركزية',
        amount: 35000,
        expenseDate: addDaysIso(todayIso, -2, '10:00').slice(0, 10),
        paymentMethod: 'تحويل بنكي',
        recordedBy: 'عبدالكريم الذماري',
      },
    ];

    // Customer Portal Requests
    this.customerRequests = [
      {
        id: 'creq-1',
        tenantId: t1,
        bookingId: 'bk-1004',
        customerId: 'cust-3',
        requestType: 'addon',
        message: 'يرجى إضافة خدمة التغطية التصويرية 4K لحفل تكريم الشركاء.',
        requestedServiceId: 'srv-photo',
        status: 'pending',
        createdAt: addDaysIso(todayIso, -1, '15:20'),
      },
    ];

    // Notifications
    this.notifications = [
      {
        id: 'notif-1',
        tenantId: t1,
        title: 'حجز مبدئي يقترب من الانتهاء',
        body: 'الحجز MRS-2026-1002 (حفل خطوبة طارق الشامي) ينتظر استكمال العربون قبل انتهاء المهلة.',
        category: 'booking',
        isRead: false,
        createdAt: addDaysIso(todayIso, 0, '09:00'),
      },
      {
        id: 'notif-2',
        tenantId: t1,
        title: 'انخفاض رصيد صنف بالمخزون',
        body: 'عبوات بخور عود فاخر وصلت إلى 8 عبوات (أقل من الحد الأدنى 12).',
        category: 'inventory',
        isRead: false,
        createdAt: addDaysIso(todayIso, 0, '10:30'),
      },
      {
        id: 'notif-3',
        tenantId: t1,
        title: 'ضرر مسجل بانتظار الاعتماد',
        body: 'تم تسجيل ضرر في قاعة اللؤلؤة للحجز MRS-2026-1003 بقيمة إصلاح 22,000 ر.ي.',
        category: 'damage',
        isRead: false,
        createdAt: addDaysIso(todayIso, -1, '18:00'),
      },
    ];

    // Audit Logs
    this.auditLogs = [
      {
        id: 'aud-1',
        tenantId: t1,
        actorName: 'محمد يحيى المؤيد',
        actorRole: 'branch_manager',
        action: 'booking.create',
        entityType: 'booking',
        entityId: 'bk-1001',
        details: 'إنشاء حجز زفاف آل المتوكل بنظام المجلس في قاعة السعيد الملكية',
        createdAt: addDaysIso(todayIso, -15, '10:00'),
      },
      {
        id: 'aud-2',
        tenantId: t1,
        actorName: 'نبيل الصبري',
        actorRole: 'accountant',
        action: 'payment.create',
        entityType: 'payment',
        entityId: 'pay-2',
        details: 'تحصيل دفعة 350,000 ر.ي عبر التحويل البنكي للحجز MRS-2026-1001',
        createdAt: addDaysIso(todayIso, -3, '12:30'),
      },
      {
        id: 'aud-3',
        tenantId: t1,
        actorName: 'رشاد الحميري',
        actorRole: 'hall_supervisor',
        action: 'guarantee.receive',
        entityType: 'guarantee',
        entityId: 'grn-1',
        details: 'استلام وتوثيق ضمان عهدة (ذهب) رقم GRN-2026-001 مستقل عن الإيرادات',
        createdAt: addDaysIso(todayIso, 0, '13:15'),
      },
    ];
  }

  // Expire tentative holds past holdExpiresAt automatically
  expireStaleHolds(tenantId?: string) {
    const now = Date.now();
    for (const b of this.bookings) {
      if (tenantId && b.tenantId !== tenantId) continue;
      if (b.status === 'tentative' && b.holdExpiresAt && new Date(b.holdExpiresAt).getTime() <= now) {
        b.status = 'expired';
        this.auditLogs.unshift({
          id: crypto.randomUUID(),
          tenantId: b.tenantId,
          actorName: 'النظام الآلي',
          actorRole: 'owner',
          action: 'booking.auto_expire',
          entityType: 'booking',
          entityId: b.id,
          details: `تحرير القاعة آلياً بعد انتهاء مهلة الحجز المبدئي ${b.bookingNumber}`,
          createdAt: new Date().toISOString(),
        });
      }
    }
  }

  getWorkspace(tenantId: string): TenantWorkspaceSnapshot | null {
    const tenant = this.tenants.find((t) => t.id === tenantId);
    if (!tenant) return null;
    this.expireStaleHolds(tenantId);

    return {
      tenant,
      branches: this.branches.filter((x) => x.tenantId === tenantId),
      halls: this.halls.filter((x) => x.tenantId === tenantId),
      customers: this.customers.filter((x) => x.tenantId === tenantId),
      packages: this.packages.filter((x) => x.tenantId === tenantId),
      services: this.services.filter((x) => x.tenantId === tenantId),
      bookings: this.bookings.filter((x) => x.tenantId === tenantId),
      contracts: this.contracts.filter((x) => x.tenantId === tenantId),
      payments: this.payments.filter((x) => x.tenantId === tenantId),
      refunds: this.refunds.filter((x) => x.tenantId === tenantId),
      guarantees: this.guarantees.filter((x) => x.tenantId === tenantId),
      settlements: this.settlements.filter((x) => x.tenantId === tenantId),
      inspections: this.inspections.filter((x) => x.tenantId === tenantId),
      damages: this.damages.filter((x) => x.tenantId === tenantId),
      employees: this.employees.filter((x) => x.tenantId === tenantId),
      tasks: this.tasks.filter((x) => x.tenantId === tenantId),
      suppliers: this.suppliers.filter((x) => x.tenantId === tenantId),
      inventoryItems: this.inventoryItems.filter((x) => x.tenantId === tenantId),
      inventoryMovements: this.inventoryMovements.filter((x) => x.tenantId === tenantId),
      expenses: this.expenses.filter((x) => x.tenantId === tenantId),
      customerRequests: this.customerRequests.filter((x) => x.tenantId === tenantId),
      notifications: this.notifications.filter((x) => x.tenantId === tenantId),
      auditLogs: this.auditLogs.filter((x) => x.tenantId === tenantId),
      subscription: this.subscriptions.find((s) => s.tenantId === tenantId),
    };
  }

  checkAvailability(params: {
    tenantId: string;
    hallId: string;
    startAt: string;
    endAt: string;
    excludeBookingId?: string;
  }) {
    this.expireStaleHolds(params.tenantId);
    const hall = this.halls.find((h) => h.id === params.hallId && h.tenantId === params.tenantId);
    if (!hall) {
      return { available: false, reason: 'القاعة غير موجودة ضمن هذه المؤسسة.' };
    }
    if (hall.status !== 'operational') {
      return { available: false, reason: 'القاعة قيد الصيانة أو مؤرشفة حالياً.' };
    }
    const startMs = new Date(params.startAt).getTime();
    const endMs = new Date(params.endAt).getTime();
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
      return { available: false, reason: 'وقت النهاية يجب أن يكون بعد وقت البداية.' };
    }

    const window = computeReservedWindow(params.startAt, params.endAt, hall);
    const reqStart = new Date(window.reservedStartAt).getTime();
    const reqEnd = new Date(window.reservedEndAt).getTime();

    const conflict = this.bookings.find((b) => {
      if (b.tenantId !== params.tenantId) return false;
      if (b.hallId !== params.hallId) return false;
      if (params.excludeBookingId && b.id === params.excludeBookingId) return false;
      if (!['tentative', 'confirmed', 'in_progress'].includes(b.status)) return false;
      const bStart = new Date(b.reservedStartAt).getTime();
      const bEnd = new Date(b.reservedEndAt).getTime();
      return reqStart < bEnd && reqEnd > bStart;
    });

    if (conflict) {
      return {
        available: false,
        reason: `تضارب في الموعد مع الحجز ${conflict.bookingNumber} (${conflict.eventName}) شاملة فترة التجهيز والتنظيف (${hall.setupMinutes + hall.cleanupMinutes + hall.bufferMinutes} دقيقة).`,
        conflictBooking: conflict,
        reservedWindow: window,
      };
    }

    return {
      available: true,
      reservedWindow: window,
      hall,
    };
  }

  getPlatformOverview(): PlatformOverview {
    const activeTenants = this.tenants.filter((t) => t.status === 'active').length;
    const expiredTenants = this.subscriptions.filter((s) =>
      ['expired', 'suspended', 'cancelled'].includes(s.status),
    ).length;
    const totalMonthlyRevenue = this.subscriptions
      .filter((s) => ['active', 'expiring'].includes(s.status))
      .reduce((acc, s) => acc + s.amount, 0);

    return {
      tenants: this.tenants,
      plans: this.plans,
      subscriptions: this.subscriptions,
      stats: {
        totalTenants: this.tenants.length,
        activeTenants,
        expiredTenants,
        totalMonthlyRevenue,
        totalBookingsAcrossPlatform: this.bookings.length,
      },
    };
  }

  logAudit(
    tenantId: string,
    actorName: string,
    actorRole: RoleCode,
    action: string,
    entityType: string,
    entityId: string,
    details: string,
  ) {
    this.auditLogs.unshift({
      id: crypto.randomUUID(),
      tenantId,
      actorName,
      actorRole,
      action,
      entityType,
      entityId,
      details,
      createdAt: new Date().toISOString(),
    });
  }
}

export const marasimStore = new MarasimStore();

export function computeBookingFinancials(booking: Booking, payments: Payment[], refunds: Refund[]) {
  const bPayments = payments.filter((p) => p.bookingId === booking.id);
  const bRefunds = refunds.filter((r) => r.bookingId === booking.id);
  const grossPaid = bPayments.reduce((s, p) => s + p.amount, 0);
  const totalRefunded = bRefunds.reduce((s, r) => s + r.amount, 0);
  const netPaid = Math.max(0, grossPaid - totalRefunded);
  const remaining = Math.max(0, booking.totalAmount - netPaid);
  return { grossPaid, totalRefunded, netPaid, remaining };
}
