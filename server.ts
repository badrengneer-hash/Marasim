import crypto from 'crypto';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { createServer as createViteServer } from 'vite';
import {
  computeBookingFinancials,
  hasPermission,
  marasimStore,
} from './src/server/marasimStore.ts';
import type {
  Booking,
  BookingAddonSnapshot,
  Customer,
  GuaranteeType,
  Hall,
  LayoutType,
  PermissionCode,
  RoleCode,
} from './src/types/marasim.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Optional Supabase client when user configures SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY/ANON_KEY in Secrets
function initSupabaseClient(): SupabaseClient | null {
  const rawUrl = (process.env['SUPABASE_URL'] || '').trim().replace(/^["']|["']$/g, '');
  const supabaseKey = (
    process.env['SUPABASE_SERVICE_ROLE_KEY'] ||
    process.env['SUPABASE_ANON_KEY'] ||
    ''
  )
    .trim()
    .replace(/^["']|["']$/g, '');

  if (!rawUrl || !supabaseKey) return null;

  let normalizedUrl = rawUrl;
  if (/^[a-z0-9]{15,30}$/i.test(rawUrl)) {
    normalizedUrl = `https://${rawUrl}.supabase.co`;
  } else if (!/^https?:\/\//i.test(rawUrl) && rawUrl.includes('.supabase.co')) {
    normalizedUrl = `https://${rawUrl}`;
  }

  if (typeof URL.canParse === 'function' && !URL.canParse(normalizedUrl)) {
    return null;
  }

  try {
    const parsed = new URL(normalizedUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return createClient(parsed.toString(), supabaseKey);
  } catch {
    return null;
  }
}

const supabase: SupabaseClient | null = initSupabaseClient();

interface ContextRequest extends Request {
  tenantId: string;
  actorRole: RoleCode;
  actorName: string;
}

const VALID_ROLES: RoleCode[] = [
  'super_admin',
  'owner',
  'branch_manager',
  'booking_agent',
  'accountant',
  'hall_supervisor',
  'receptionist',
  'setup_staff',
  'customer',
];

function attachActorContext(req: Request, res: Response, next: NextFunction) {
  const ctxReq = req as ContextRequest;
  const tenantHeader = String(req.headers['x-tenant-id'] || 'tenant-saeed');
  const roleHeader = String(req.headers['x-actor-role'] || 'owner') as RoleCode;
  const actorNameHeader = decodeURIComponent(
    String(req.headers['x-actor-name'] || encodeURIComponent('أحمد صالح الحداد')),
  );

  ctxReq.tenantId = tenantHeader;
  ctxReq.actorRole = VALID_ROLES.includes(roleHeader) ? roleHeader : 'owner';
  ctxReq.actorName = actorNameHeader.slice(0, 100);
  next();
}

function requirePermission(permission: PermissionCode) {
  return (req: Request, res: Response, next: NextFunction) => {
    const ctxReq = req as ContextRequest;
    if (!hasPermission(ctxReq.actorRole, permission)) {
      res.status(403).json({
        error: `لا يملك الدور الحالي (${ctxReq.actorRole}) صلاحية تنفيذ هذه العملية (${permission}).`,
      });
      return;
    }
    next();
  };
}

function requireTenantMembership(req: Request, res: Response, next: NextFunction) {
  const ctxReq = req as ContextRequest;
  const tenant = marasimStore.tenants.find((t) => t.id === ctxReq.tenantId);
  if (!tenant) {
    res.status(404).json({ error: 'المؤسسة غير موجودة.' });
    return;
  }
  if (tenant.status === 'suspended' && ctxReq.actorRole !== 'super_admin') {
    res.status(403).json({ error: 'تم تعليق اشتراك هذه المؤسسة. يرجى التواصل مع إدارة منصة مراسيم.' });
    return;
  }
  next();
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  // Health & Backend Capability Info
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      supabaseConfigured: Boolean(supabase),
      timestamp: new Date().toISOString(),
    });
  });

  // Public Tenant Directory for login/tenant switching (safe summary only)
  app.get('/api/tenants/public', (_req, res) => {
    res.json({
      tenants: marasimStore.tenants.map((t) => ({
        id: t.id,
        name: t.name,
        tradeName: t.tradeName,
        city: t.city,
        currency: t.currency,
        status: t.status,
      })),
    });
  });

  // Create new Tenant Organization (Onboarding)
  app.post('/api/tenants', (req, res) => {
    const body = req.body ?? {};
    const name = String(body.name || '').trim();
    const tradeName = String(body.tradeName || name).trim();
    const ownerName = String(body.ownerName || '').trim();
    const phone = String(body.phone || '').trim();
    const email = String(body.email || '').trim();
    const city = String(body.city || 'صنعاء').trim();

    if (!name || !ownerName || !phone) {
      res.status(400).json({ error: 'يرجى إدخال اسم المؤسسة واسم المالك ورقم الهاتف.' });
      return;
    }

    const id = `tenant-${crypto.randomUUID().slice(0, 8)}`;
    const newTenant = {
      id,
      name,
      tradeName,
      ownerName,
      phone,
      email: email || `info@${id}.ye`,
      city,
      region: String(body.region || '').trim(),
      address: String(body.address || '').trim(),
      currency: (['YER', 'SAR', 'USD'].includes(body.currency) ? body.currency : 'YER') as
        | 'YER'
        | 'SAR'
        | 'USD',
      timezone: String(body.timezone || 'Asia/Aden'),
      holdExpiryHours: 24,
      cancellationPolicy: 'يخصم 25% من العربون عند الإلغاء قبل المناسبة بأقل من 14 يوماً.',
      guaranteePolicy: 'يسلم الضمان قبل دخول القاعة ويعاد بعد الفحص الميداني.',
      enabledGuaranteeTypes: ['cash', 'gold', 'weapon', 'other'] as GuaranteeType[],
      status: 'active' as const,
      createdAt: new Date().toISOString(),
    };
    marasimStore.tenants.push(newTenant);

    const branchId = `br-${id}`;
    marasimStore.branches.push({
      id: branchId,
      tenantId: id,
      name: `الفرع الرئيسي - ${city}`,
      code: 'BR-01',
      city,
      address: newTenant.address || city,
      phone,
      managerName: ownerName,
      status: 'active',
    });

    marasimStore.subscriptions.push({
      id: `sub-${id}`,
      tenantId: id,
      planId: 'plan-business',
      startsAt: new Date().toISOString(),
      endsAt: new Date(Date.now() + 14 * 86400 * 1000).toISOString(),
      amount: 0,
      status: 'trial',
      renewalCount: 0,
    });

    marasimStore.employees.push({
      id: `emp-${id}`,
      tenantId: id,
      branchId,
      name: ownerName,
      phone,
      email: newTenant.email,
      jobTitle: 'مالك المنشأة',
      roleCode: 'owner',
      hiredAt: new Date().toISOString().slice(0, 10),
      isActive: true,
    });

    marasimStore.logAudit(id, ownerName, 'owner', 'tenant.create', 'tenant', id, `تأسيس مؤسسة ${name}`);
    res.status(201).json({ tenant: newTenant });
  });

  // Protected Tenant-Scoped Routes
  app.use('/api', attachActorContext);

  // Full Workspace Snapshot (tenant isolated)
  app.get('/api/workspace', requireTenantMembership, (req, res) => {
    const ctxReq = req as ContextRequest;
    const snapshot = marasimStore.getWorkspace(ctxReq.tenantId);
    if (!snapshot) {
      res.status(404).json({ error: 'تعذر تحميل بيانات المؤسسة.' });
      return;
    }
    res.json(snapshot);
  });

  // Update Tenant Settings
  app.patch(
    '/api/tenant/settings',
    requireTenantMembership,
    requirePermission('hall.manage'),
    (req, res) => {
      const ctxReq = req as ContextRequest;
      const tenant = marasimStore.tenants.find((t) => t.id === ctxReq.tenantId);
      if (!tenant) {
        res.status(404).json({ error: 'المؤسسة غير موجودة.' });
        return;
      }
      const b = req.body ?? {};
      if (typeof b.name === 'string' && b.name.trim()) tenant.name = b.name.trim();
      if (typeof b.tradeName === 'string' && b.tradeName.trim()) tenant.tradeName = b.tradeName.trim();
      if (typeof b.city === 'string' && b.city.trim()) tenant.city = b.city.trim();
      if (typeof b.address === 'string') tenant.address = b.address.trim();
      if (['YER', 'SAR', 'USD'].includes(b.currency)) tenant.currency = b.currency;
      if (typeof b.holdExpiryHours === 'number' && b.holdExpiryHours >= 1) {
        tenant.holdExpiryHours = Math.min(168, Math.round(b.holdExpiryHours));
      }
      if (typeof b.cancellationPolicy === 'string') tenant.cancellationPolicy = b.cancellationPolicy;
      if (typeof b.guaranteePolicy === 'string') tenant.guaranteePolicy = b.guaranteePolicy;
      if (Array.isArray(b.enabledGuaranteeTypes)) {
        tenant.enabledGuaranteeTypes = b.enabledGuaranteeTypes.filter((g: string) =>
          ['cash', 'gold', 'weapon', 'other'].includes(g),
        );
      }

      marasimStore.logAudit(
        ctxReq.tenantId,
        ctxReq.actorName,
        ctxReq.actorRole,
        'tenant.settings.update',
        'tenant',
        tenant.id,
        'تحديث إعدادات المؤسسة والسياسات',
      );
      res.json({ tenant });
    },
  );

  // Branches
  app.post(
    '/api/branches',
    requireTenantMembership,
    requirePermission('hall.manage'),
    (req, res) => {
      const ctxReq = req as ContextRequest;
      const b = req.body ?? {};
      const name = String(b.name || '').trim();
      const city = String(b.city || '').trim();
      if (!name || !city) {
        res.status(400).json({ error: 'اسم الفرع والمدينة حقول مطلوبة.' });
        return;
      }
      const branch = {
        id: `br-${crypto.randomUUID().slice(0, 8)}`,
        tenantId: ctxReq.tenantId,
        name,
        code: String(b.code || `BR-${Math.floor(10 + Math.random() * 89)}`).trim(),
        city,
        address: String(b.address || '').trim(),
        phone: String(b.phone || '').trim(),
        managerName: String(b.managerName || '').trim(),
        status: 'active' as const,
      };
      marasimStore.branches.push(branch);
      marasimStore.logAudit(
        ctxReq.tenantId,
        ctxReq.actorName,
        ctxReq.actorRole,
        'branch.create',
        'branch',
        branch.id,
        `إضافة فرع ${branch.name}`,
      );
      res.status(201).json({ branch });
    },
  );

  app.patch(
    '/api/branches/:id/status',
    requireTenantMembership,
    requirePermission('hall.manage'),
    (req, res) => {
      const ctxReq = req as ContextRequest;
      const branch = marasimStore.branches.find(
        (br) => br.id === req.params.id && br.tenantId === ctxReq.tenantId,
      );
      if (!branch) {
        res.status(404).json({ error: 'الفرع غير موجود.' });
        return;
      }
      const status = String(req.body?.status || '');
      if (!['active', 'inactive', 'archived'].includes(status)) {
        res.status(400).json({ error: 'حالة فرع غير صالحة.' });
        return;
      }
      branch.status = status as 'active' | 'inactive' | 'archived';
      marasimStore.logAudit(
        ctxReq.tenantId,
        ctxReq.actorName,
        ctxReq.actorRole,
        'branch.status',
        'branch',
        branch.id,
        `تغيير حالة الفرع إلى ${status}`,
      );
      res.json({ branch });
    },
  );

  // Halls & Independent Layout Configurations
  app.post(
    '/api/halls',
    requireTenantMembership,
    requirePermission('hall.manage'),
    (req, res) => {
      const ctxReq = req as ContextRequest;
      const b = req.body ?? {};
      const branch = marasimStore.branches.find(
        (br) => br.id === b.branchId && br.tenantId === ctxReq.tenantId,
      );
      if (!branch) {
        res.status(400).json({ error: 'يرجى اختيار فرع صحيح تابع للمؤسسة.' });
        return;
      }
      const name = String(b.name || '').trim();
      if (!name) {
        res.status(400).json({ error: 'اسم القاعة مطلوب.' });
        return;
      }
      const supportsChairs = Boolean(b.layout?.supportsChairs ?? true);
      const supportsMajlis = Boolean(b.layout?.supportsMajlis ?? false);
      if (!supportsChairs && !supportsMajlis) {
        res.status(400).json({ error: 'يجب تفعيل نوع فرش واحد على الأقل (كراسي أو مجلس).' });
        return;
      }
      const defaultLayout: LayoutType =
        b.layout?.defaultLayout === 'majlis' && supportsMajlis
          ? 'majlis'
          : supportsChairs
            ? 'chairs'
            : 'majlis';

      const hall: Hall = {
        id: `hall-${crypto.randomUUID().slice(0, 8)}`,
        tenantId: ctxReq.tenantId,
        branchId: branch.id,
        name,
        code: String(b.code || `H-${Math.floor(100 + Math.random() * 899)}`),
        maxCapacity: Math.max(20, Number(b.maxCapacity || 300)),
        areaSqm: Math.max(50, Number(b.areaSqm || 450)),
        basePrice: Math.max(0, Number(b.basePrice || 250000)),
        description: String(b.description || '').trim(),
        imageUrl:
          defaultLayout === 'majlis'
            ? '/src/assets/images/hall_royal_majlis_1797448509143.jpg'
            : '/src/assets/images/hall_banquet_chairs_1797448509946.jpg',
        setupMinutes: Math.max(0, Number(b.setupMinutes ?? 90)),
        cleanupMinutes: Math.max(0, Number(b.cleanupMinutes ?? 60)),
        bufferMinutes: Math.max(0, Number(b.bufferMinutes ?? 30)),
        status: 'operational',
        layout: {
          supportsChairs,
          supportsMajlis,
          defaultLayout,
          chairCount: supportsChairs ? Number(b.layout?.chairCount || 300) : 0,
          majlisUnits: supportsMajlis ? Number(b.layout?.majlisUnits || 24) : 0,
          setupCost: Number(b.layout?.setupCost || 0),
          setupMinutes: Math.max(0, Number(b.setupMinutes ?? 90)),
          notes: String(b.layout?.notes || ''),
        },
      };
      marasimStore.halls.push(hall);
      marasimStore.logAudit(
        ctxReq.tenantId,
        ctxReq.actorName,
        ctxReq.actorRole,
        'hall.create',
        'hall',
        hall.id,
        `إضافة قاعة ${hall.name}`,
      );
      res.status(201).json({ hall });
    },
  );

  app.patch(
    '/api/halls/:id',
    requireTenantMembership,
    requirePermission('hall.manage'),
    (req, res) => {
      const ctxReq = req as ContextRequest;
      const hall = marasimStore.halls.find(
        (h) => h.id === req.params.id && h.tenantId === ctxReq.tenantId,
      );
      if (!hall) {
        res.status(404).json({ error: 'القاعة غير موجودة.' });
        return;
      }
      const b = req.body ?? {};
      if (typeof b.name === 'string' && b.name.trim()) hall.name = b.name.trim();
      if (typeof b.basePrice === 'number' && b.basePrice >= 0) hall.basePrice = b.basePrice;
      if (typeof b.maxCapacity === 'number' && b.maxCapacity >= 10) hall.maxCapacity = b.maxCapacity;
      if (typeof b.setupMinutes === 'number' && b.setupMinutes >= 0) hall.setupMinutes = b.setupMinutes;
      if (typeof b.cleanupMinutes === 'number' && b.cleanupMinutes >= 0) hall.cleanupMinutes = b.cleanupMinutes;
      if (typeof b.bufferMinutes === 'number' && b.bufferMinutes >= 0) hall.bufferMinutes = b.bufferMinutes;
      if (['operational', 'maintenance', 'archived'].includes(b.status)) {
        hall.status = b.status;
      }
      if (b.layout) {
        const supportsChairs = Boolean(b.layout.supportsChairs);
        const supportsMajlis = Boolean(b.layout.supportsMajlis);
        if (!supportsChairs && !supportsMajlis) {
          res.status(400).json({ error: 'يجب تفعيل نوع فرش واحد على الأقل.' });
          return;
        }
        hall.layout = {
          supportsChairs,
          supportsMajlis,
          defaultLayout:
            b.layout.defaultLayout === 'majlis' && supportsMajlis
              ? 'majlis'
              : supportsChairs
                ? 'chairs'
                : 'majlis',
          chairCount: supportsChairs ? Number(b.layout.chairCount || 0) : 0,
          majlisUnits: supportsMajlis ? Number(b.layout.majlisUnits || 0) : 0,
          setupCost: Number(b.layout.setupCost || 0),
          setupMinutes: hall.setupMinutes,
          notes: String(b.layout.notes || ''),
        };
      }
      marasimStore.logAudit(
        ctxReq.tenantId,
        ctxReq.actorName,
        ctxReq.actorRole,
        'hall.update',
        'hall',
        hall.id,
        `تحديث إعدادات القاعة والفرش لـ ${hall.name}`,
      );
      res.json({ hall });
    },
  );

  // Customers
  app.post(
    '/api/customers',
    requireTenantMembership,
    requirePermission('booking.create'),
    (req, res) => {
      const ctxReq = req as ContextRequest;
      const b = req.body ?? {};
      const name = String(b.name || '').trim();
      const phone = String(b.phone || '').trim();
      if (!name || !phone) {
        res.status(400).json({ error: 'اسم العميل ورقم الهاتف مطلوبان.' });
        return;
      }
      const customer: Customer = {
        id: `cust-${crypto.randomUUID().slice(0, 8)}`,
        tenantId: ctxReq.tenantId,
        name,
        phone,
        altPhone: String(b.altPhone || '').trim() || undefined,
        address: String(b.address || '').trim() || undefined,
        notes: String(b.notes || '').trim() || undefined,
        createdAt: new Date().toISOString(),
      };
      marasimStore.customers.unshift(customer);
      res.status(201).json({ customer });
    },
  );

  // Availability / Conflict Engine Check
  app.post('/api/availability/check', requireTenantMembership, (req, res) => {
    const ctxReq = req as ContextRequest;
    const { hallId, startAt, endAt, excludeBookingId } = req.body ?? {};
    const result = marasimStore.checkAvailability({
      tenantId: ctxReq.tenantId,
      hallId: String(hallId || ''),
      startAt: String(startAt || ''),
      endAt: String(endAt || ''),
      excludeBookingId: excludeBookingId ? String(excludeBookingId) : undefined,
    });
    res.json(result);
  });

  // Create Booking (Enforces conflict detection, layout rules, price snapshots)
  app.post(
    '/api/bookings',
    requireTenantMembership,
    requirePermission('booking.create'),
    (req, res) => {
      const ctxReq = req as ContextRequest;
      const b = req.body ?? {};
      const tenant = marasimStore.tenants.find((t) => t.id === ctxReq.tenantId)!;
      const hall = marasimStore.halls.find(
        (h) => h.id === b.hallId && h.tenantId === ctxReq.tenantId,
      );
      if (!hall) {
        res.status(400).json({ error: 'القاعة غير موجودة ضمن المؤسسة.' });
        return;
      }

      // Resolve or create customer inline
      let customerId = String(b.customerId || '');
      if (!customerId && b.newCustomer?.name && b.newCustomer?.phone) {
        const createdCustomer: Customer = {
          id: `cust-${crypto.randomUUID().slice(0, 8)}`,
          tenantId: ctxReq.tenantId,
          name: String(b.newCustomer.name).trim(),
          phone: String(b.newCustomer.phone).trim(),
          altPhone: String(b.newCustomer.altPhone || '').trim() || undefined,
          address: String(b.newCustomer.address || '').trim() || undefined,
          notes: String(b.newCustomer.notes || '').trim() || undefined,
          createdAt: new Date().toISOString(),
        };
        marasimStore.customers.unshift(createdCustomer);
        customerId = createdCustomer.id;
      }

      const customer = marasimStore.customers.find(
        (c) => c.id === customerId && c.tenantId === ctxReq.tenantId,
      );
      if (!customer) {
        res.status(400).json({ error: 'يرجى تحديد عميل صالح أو إدخال بيانات عميل جديد.' });
        return;
      }

      const availability = marasimStore.checkAvailability({
        tenantId: ctxReq.tenantId,
        hallId: hall.id,
        startAt: String(b.startAt || ''),
        endAt: String(b.endAt || ''),
      });
      if (!availability.available || !availability.reservedWindow) {
        res.status(409).json({
          error: availability.reason || 'القاعة محجوزة في الفترة الزمنية المطلوبة.',
          conflictBooking: availability.conflictBooking,
        });
        return;
      }

      // Validate layout availability
      let selectedLayout: LayoutType =
        b.selectedLayout === 'majlis' ? 'majlis' : 'chairs';
      if (selectedLayout === 'chairs' && !hall.layout.supportsChairs) {
        selectedLayout = 'majlis';
      } else if (selectedLayout === 'majlis' && !hall.layout.supportsMajlis) {
        selectedLayout = 'chairs';
      }

      const pkg = b.packageId
        ? marasimStore.packages.find((p) => p.id === b.packageId && p.tenantId === ctxReq.tenantId)
        : undefined;
      const packagePrice = pkg ? pkg.price : 0;

      const requestedAddons: Array<{ serviceId: string; quantity: number }> = Array.isArray(b.addons)
        ? b.addons
        : [];
      const addonSnapshots: BookingAddonSnapshot[] = [];
      for (const reqAddon of requestedAddons) {
        const srv = marasimStore.services.find(
          (s) => s.id === reqAddon.serviceId && s.tenantId === ctxReq.tenantId,
        );
        if (srv && reqAddon.quantity > 0) {
          const qty = Math.round(reqAddon.quantity);
          addonSnapshots.push({
            serviceId: srv.id,
            serviceNameSnapshot: srv.name,
            unitPriceSnapshot: srv.price,
            quantity: qty,
            lineTotal: srv.price * qty,
          });
        }
      }

      const addonsTotal = addonSnapshots.reduce((sum, a) => sum + a.lineTotal, 0);
      const basePrice = Number(b.basePrice ?? hall.basePrice);
      const discountAmount = Math.max(0, Number(b.discountAmount || 0));
      const additionalFees = Math.max(0, Number(b.additionalFees || 0));
      const totalAmount = Math.max(
        0,
        basePrice + packagePrice + addonsTotal + additionalFees - discountAmount,
      );
      const depositRequired = Math.max(0, Number(b.depositRequired ?? Math.round(totalAmount * 0.3)));

      const status = b.status === 'confirmed' ? 'confirmed' : 'tentative';
      const bookingNumber = `MRS-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 8999)}`;

      const booking: Booking = {
        id: `bk-${crypto.randomUUID().slice(0, 8)}`,
        tenantId: ctxReq.tenantId,
        branchId: hall.branchId,
        hallId: hall.id,
        customerId: customer.id,
        packageId: pkg?.id,
        packageNameSnapshot: pkg?.name,
        bookingNumber,
        eventName: String(b.eventName || `مناسبة ${customer.name}`).trim(),
        eventType: String(b.eventType || 'زفاف').trim(),
        startAt: String(b.startAt),
        endAt: String(b.endAt),
        reservedStartAt: availability.reservedWindow.reservedStartAt,
        reservedEndAt: availability.reservedWindow.reservedEndAt,
        expectedGuests: Math.min(hall.maxCapacity, Math.max(10, Number(b.expectedGuests || 200))),
        selectedLayout,
        basePrice,
        packagePrice,
        addonsTotal,
        discountAmount,
        additionalFees,
        totalAmount,
        depositRequired,
        status,
        holdExpiresAt:
          status === 'tentative'
            ? new Date(Date.now() + tenant.holdExpiryHours * 3600 * 1000).toISOString()
            : undefined,
        addons: addonSnapshots,
        notes: String(b.notes || '').trim() || undefined,
        createdBy: ctxReq.actorName,
        createdAt: new Date().toISOString(),
      };

      marasimStore.bookings.unshift(booking);
      marasimStore.notifications.unshift({
        id: crypto.randomUUID(),
        tenantId: ctxReq.tenantId,
        title: status === 'confirmed' ? 'تم تأكيد حجز جديد' : 'تم إنشاء حجز مبدئي',
        body: `حجز ${booking.bookingNumber} (${booking.eventName}) في ${hall.name}`,
        category: 'booking',
        isRead: false,
        createdAt: new Date().toISOString(),
      });
      marasimStore.logAudit(
        ctxReq.tenantId,
        ctxReq.actorName,
        ctxReq.actorRole,
        'booking.create',
        'booking',
        booking.id,
        `إنشاء الحجز ${booking.bookingNumber} بقيمة ${totalAmount}`,
      );

      res.status(201).json({ booking, customer });
    },
  );

  // Update booking status (confirm, start, complete, cancel)
  app.patch(
    '/api/bookings/:id/status',
    requireTenantMembership,
    (req, res) => {
      const ctxReq = req as ContextRequest;
      const status = String(req.body?.status || '');
      const neededPerm: PermissionCode =
        status === 'cancelled' ? 'booking.cancel' : 'booking.update';
      if (!hasPermission(ctxReq.actorRole, neededPerm)) {
        res.status(403).json({ error: 'ليست لديك صلاحية لتعديل حالة هذا الحجز.' });
        return;
      }

      const booking = marasimStore.bookings.find(
        (b) => b.id === req.params.id && b.tenantId === ctxReq.tenantId,
      );
      if (!booking) {
        res.status(404).json({ error: 'الحجز غير موجود.' });
        return;
      }

      if (!['tentative', 'confirmed', 'in_progress', 'completed', 'cancelled'].includes(status)) {
        res.status(400).json({ error: 'حالة غير صالحة.' });
        return;
      }

      if (status === 'confirmed' && ['cancelled', 'expired'].includes(booking.status)) {
        const availability = marasimStore.checkAvailability({
          tenantId: ctxReq.tenantId,
          hallId: booking.hallId,
          startAt: booking.startAt,
          endAt: booking.endAt,
          excludeBookingId: booking.id,
        });
        if (!availability.available) {
          res.status(409).json({ error: availability.reason || 'الموعد محجوز حالياً.' });
          return;
        }
      }

      booking.status = status as Booking['status'];
      if (status === 'confirmed') {
        booking.holdExpiresAt = undefined;
      }
      marasimStore.logAudit(
        ctxReq.tenantId,
        ctxReq.actorName,
        ctxReq.actorRole,
        'booking.status',
        'booking',
        booking.id,
        `تغيير حالة الحجز ${booking.bookingNumber} إلى ${status}`,
      );
      res.json({ booking });
    },
  );

  // Contracts (Creation, Versioning, Approval, Signing)
  app.post(
    '/api/contracts',
    requireTenantMembership,
    requirePermission('booking.update'),
    (req, res) => {
      const ctxReq = req as ContextRequest;
      const b = req.body ?? {};
      const booking = marasimStore.bookings.find(
        (bk) => bk.id === b.bookingId && bk.tenantId === ctxReq.tenantId,
      );
      if (!booking) {
        res.status(404).json({ error: 'الحجز غير موجود.' });
        return;
      }
      const tenant = marasimStore.tenants.find((t) => t.id === ctxReq.tenantId)!;
      const existing = marasimStore.contracts.filter((c) => c.bookingId === booking.id);
      const nextVersion = existing.length
        ? Math.max(...existing.map((c) => c.version)) + 1
        : 1;

      for (const prev of existing) {
        if (prev.status === 'approved' || prev.status === 'draft') {
          prev.status = 'superseded';
        }
      }

      const contract = {
        id: `cnt-${crypto.randomUUID().slice(0, 8)}`,
        tenantId: ctxReq.tenantId,
        bookingId: booking.id,
        contractNumber:
          existing[0]?.contractNumber ||
          `CNT-${booking.bookingNumber.replace('MRS-', '')}`,
        version: nextVersion,
        status: 'draft' as const,
        terms:
          String(b.terms || '').trim() ||
          `يتعهد المستأجر بالالتزام بمواعيد الدخول والخروج والمحافظة على مرافق القاعة خلال مناسبة (${booking.eventName}).`,
        cancellationPolicy: String(b.cancellationPolicy || tenant.cancellationPolicy),
        guaranteePolicy: String(b.guaranteePolicy || tenant.guaranteePolicy),
        customerSigned: Boolean(b.customerSigned),
        staffSigned: Boolean(b.staffSigned),
        createdAt: new Date().toISOString(),
      };

      marasimStore.contracts.unshift(contract);
      marasimStore.logAudit(
        ctxReq.tenantId,
        ctxReq.actorName,
        ctxReq.actorRole,
        'contract.create_version',
        'contract',
        contract.id,
        `إنشاء مسودة العقد ${contract.contractNumber} الإصدار ${contract.version}`,
      );
      res.status(201).json({ contract });
    },
  );

  app.post(
    '/api/contracts/:id/approve',
    requireTenantMembership,
    requirePermission('booking.update'),
    (req, res) => {
      const ctxReq = req as ContextRequest;
      const contract = marasimStore.contracts.find(
        (c) => c.id === req.params.id && c.tenantId === ctxReq.tenantId,
      );
      if (!contract) {
        res.status(404).json({ error: 'العقد غير موجود.' });
        return;
      }
      contract.status = 'approved';
      contract.customerSigned = true;
      contract.staffSigned = true;
      contract.approvedAt = new Date().toISOString();
      marasimStore.logAudit(
        ctxReq.tenantId,
        ctxReq.actorName,
        ctxReq.actorRole,
        'contract.approve',
        'contract',
        contract.id,
        `اعتماد وتوقيع العقد ${contract.contractNumber} v${contract.version}`,
      );
      res.json({ contract });
    },
  );

  // Payments (Idempotent, Non-deletable, Separate from Guarantees)
  app.post(
    '/api/payments',
    requireTenantMembership,
    requirePermission('payment.create'),
    (req, res) => {
      const ctxReq = req as ContextRequest;
      const b = req.body ?? {};
      const idempotencyKey = String(b.idempotencyKey || '').trim();
      if (!idempotencyKey) {
        res.status(400).json({ error: 'مفتاح منع التكرار (idempotencyKey) مطلوب للعمليات المالية.' });
        return;
      }

      const duplicate = marasimStore.payments.find(
        (p) => p.tenantId === ctxReq.tenantId && p.idempotencyKey === idempotencyKey,
      );
      if (duplicate) {
        res.json({ payment: duplicate, deduplicated: true });
        return;
      }

      const booking = marasimStore.bookings.find(
        (bk) => bk.id === b.bookingId && bk.tenantId === ctxReq.tenantId,
      );
      if (!booking) {
        res.status(404).json({ error: 'الحجز غير موجود.' });
        return;
      }

      const amount = Number(b.amount || 0);
      if (!Number.isFinite(amount) || amount <= 0) {
        res.status(400).json({ error: 'يجب أن يكون مبلغ الدفعة أكبر من صفر.' });
        return;
      }

      const fin = computeBookingFinancials(
        booking,
        marasimStore.payments,
        marasimStore.refunds,
      );
      if (amount > fin.remaining + 1) {
        res.status(400).json({
          error: `المبلغ المدخل يتجاوز الرصيد المتبقي على الحجز (${fin.remaining}).`,
        });
        return;
      }

      const method = ['نقداً', 'تحويل بنكي', 'محفظة إلكترونية'].includes(b.paymentMethod)
        ? b.paymentMethod
        : 'نقداً';

      const payment = {
        id: `pay-${crypto.randomUUID().slice(0, 8)}`,
        tenantId: ctxReq.tenantId,
        bookingId: booking.id,
        customerId: booking.customerId,
        idempotencyKey,
        amount,
        paymentMethod: method,
        referenceNumber: String(b.referenceNumber || '').trim() || undefined,
        receivedBy: ctxReq.actorName,
        notes: String(b.notes || '').trim() || undefined,
        paidAt: new Date().toISOString(),
      };

      marasimStore.payments.unshift(payment);
      if (booking.status === 'tentative' && fin.netPaid + amount >= booking.depositRequired) {
        booking.status = 'confirmed';
        booking.holdExpiresAt = undefined;
      }
      marasimStore.logAudit(
        ctxReq.tenantId,
        ctxReq.actorName,
        ctxReq.actorRole,
        'payment.create',
        'payment',
        payment.id,
        `تسجيل دفعة ${amount} (${method}) للحجز ${booking.bookingNumber}`,
      );
      res.status(201).json({ payment });
    },
  );

  // Refunds / Reversals (instead of deleting approved payments)
  app.post(
    '/api/refunds',
    requireTenantMembership,
    requirePermission('payment.refund'),
    (req, res) => {
      const ctxReq = req as ContextRequest;
      const b = req.body ?? {};
      const idempotencyKey = String(b.idempotencyKey || '').trim();
      if (!idempotencyKey) {
        res.status(400).json({ error: 'مفتاح منع التكرار مطلوب لعمليات الاسترداد.' });
        return;
      }
      const dup = marasimStore.refunds.find(
        (r) => r.tenantId === ctxReq.tenantId && r.idempotencyKey === idempotencyKey,
      );
      if (dup) {
        res.json({ refund: dup, deduplicated: true });
        return;
      }

      const payment = marasimStore.payments.find(
        (p) => p.id === b.paymentId && p.tenantId === ctxReq.tenantId,
      );
      if (!payment) {
        res.status(404).json({ error: 'الدفعة الأصلية غير موجودة.' });
        return;
      }
      const alreadyRefunded = marasimStore.refunds
        .filter((r) => r.paymentId === payment.id)
        .reduce((s, r) => s + r.amount, 0);
      const amount = Number(b.amount || 0);
      if (!Number.isFinite(amount) || amount <= 0 || amount > payment.amount - alreadyRefunded) {
        res.status(400).json({ error: 'قيمة الاسترداد تتجاوز المتاح في الدفعة.' });
        return;
      }

      const refund = {
        id: `ref-${crypto.randomUUID().slice(0, 8)}`,
        tenantId: ctxReq.tenantId,
        bookingId: payment.bookingId,
        paymentId: payment.id,
        idempotencyKey,
        amount,
        reason: String(b.reason || 'تسوية مالية / استرداد').trim(),
        approvedBy: ctxReq.actorName,
        refundedAt: new Date().toISOString(),
      };
      marasimStore.refunds.unshift(refund);
      marasimStore.logAudit(
        ctxReq.tenantId,
        ctxReq.actorName,
        ctxReq.actorRole,
        'payment.refund',
        'refund',
        refund.id,
        `استرداد موثق بمبلغ ${amount} للدفعة ${payment.id}`,
      );
      res.status(201).json({ refund });
    },
  );

  // Guarantees Custody (Receive & Settle)
  app.post(
    '/api/guarantees',
    requireTenantMembership,
    requirePermission('guarantee.receive'),
    (req, res) => {
      const ctxReq = req as ContextRequest;
      const b = req.body ?? {};
      const booking = marasimStore.bookings.find(
        (bk) => bk.id === b.bookingId && bk.tenantId === ctxReq.tenantId,
      );
      if (!booking) {
        res.status(404).json({ error: 'الحجز غير موجود.' });
        return;
      }
      const gType: GuaranteeType = ['cash', 'gold', 'weapon', 'other'].includes(b.guaranteeType)
        ? b.guaranteeType
        : 'cash';
      const guarantee = {
        id: `grn-${crypto.randomUUID().slice(0, 8)}`,
        tenantId: ctxReq.tenantId,
        bookingId: booking.id,
        customerId: booking.customerId,
        guaranteeNumber: `GRN-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 899)}`,
        guaranteeType: gType,
        description: String(b.description || '').trim() || 'ضمان عهدة مستلم للحجز',
        estimatedValue: Math.max(0, Number(b.estimatedValue || 0)),
        receivedAt: new Date().toISOString(),
        receivedBy: ctxReq.actorName,
        deliveredBy: String(b.deliveredBy || '').trim() || 'العميل',
        status: 'held' as const,
        customerAcknowledgment: Boolean(b.customerAcknowledgment ?? true),
        staffAcknowledgment: true,
        notes: String(b.notes || '').trim() || undefined,
        createdAt: new Date().toISOString(),
      };
      marasimStore.guarantees.unshift(guarantee);
      marasimStore.logAudit(
        ctxReq.tenantId,
        ctxReq.actorName,
        ctxReq.actorRole,
        'guarantee.receive',
        'guarantee',
        guarantee.id,
        `استلام ضمان ${guarantee.guaranteeNumber} (${gType}) بقيمة تقديرية ${guarantee.estimatedValue}`,
      );
      res.status(201).json({ guarantee });
    },
  );

  app.post(
    '/api/guarantees/:id/settle',
    requireTenantMembership,
    requirePermission('guarantee.return'),
    (req, res) => {
      const ctxReq = req as ContextRequest;
      const guarantee = marasimStore.guarantees.find(
        (g) => g.id === req.params.id && g.tenantId === ctxReq.tenantId,
      );
      if (!guarantee) {
        res.status(404).json({ error: 'سجل الضمان غير موجود.' });
        return;
      }

      const b = req.body ?? {};
      const settlementType = String(b.settlementType || 'full_return');
      if (!['full_return', 'partial_deduction', 'dispute'].includes(settlementType)) {
        res.status(400).json({ error: 'نوع تسوية غير صالح.' });
        return;
      }

      let deductedAmount = 0;
      let damageId: string | undefined;

      // SRS Core Rule: No deduction allowed without a documented AND approved damage record!
      if (settlementType === 'partial_deduction') {
        const approvedDamages = marasimStore.damages.filter(
          (d) =>
            d.bookingId === guarantee.bookingId &&
            d.tenantId === ctxReq.tenantId &&
            d.status === 'approved',
        );
        if (approvedDamages.length === 0) {
          res.status(400).json({
            error: 'لا يسمح بخصم أي مبلغ من الضمان بدون وجود ضرر موثق ومعتمد من المسؤول المخول.',
          });
          return;
        }
        const maxDeductible = approvedDamages.reduce((s, d) => s + d.repairCost, 0);
        deductedAmount = Number(b.deductedAmount || maxDeductible);
        if (deductedAmount <= 0 || deductedAmount > maxDeductible) {
          res.status(400).json({
            error: `قيمة الخصم (${deductedAmount}) تتجاوز إجمالي تكلفة الأضرار المعتمدة (${maxDeductible}).`,
          });
          return;
        }
        damageId = approvedDamages[0].id;
      }

      const returnedAmount = Math.max(0, guarantee.estimatedValue - deductedAmount);
      guarantee.status =
        settlementType === 'full_return'
          ? 'returned_full'
          : settlementType === 'partial_deduction'
            ? 'returned_partial'
            : 'disputed';

      const settlement = {
        id: `set-${crypto.randomUUID().slice(0, 8)}`,
        tenantId: ctxReq.tenantId,
        guaranteeId: guarantee.id,
        settlementType: settlementType as 'full_return' | 'partial_deduction' | 'dispute',
        damageId,
        deductedAmount,
        returnedAmount,
        returnedDescription: String(
          b.returnedDescription ||
            (settlementType === 'full_return'
              ? 'إعادة العهدة كاملة بعد سلامة الفحص'
              : `إعادة المتبقي بعد خصم الضرر المعتمد (${deductedAmount})`),
        ),
        approvedBy: ctxReq.actorName,
        processedBy: ctxReq.actorName,
        customerAcknowledgment: true,
        settledAt: new Date().toISOString(),
        notes: String(b.notes || '').trim() || undefined,
      };
      marasimStore.settlements.unshift(settlement);

      marasimStore.logAudit(
        ctxReq.tenantId,
        ctxReq.actorName,
        ctxReq.actorRole,
        'guarantee.settle',
        'guarantee',
        guarantee.id,
        `تسوية الضمان ${guarantee.guaranteeNumber}: ${settlementType} (خصم: ${deductedAmount})`,
      );
      res.status(201).json({ guarantee, settlement });
    },
  );

  // Hall Inspections & Damages
  app.post(
    '/api/inspections',
    requireTenantMembership,
    requirePermission('damage.record'),
    (req, res) => {
      const ctxReq = req as ContextRequest;
      const b = req.body ?? {};
      const booking = marasimStore.bookings.find(
        (bk) => bk.id === b.bookingId && bk.tenantId === ctxReq.tenantId,
      );
      if (!booking) {
        res.status(404).json({ error: 'الحجز غير موجود.' });
        return;
      }
      const inspection = {
        id: `insp-${crypto.randomUUID().slice(0, 8)}`,
        tenantId: ctxReq.tenantId,
        bookingId: booking.id,
        hallId: booking.hallId,
        inspectorName: ctxReq.actorName,
        phase: (b.phase === 'pre_event' ? 'pre_event' : 'post_event') as 'pre_event' | 'post_event',
        floorsWallsOk: Boolean(b.floorsWallsOk ?? true),
        seatingOk: Boolean(b.seatingOk ?? true),
        tablesOk: Boolean(b.tablesOk ?? true),
        lightingSoundOk: Boolean(b.lightingSoundOk ?? true),
        restroomsOk: Boolean(b.restroomsOk ?? true),
        facilitiesOk: Boolean(b.facilitiesOk ?? true),
        notes: String(b.notes || '').trim(),
        inspectedAt: new Date().toISOString(),
      };
      marasimStore.inspections.unshift(inspection);

      // Move any held guarantee to inspecting
      const g = marasimStore.guarantees.find(
        (gr) => gr.bookingId === booking.id && gr.status === 'held',
      );
      if (g) g.status = 'inspecting';

      marasimStore.logAudit(
        ctxReq.tenantId,
        ctxReq.actorName,
        ctxReq.actorRole,
        'inspection.create',
        'inspection',
        inspection.id,
        `فحص القاعة للحجز ${booking.bookingNumber}`,
      );
      res.status(201).json({ inspection });
    },
  );

  app.post(
    '/api/damages',
    requireTenantMembership,
    requirePermission('damage.record'),
    (req, res) => {
      const ctxReq = req as ContextRequest;
      const b = req.body ?? {};
      const booking = marasimStore.bookings.find(
        (bk) => bk.id === b.bookingId && bk.tenantId === ctxReq.tenantId,
      );
      if (!booking) {
        res.status(404).json({ error: 'الحجز غير موجود.' });
        return;
      }
      const damage = {
        id: `dmg-${crypto.randomUUID().slice(0, 8)}`,
        tenantId: ctxReq.tenantId,
        bookingId: booking.id,
        inspectionId: b.inspectionId ? String(b.inspectionId) : undefined,
        damageType: String(b.damageType || 'تلف تجهيزات').trim(),
        location: String(b.location || 'القاعة الرئيسية').trim(),
        description: String(b.description || '').trim(),
        estimatedCost: Math.max(0, Number(b.estimatedCost || 0)),
        repairCost: Math.max(0, Number(b.repairCost || b.estimatedCost || 0)),
        recordedBy: ctxReq.actorName,
        status: 'pending_approval' as const,
        createdAt: new Date().toISOString(),
      };
      marasimStore.damages.unshift(damage);
      marasimStore.logAudit(
        ctxReq.tenantId,
        ctxReq.actorName,
        ctxReq.actorRole,
        'damage.record',
        'damage',
        damage.id,
        `توثيق ضرر للحجز ${booking.bookingNumber} بتكلفة ${damage.repairCost}`,
      );
      res.status(201).json({ damage });
    },
  );

  app.post(
    '/api/damages/:id/approve',
    requireTenantMembership,
    requirePermission('damage.approve'),
    (req, res) => {
      const ctxReq = req as ContextRequest;
      const damage = marasimStore.damages.find(
        (d) => d.id === req.params.id && d.tenantId === ctxReq.tenantId,
      );
      if (!damage) {
        res.status(404).json({ error: 'سجل الضرر غير موجود.' });
        return;
      }
      const action = req.body?.status === 'rejected' ? 'rejected' : 'approved';
      damage.status = action;
      damage.approvedBy = ctxReq.actorName;
      if (typeof req.body?.repairCost === 'number' && req.body.repairCost >= 0) {
        damage.repairCost = req.body.repairCost;
      }
      marasimStore.logAudit(
        ctxReq.tenantId,
        ctxReq.actorName,
        ctxReq.actorRole,
        'damage.approve',
        'damage',
        damage.id,
        `${action === 'approved' ? 'اعتماد' : 'رفض'} تكلفة الضرر (${damage.repairCost})`,
      );
      res.json({ damage });
    },
  );

  // Tasks, Expenses, Inventory Movements, Employees
  app.post('/api/tasks', requireTenantMembership, (req, res) => {
    const ctxReq = req as ContextRequest;
    const b = req.body ?? {};
    const task = {
      id: `tsk-${crypto.randomUUID().slice(0, 8)}`,
      tenantId: ctxReq.tenantId,
      bookingId: b.bookingId ? String(b.bookingId) : undefined,
      title: String(b.title || '').trim(),
      assigneeName: String(b.assigneeName || ctxReq.actorName).trim(),
      dueAt: String(b.dueAt || new Date().toISOString()),
      priority: (['low', 'medium', 'high', 'urgent'].includes(b.priority) ? b.priority : 'medium') as
        | 'low'
        | 'medium'
        | 'high'
        | 'urgent',
      status: 'pending' as const,
      notes: String(b.notes || '').trim() || undefined,
    };
    if (!task.title) {
      res.status(400).json({ error: 'عنوان المهمة مطلوب.' });
      return;
    }
    marasimStore.tasks.unshift(task);
    res.status(201).json({ task });
  });

  app.patch('/api/tasks/:id', requireTenantMembership, (req, res) => {
    const ctxReq = req as ContextRequest;
    const task = marasimStore.tasks.find(
      (t) => t.id === req.params.id && t.tenantId === ctxReq.tenantId,
    );
    if (!task) {
      res.status(404).json({ error: 'المهمة غير موجودة.' });
      return;
    }
    if (['pending', 'in_progress', 'completed', 'overdue'].includes(req.body?.status)) {
      task.status = req.body.status;
    }
    res.json({ task });
  });

  app.post(
    '/api/expenses',
    requireTenantMembership,
    requirePermission('payment.create'),
    (req, res) => {
      const ctxReq = req as ContextRequest;
      const b = req.body ?? {};
      const amount = Number(b.amount || 0);
      if (!Number.isFinite(amount) || amount <= 0 || !b.description) {
        res.status(400).json({ error: 'يرجى إدخال وصف ومبلغ صحيح للمصروف.' });
        return;
      }
      const expense = {
        id: `exp-${crypto.randomUUID().slice(0, 8)}`,
        tenantId: ctxReq.tenantId,
        branchId: b.branchId ? String(b.branchId) : undefined,
        bookingId: b.bookingId ? String(b.bookingId) : undefined,
        supplierId: b.supplierId ? String(b.supplierId) : undefined,
        expenseNumber: `EXP-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 899)}`,
        category: b.category || 'أخرى',
        description: String(b.description).trim(),
        amount,
        expenseDate: String(b.expenseDate || new Date().toISOString().slice(0, 10)),
        paymentMethod: String(b.paymentMethod || 'نقداً'),
        recordedBy: ctxReq.actorName,
      };
      marasimStore.expenses.unshift(expense);
      marasimStore.logAudit(
        ctxReq.tenantId,
        ctxReq.actorName,
        ctxReq.actorRole,
        'expense.create',
        'expense',
        expense.id,
        `تسجيل مصروف ${expense.expenseNumber} بمبلغ ${amount}`,
      );
      res.status(201).json({ expense });
    },
  );

  // Inventory Movement Ledger (No direct stock edit without documented movement!)
  app.post(
    '/api/inventory/:id/movements',
    requireTenantMembership,
    requirePermission('hall.manage'),
    (req, res) => {
      const ctxReq = req as ContextRequest;
      const item = marasimStore.inventoryItems.find(
        (i) => i.id === req.params.id && i.tenantId === ctxReq.tenantId,
      );
      if (!item) {
        res.status(404).json({ error: 'صنف المخزون غير موجود.' });
        return;
      }
      const b = req.body ?? {};
      const movementType = ['in', 'out', 'adjustment'].includes(b.movementType)
        ? b.movementType
        : 'in';
      const quantity = Number(b.quantity || 0);
      if (!Number.isFinite(quantity) || quantity <= 0) {
        res.status(400).json({ error: 'الكمية يجب أن تكون أكبر من صفر.' });
        return;
      }
      if (movementType === 'out' && item.quantity < quantity) {
        res.status(400).json({ error: 'الرصيد الحالي في المخزون غير كافٍ للصرف.' });
        return;
      }

      if (movementType === 'in') item.quantity += quantity;
      else if (movementType === 'out') item.quantity -= quantity;
      else item.quantity = quantity;

      const movement = {
        id: `mov-${crypto.randomUUID().slice(0, 8)}`,
        tenantId: ctxReq.tenantId,
        itemId: item.id,
        bookingId: b.bookingId ? String(b.bookingId) : undefined,
        movementType: movementType as 'in' | 'out' | 'adjustment',
        quantity,
        reason: String(b.reason || 'حركة مخزنية موثقة').trim(),
        recordedBy: ctxReq.actorName,
        createdAt: new Date().toISOString(),
      };
      marasimStore.inventoryMovements.unshift(movement);
      res.status(201).json({ item, movement });
    },
  );

  app.post(
    '/api/employees',
    requireTenantMembership,
    requirePermission('employee.manage'),
    (req, res) => {
      const ctxReq = req as ContextRequest;
      const b = req.body ?? {};
      const name = String(b.name || '').trim();
      const phone = String(b.phone || '').trim();
      const roleCode = VALID_ROLES.includes(b.roleCode) ? b.roleCode : 'receptionist';
      if (!name || !phone) {
        res.status(400).json({ error: 'اسم الموظف ورقم الهاتف مطلوبان.' });
        return;
      }
      const emp = {
        id: `emp-${crypto.randomUUID().slice(0, 8)}`,
        tenantId: ctxReq.tenantId,
        branchId: b.branchId ? String(b.branchId) : undefined,
        name,
        phone,
        email: String(b.email || '').trim(),
        jobTitle: String(b.jobTitle || 'موظف عمليات').trim(),
        roleCode,
        hiredAt: new Date().toISOString().slice(0, 10),
        isActive: true,
      };
      marasimStore.employees.unshift(emp);
      res.status(201).json({ employee: emp });
    },
  );

  // Customer Portal Requests (Requires Staff Approval before taking effect!)
  app.post('/api/customer-requests', requireTenantMembership, (req, res) => {
    const ctxReq = req as ContextRequest;
    const b = req.body ?? {};
    const booking = marasimStore.bookings.find(
      (bk) => bk.id === b.bookingId && bk.tenantId === ctxReq.tenantId,
    );
    if (!booking) {
      res.status(404).json({ error: 'الحجز غير موجود.' });
      return;
    }
    const requestItem = {
      id: `creq-${crypto.randomUUID().slice(0, 8)}`,
      tenantId: ctxReq.tenantId,
      bookingId: booking.id,
      customerId: booking.customerId,
      requestType: (['modification', 'addon', 'inquiry'].includes(b.requestType)
        ? b.requestType
        : 'inquiry') as 'modification' | 'addon' | 'inquiry',
      message: String(b.message || '').trim(),
      requestedServiceId: b.requestedServiceId ? String(b.requestedServiceId) : undefined,
      status: 'pending' as const,
      createdAt: new Date().toISOString(),
    };
    if (!requestItem.message) {
      res.status(400).json({ error: 'يرجى كتابة تفاصيل الطلب.' });
      return;
    }
    marasimStore.customerRequests.unshift(requestItem);
    marasimStore.notifications.unshift({
      id: crypto.randomUUID(),
      tenantId: ctxReq.tenantId,
      title: 'طلب جديد من بوابة العميل',
      body: `طلب ${requestItem.requestType} على الحجز ${booking.bookingNumber}`,
      category: 'portal',
      isRead: false,
      createdAt: new Date().toISOString(),
    });
    res.status(201).json({ customerRequest: requestItem });
  });

  app.post(
    '/api/customer-requests/:id/review',
    requireTenantMembership,
    requirePermission('booking.update'),
    (req, res) => {
      const ctxReq = req as ContextRequest;
      const item = marasimStore.customerRequests.find(
        (r) => r.id === req.params.id && r.tenantId === ctxReq.tenantId,
      );
      if (!item) {
        res.status(404).json({ error: 'الطلب غير موجود.' });
        return;
      }
      const decision = req.body?.status === 'approved' ? 'approved' : 'rejected';
      item.status = decision;
      item.reviewedBy = ctxReq.actorName;

      // Apply approved add-on service automatically to booking
      if (decision === 'approved' && item.requestType === 'addon' && item.requestedServiceId) {
        const booking = marasimStore.bookings.find((bk) => bk.id === item.bookingId);
        const srv = marasimStore.services.find(
          (s) => s.id === item.requestedServiceId && s.tenantId === ctxReq.tenantId,
        );
        if (booking && srv) {
          booking.addons.push({
            serviceId: srv.id,
            serviceNameSnapshot: srv.name,
            unitPriceSnapshot: srv.price,
            quantity: 1,
            lineTotal: srv.price,
          });
          booking.addonsTotal += srv.price;
          booking.totalAmount =
            booking.basePrice +
            booking.packagePrice +
            booking.addonsTotal +
            booking.additionalFees -
            booking.discountAmount;
        }
      }

      marasimStore.logAudit(
        ctxReq.tenantId,
        ctxReq.actorName,
        ctxReq.actorRole,
        'customer_request.review',
        'customer_request',
        item.id,
        `${decision === 'approved' ? 'موافقة على' : 'رفض'} طلب العميل`,
      );
      res.json({ customerRequest: item });
    },
  );

  // Offline Sync Batch Processor (with Idempotency protection)
  app.post('/api/sync/batch', requireTenantMembership, (req, res) => {
    const ctxReq = req as ContextRequest;
    const ops: Array<{ operationId: string; type: string; payload: Record<string, unknown> }> =
      Array.isArray(req.body?.operations) ? req.body.operations : [];

    const results: Array<{ operationId: string; status: 'applied' | 'skipped' | 'error'; message?: string }> = [];
    for (const op of ops) {
      if (op.type === 'inspection.note') {
        const booking = marasimStore.bookings.find(
          (b) => b.id === op.payload.bookingId && b.tenantId === ctxReq.tenantId,
        );
        if (booking) {
          marasimStore.inspections.unshift({
            id: `insp-sync-${op.operationId.slice(0, 8)}`,
            tenantId: ctxReq.tenantId,
            bookingId: booking.id,
            hallId: booking.hallId,
            inspectorName: ctxReq.actorName,
            phase: 'post_event',
            floorsWallsOk: Boolean(op.payload.floorsWallsOk ?? true),
            seatingOk: Boolean(op.payload.seatingOk ?? true),
            tablesOk: Boolean(op.payload.tablesOk ?? true),
            lightingSoundOk: Boolean(op.payload.lightingSoundOk ?? true),
            restroomsOk: Boolean(op.payload.restroomsOk ?? true),
            facilitiesOk: Boolean(op.payload.facilitiesOk ?? true),
            notes: String(op.payload.notes || 'مزامنة ملاحظة فحص دون اتصال'),
            inspectedAt: new Date().toISOString(),
          });
          results.push({ operationId: op.operationId, status: 'applied' });
        } else {
          results.push({ operationId: op.operationId, status: 'error', message: 'الحجز غير موجود' });
        }
      } else if (op.type === 'task.complete') {
        const t = marasimStore.tasks.find(
          (tsk) => tsk.id === op.payload.taskId && tsk.tenantId === ctxReq.tenantId,
        );
        if (t) {
          t.status = 'completed';
          results.push({ operationId: op.operationId, status: 'applied' });
        } else {
          results.push({ operationId: op.operationId, status: 'skipped' });
        }
      } else {
        results.push({ operationId: op.operationId, status: 'skipped' });
      }
    }
    res.json({ results });
  });

  // Platform Super Admin Console API
  app.get('/api/platform/overview', requirePermission('platform.admin'), (_req, res) => {
    res.json(marasimStore.getPlatformOverview());
  });

  app.post('/api/platform/subscriptions/:tenantId/action', requirePermission('platform.admin'), (req, res) => {
    const tenant = marasimStore.tenants.find((t) => t.id === req.params.tenantId);
    const sub = marasimStore.subscriptions.find((s) => s.tenantId === req.params.tenantId);
    if (!tenant || !sub) {
      res.status(404).json({ error: 'الاشتراك غير موجود.' });
      return;
    }
    const action = String(req.body?.action || '');
    if (action === 'renew') {
      const plan = marasimStore.plans.find((p) => p.id === (req.body?.planId || sub.planId));
      if (plan) {
        sub.planId = plan.id;
        sub.amount = plan.priceMonthly;
        sub.status = 'active';
        sub.endsAt = new Date(Date.now() + plan.durationDays * 86400 * 1000).toISOString();
        sub.renewalCount += 1;
        tenant.status = 'active';
      }
    } else if (action === 'suspend') {
      sub.status = 'suspended';
      tenant.status = 'suspended';
    } else if (action === 'activate') {
      sub.status = 'active';
      tenant.status = 'active';
    }
    res.json({ tenant, subscription: sub });
  });

  const httpServer = http.createServer(app);

  // Mount Vite Dev Middleware or Serve Static Build
  if (process.env.NODE_ENV !== 'production') {
    process.env.DISABLE_HMR = 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
        allowedHosts: true,
        hmr: false,
        watch: null,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const PORT = 3000;
  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Marasim SaaS Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Marasim server:', err);
  process.exit(1);
});
