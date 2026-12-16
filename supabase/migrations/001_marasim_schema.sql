-- منصة مراسيم - المخطط المرجعي لقاعدة بيانات PostgreSQL / Supabase
-- يتضمن عزل المؤسسات (RLS) ومحرك منع تضارب الحجوزات (tstzrange + EXCLUDE USING GIST)

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "btree_gist";

-- 1. المؤسسات والاشتراكات
CREATE TABLE IF NOT EXISTS subscription_plans (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  price NUMERIC(14,2) NOT NULL DEFAULT 0,
  duration_days INTEGER NOT NULL DEFAULT 30,
  max_branches INTEGER NOT NULL DEFAULT 1,
  max_halls INTEGER NOT NULL DEFAULT 3,
  max_users INTEGER NOT NULL DEFAULT 10,
  storage_gb INTEGER NOT NULL DEFAULT 5,
  trial_days INTEGER NOT NULL DEFAULT 14,
  features JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS tenants (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  trade_name TEXT NOT NULL,
  owner_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT NOT NULL,
  city TEXT NOT NULL,
  region TEXT,
  address TEXT,
  currency TEXT NOT NULL DEFAULT 'YER',
  timezone TEXT NOT NULL DEFAULT 'Asia/Aden',
  logo_url TEXT,
  hold_expiry_hours INTEGER NOT NULL DEFAULT 24,
  cancellation_policy TEXT,
  guarantee_policy TEXT,
  enabled_guarantee_types TEXT[] NOT NULL DEFAULT ARRAY['cash','gold','weapon','other'],
  status TEXT NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS tenant_subscriptions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  plan_id UUID NOT NULL REFERENCES subscription_plans(id),
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL CHECK (status IN ('trial','active','expiring','expired','suspended','cancelled')),
  renewal_history JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. الأدوار والصلاحيات وعضويات المؤسسة
CREATE TABLE IF NOT EXISTS roles (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  code TEXT NOT NULL UNIQUE,
  name_ar TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS permissions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  code TEXT NOT NULL UNIQUE,
  description_ar TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS role_permissions (
  role_id UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  permission_id UUID NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
  PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE IF NOT EXISTS tenant_members (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  role_id UUID NOT NULL REFERENCES roles(id),
  branch_id UUID,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, user_id)
);

-- 3. الفروع والقاعات وخيارات الفرش
CREATE TABLE IF NOT EXISTS branches (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  code TEXT NOT NULL,
  city TEXT NOT NULL,
  address TEXT NOT NULL,
  phone TEXT NOT NULL,
  manager_name TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive','archived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, code)
);

CREATE TABLE IF NOT EXISTS halls (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE RESTRICT,
  name TEXT NOT NULL,
  code TEXT NOT NULL,
  max_capacity INTEGER NOT NULL,
  area_sqm INTEGER NOT NULL DEFAULT 400,
  base_price NUMERIC(14,2) NOT NULL,
  description TEXT,
  image_url TEXT,
  setup_minutes INTEGER NOT NULL DEFAULT 120,
  cleanup_minutes INTEGER NOT NULL DEFAULT 90,
  buffer_minutes INTEGER NOT NULL DEFAULT 30,
  status TEXT NOT NULL DEFAULT 'operational' CHECK (status IN ('operational','maintenance','archived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, code)
);

CREATE TABLE IF NOT EXISTS hall_layout_options (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  hall_id UUID NOT NULL REFERENCES halls(id) ON DELETE CASCADE,
  supports_chairs BOOLEAN NOT NULL DEFAULT true,
  supports_majlis BOOLEAN NOT NULL DEFAULT true,
  default_layout TEXT NOT NULL CHECK (default_layout IN ('chairs','majlis')),
  chair_count INTEGER NOT NULL DEFAULT 0,
  majlis_units INTEGER NOT NULL DEFAULT 0,
  setup_cost NUMERIC(14,2) NOT NULL DEFAULT 0,
  setup_minutes INTEGER NOT NULL DEFAULT 120,
  notes TEXT,
  UNIQUE (hall_id)
);

-- 4. العملاء والباقات والخدمات
CREATE TABLE IF NOT EXISTS customers (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  alt_phone TEXT,
  address TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS packages (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  price NUMERIC(14,2) NOT NULL,
  available_hall_ids UUID[] NOT NULL DEFAULT '{}',
  supported_layouts TEXT[] NOT NULL DEFAULT ARRAY['chairs','majlis'],
  included_services TEXT[] NOT NULL DEFAULT '{}',
  duration_hours INTEGER NOT NULL DEFAULT 6,
  capacity INTEGER NOT NULL DEFAULT 300,
  is_active BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS services (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  description TEXT,
  pricing_mode TEXT NOT NULL DEFAULT 'fixed' CHECK (pricing_mode IN ('fixed','per_unit','per_guest')),
  price NUMERIC(14,2) NOT NULL,
  estimated_cost NUMERIC(14,2) NOT NULL DEFAULT 0,
  requires_inventory BOOLEAN NOT NULL DEFAULT false,
  is_available BOOLEAN NOT NULL DEFAULT true
);

-- 5. الحجوزات ومحرك منع تضارب المواعيد على مستوى قاعدة البيانات
CREATE TABLE IF NOT EXISTS bookings (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES branches(id),
  hall_id UUID NOT NULL REFERENCES halls(id),
  customer_id UUID NOT NULL REFERENCES customers(id),
  package_id UUID REFERENCES packages(id),
  booking_number TEXT NOT NULL,
  event_name TEXT NOT NULL,
  event_type TEXT NOT NULL,
  start_at TIMESTAMPTZ NOT NULL,
  end_at TIMESTAMPTZ NOT NULL,
  reserved_start_at TIMESTAMPTZ NOT NULL,
  reserved_end_at TIMESTAMPTZ NOT NULL,
  reserved_window tstzrange GENERATED ALWAYS AS (tstzrange(reserved_start_at, reserved_end_at, '[)')) STORED,
  expected_guests INTEGER NOT NULL DEFAULT 150,
  selected_layout TEXT NOT NULL CHECK (selected_layout IN ('chairs','majlis')),
  base_price NUMERIC(14,2) NOT NULL DEFAULT 0,
  package_price NUMERIC(14,2) NOT NULL DEFAULT 0,
  addons_total NUMERIC(14,2) NOT NULL DEFAULT 0,
  discount_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  additional_fees NUMERIC(14,2) NOT NULL DEFAULT 0,
  total_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL CHECK (status IN ('tentative','confirmed','in_progress','completed','cancelled','expired')),
  hold_expires_at TIMESTAMPTZ,
  notes TEXT,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, booking_number),
  CONSTRAINT no_overlapping_hall_bookings EXCLUDE USING GIST (
    tenant_id WITH =,
    hall_id WITH =,
    reserved_window WITH &&
  ) WHERE (status IN ('tentative','confirmed','in_progress'))
);

CREATE TABLE IF NOT EXISTS booking_items (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  booking_id UUID NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  service_id UUID REFERENCES services(id),
  service_name_snapshot TEXT NOT NULL,
  unit_price_snapshot NUMERIC(14,2) NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 1,
  line_total NUMERIC(14,2) NOT NULL
);

-- 6. العقود والدفعات والاستردادات
CREATE TABLE IF NOT EXISTS contracts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  booking_id UUID NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  contract_number TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','approved','superseded')),
  terms TEXT NOT NULL,
  cancellation_policy TEXT NOT NULL,
  guarantee_policy TEXT NOT NULL,
  customer_signed BOOLEAN NOT NULL DEFAULT false,
  staff_signed BOOLEAN NOT NULL DEFAULT false,
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, contract_number, version)
);

CREATE TABLE IF NOT EXISTS payments (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  booking_id UUID NOT NULL REFERENCES bookings(id) ON DELETE RESTRICT,
  customer_id UUID NOT NULL REFERENCES customers(id),
  idempotency_key TEXT NOT NULL,
  amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  payment_method TEXT NOT NULL,
  reference_number TEXT,
  received_by TEXT NOT NULL,
  notes TEXT,
  paid_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, idempotency_key)
);

CREATE TABLE IF NOT EXISTS refunds (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  booking_id UUID NOT NULL REFERENCES bookings(id) ON DELETE RESTRICT,
  payment_id UUID NOT NULL REFERENCES payments(id) ON DELETE RESTRICT,
  idempotency_key TEXT NOT NULL,
  amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  reason TEXT NOT NULL,
  approved_by TEXT NOT NULL,
  refunded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, idempotency_key)
);

-- 7. الضمانات والعهد والفحص والأضرار (منفصلة تماماً عن الإيرادات)
CREATE TABLE IF NOT EXISTS guarantees (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  booking_id UUID NOT NULL REFERENCES bookings(id) ON DELETE RESTRICT,
  customer_id UUID NOT NULL REFERENCES customers(id),
  guarantee_number TEXT NOT NULL,
  guarantee_type TEXT NOT NULL CHECK (guarantee_type IN ('cash','gold','weapon','other')),
  description TEXT NOT NULL,
  estimated_value NUMERIC(14,2) NOT NULL DEFAULT 0,
  received_at TIMESTAMPTZ,
  received_by TEXT,
  delivered_by TEXT,
  status TEXT NOT NULL CHECK (status IN ('pending','held','inspecting','settled','returned_full','returned_partial','disputed','cancelled')),
  customer_acknowledgment BOOLEAN NOT NULL DEFAULT false,
  staff_acknowledgment BOOLEAN NOT NULL DEFAULT false,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, guarantee_number)
);

CREATE TABLE IF NOT EXISTS hall_inspections (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  booking_id UUID NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  hall_id UUID NOT NULL REFERENCES halls(id),
  inspector_name TEXT NOT NULL,
  phase TEXT NOT NULL DEFAULT 'post_event' CHECK (phase IN ('pre_event','post_event')),
  floors_walls_ok BOOLEAN NOT NULL DEFAULT true,
  seating_ok BOOLEAN NOT NULL DEFAULT true,
  tables_ok BOOLEAN NOT NULL DEFAULT true,
  lighting_sound_ok BOOLEAN NOT NULL DEFAULT true,
  restrooms_ok BOOLEAN NOT NULL DEFAULT true,
  facilities_ok BOOLEAN NOT NULL DEFAULT true,
  notes TEXT,
  inspected_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS damages (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  booking_id UUID NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  inspection_id UUID REFERENCES hall_inspections(id),
  damage_type TEXT NOT NULL,
  location TEXT NOT NULL,
  description TEXT NOT NULL,
  estimated_cost NUMERIC(14,2) NOT NULL DEFAULT 0,
  repair_cost NUMERIC(14,2) NOT NULL DEFAULT 0,
  recorded_by TEXT NOT NULL,
  approved_by TEXT,
  status TEXT NOT NULL DEFAULT 'pending_approval' CHECK (status IN ('pending_approval','approved','repaired','rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS damage_attachments (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  damage_id UUID NOT NULL REFERENCES damages(id) ON DELETE CASCADE,
  file_path TEXT NOT NULL,
  caption TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS guarantee_settlements (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  guarantee_id UUID NOT NULL REFERENCES guarantees(id) ON DELETE RESTRICT,
  settlement_type TEXT NOT NULL CHECK (settlement_type IN ('full_return','partial_deduction','dispute')),
  damage_id UUID REFERENCES damages(id),
  deducted_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  returned_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  returned_description TEXT,
  approved_by TEXT NOT NULL,
  processed_by TEXT NOT NULL,
  customer_acknowledgment BOOLEAN NOT NULL DEFAULT false,
  settled_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  notes TEXT
);

-- 8. الموظفون والمهام والموردون والمخزون والمصروفات وسجل التدقيق
CREATE TABLE IF NOT EXISTS employees (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  branch_id UUID REFERENCES branches(id),
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT,
  job_title TEXT NOT NULL,
  role_code TEXT NOT NULL,
  hired_at DATE NOT NULL DEFAULT CURRENT_DATE,
  is_active BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS tasks (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  booking_id UUID REFERENCES bookings(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  assignee_name TEXT NOT NULL,
  due_at TIMESTAMPTZ NOT NULL,
  priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low','medium','high','urgent')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','in_progress','completed','overdue')),
  notes TEXT
);

CREATE TABLE IF NOT EXISTS suppliers (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  address TEXT,
  supply_type TEXT NOT NULL,
  notes TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS inventory_items (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  sku TEXT NOT NULL,
  category TEXT NOT NULL,
  unit TEXT NOT NULL,
  quantity NUMERIC(12,2) NOT NULL DEFAULT 0,
  min_threshold NUMERIC(12,2) NOT NULL DEFAULT 5,
  unit_cost NUMERIC(14,2) NOT NULL DEFAULT 0,
  storage_location TEXT,
  UNIQUE (tenant_id, sku)
);

CREATE TABLE IF NOT EXISTS inventory_movements (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  item_id UUID NOT NULL REFERENCES inventory_items(id) ON DELETE RESTRICT,
  booking_id UUID REFERENCES bookings(id),
  movement_type TEXT NOT NULL CHECK (movement_type IN ('in','out','adjustment')),
  quantity NUMERIC(12,2) NOT NULL,
  reason TEXT NOT NULL,
  recorded_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS expenses (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  branch_id UUID REFERENCES branches(id),
  booking_id UUID REFERENCES bookings(id),
  supplier_id UUID REFERENCES suppliers(id),
  expense_number TEXT NOT NULL,
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  expense_date DATE NOT NULL DEFAULT CURRENT_DATE,
  payment_method TEXT NOT NULL,
  recorded_by TEXT NOT NULL,
  UNIQUE (tenant_id, expense_number)
);

CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  category TEXT NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  actor_name TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 9. تفعيل Row Level Security (RLS) لعزل المؤسسات
ALTER TABLE branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE halls ENABLE ROW LEVEL SECURITY;
ALTER TABLE hall_layout_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE packages ENABLE ROW LEVEL SECURITY;
ALTER TABLE services ENABLE ROW LEVEL SECURITY;
ALTER TABLE bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE booking_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE contracts ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE refunds ENABLE ROW LEVEL SECURITY;
ALTER TABLE guarantees ENABLE ROW LEVEL SECURITY;
ALTER TABLE guarantee_settlements ENABLE ROW LEVEL SECURITY;
ALTER TABLE hall_inspections ENABLE ROW LEVEL SECURITY;
ALTER TABLE damages ENABLE ROW LEVEL SECURITY;
ALTER TABLE employees ENABLE ROW LEVEL SECURITY;
ALTER TABLE tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

-- سياسة عزل عامة: لا يمكن قراءة أو تعديل أي سجل إلا إذا كان المستخدم عضواً نشطاً في المؤسسة نفسها
CREATE OR REPLACE FUNCTION is_tenant_member(target_tenant UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER AS $$
  SELECT EXISTS (
    SELECT 1 FROM tenant_members tm
    WHERE tm.tenant_id = target_tenant
      AND tm.user_id = auth.uid()
      AND tm.is_active = true
  );
$$;

DO $$
DECLARE tbl TEXT;
BEGIN
  FOR tbl IN
    SELECT unnest(ARRAY[
      'branches','halls','hall_layout_options','customers','packages','services',
      'bookings','booking_items','contracts','payments','refunds','guarantees',
      'guarantee_settlements','hall_inspections','damages','employees','tasks',
      'suppliers','inventory_items','inventory_movements','expenses','notifications','audit_logs'
    ])
  LOOP
    EXECUTE format(
      'CREATE POLICY tenant_isolation_%I ON %I USING (is_tenant_member(tenant_id)) WITH CHECK (is_tenant_member(tenant_id));',
      tbl, tbl
    );
  END LOOP;
END $$;
