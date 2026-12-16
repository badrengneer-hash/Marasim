import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Building2,
  CalendarDays,
  ClipboardList,
  CreditCard,
  LayoutDashboard,
  Menu,
  RefreshCw,
  ShieldCheck,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import { BookingsModule } from './components/BookingsModule.tsx';
import { BranchesHallsView } from './components/BranchesHallsView.tsx';
import { CalendarView } from './components/CalendarView.tsx';
import { CustomerPortalView } from './components/CustomerPortalView.tsx';
import { DashboardView } from './components/DashboardView.tsx';
import { FinancialsContractsView } from './components/FinancialsContractsView.tsx';
import { GuaranteesInspectionsView } from './components/GuaranteesInspectionsView.tsx';
import { OperationsView } from './components/OperationsView.tsx';
import { PlatformAdminView } from './components/PlatformAdminView.tsx';
import { PWAInstallButton } from './components/PWAInstallButton.tsx';
import { ReportsSettingsView } from './components/ReportsSettingsView.tsx';
import { useOnlineStatus } from './hooks/useOnlineStatus.ts';
import { apiRequest, type ActorSession } from './lib/apiClient.ts';
import { ROLE_LABEL } from './lib/formatters.ts';
import {
  cacheWorkspaceSnapshot,
  clearSyncedOutbox,
  getCachedWorkspaceSnapshot,
  getPendingOutbox,
} from './lib/offlineDb.ts';
import type { RoleCode, TenantWorkspaceSnapshot } from './types/marasim.ts';

type ProductMode = 'tenant' | 'customer' | 'platform';
type TenantTab =
  | 'dashboard'
  | 'bookings'
  | 'calendar'
  | 'halls'
  | 'financials'
  | 'guarantees'
  | 'operations'
  | 'reports';

interface PublicTenantSummary {
  id: string;
  name: string;
  tradeName: string;
  city: string;
  currency: string;
  status: string;
}

export default function App() {
  const isOnline = useOnlineStatus();
  const [productMode, setProductMode] = useState<ProductMode>('tenant');
  const [activeTab, setActiveTab] = useState<TenantTab>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [session, setSession] = useState<ActorSession>({
    tenantId: 'tenant-saeed',
    role: 'owner',
    actorName: 'أحمد صالح الحداد',
  });

  const [publicTenants, setPublicTenants] = useState<PublicTenantSummary[]>([]);
  const [workspace, setWorkspace] = useState<TenantWorkspaceSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedBranchId, setSelectedBranchId] = useState<string>('all');
  const [showNewBookingModal, setShowNewBookingModal] = useState(false);
  const [activeBookingId, setActiveBookingId] = useState<string | null>(null);
  const [pendingOutboxCount, setPendingOutboxCount] = useState(0);

  const refreshOutboxCount = useCallback(async () => {
    const ops = await getPendingOutbox(session.tenantId);
    setPendingOutboxCount(ops.length);
  }, [session.tenantId]);

  const loadWorkspace = useCallback(async () => {
    setError(null);
    try {
      const [tenantsRes, ws] = await Promise.all([
        fetch('/api/tenants/public').then((r) => r.json()),
        apiRequest<TenantWorkspaceSnapshot>('/api/workspace', session),
      ]);
      if (Array.isArray(tenantsRes?.tenants)) {
        setPublicTenants(tenantsRes.tenants);
      }
      setWorkspace(ws);
      await cacheWorkspaceSnapshot(ws);
    } catch (err) {
      const cached = await getCachedWorkspaceSnapshot(session.tenantId);
      if (cached) {
        setWorkspace(cached);
      } else {
        setError(err instanceof Error ? err.message : 'تعذر تحميل بيانات المؤسسة');
      }
    } finally {
      setLoading(false);
    }
  }, [session]);

  const syncPendingOutbox = useCallback(async () => {
    if (!isOnline) return;
    const pending = await getPendingOutbox(session.tenantId);
    if (pending.length === 0) return;
    try {
      const res = await apiRequest<{ results: Array<{ operationId: string; status: string }> }>(
        '/api/sync/batch',
        session,
        {
          method: 'POST',
          body: JSON.stringify({ operations: pending }),
        },
      );
      const doneIds = res.results
        .filter((r) => r.status === 'applied' || r.status === 'skipped')
        .map((r) => r.operationId);
      await clearSyncedOutbox(doneIds);
      await refreshOutboxCount();
      await loadWorkspace();
    } catch {
      // retry next online transition
    }
  }, [isOnline, session, refreshOutboxCount, loadWorkspace]);

  useEffect(() => {
    setLoading(true);
    setSelectedBranchId('all');
    void loadWorkspace();
    void refreshOutboxCount();
  }, [loadWorkspace, refreshOutboxCount]);

  useEffect(() => {
    if (isOnline) {
      void syncPendingOutbox();
    }
  }, [isOnline, syncPendingOutbox]);

  const handleSwitchRole = (role: RoleCode) => {
    const matchingEmp = workspace?.employees.find((e) => e.roleCode === role);
    setSession((prev) => ({
      ...prev,
      role,
      actorName: matchingEmp?.name || ROLE_LABEL[role],
    }));
  };

  const handleSwitchTenant = (tenantId: string) => {
    setSession((prev) => ({ ...prev, tenantId }));
    setProductMode('tenant');
    setActiveTab('dashboard');
    setActiveBookingId(null);
  };

  const navItems: Array<{ id: TenantTab; label: string; icon: React.ReactNode }> = [
    { id: 'dashboard', label: 'لوحة التحكم', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'bookings', label: 'الحجوزات', icon: <ClipboardList className="w-4 h-4" /> },
    { id: 'calendar', label: 'التقويم', icon: <CalendarDays className="w-4 h-4" /> },
    { id: 'halls', label: 'الفروع والقاعات', icon: <Building2 className="w-4 h-4" /> },
    { id: 'financials', label: 'المالية والعقود', icon: <CreditCard className="w-4 h-4" /> },
    { id: 'guarantees', label: 'الضمانات والفحص', icon: <ShieldCheck className="w-4 h-4" /> },
    { id: 'operations', label: 'المهام والمخزون', icon: <Users className="w-4 h-4" /> },
    { id: 'reports', label: 'التقارير والإعدادات', icon: <BarChart3 className="w-4 h-4" /> },
  ];

  const currentTabTitle =
    productMode === 'customer'
      ? 'بوابة العميل'
      : productMode === 'platform'
        ? 'إدارة منصة مراسيم'
        : navItems.find((i) => i.id === activeTab)?.label || 'لوحة التحكم';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Sidebar */}
      <aside
        className={`no-print fixed inset-y-0 right-0 z-40 w-[264px] border-l border-slate-200 bg-white flex flex-col justify-between transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        <div className="p-5 space-y-6 overflow-y-auto">
          {/* Brand */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-teal-700 text-white flex items-center justify-center font-bold text-sm">
                م
              </div>
              <span className="font-display text-lg font-bold text-slate-900 whitespace-nowrap">
                منصة مراسيم
              </span>
            </div>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="lg:hidden p-1 text-slate-400 hover:text-slate-700"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Product Switcher (3 Interconnected Products) */}
          <div className="space-y-1.5">
            <p className="text-[11px] font-medium text-slate-400 px-1">نطاق العمل</p>
            <div className="grid grid-cols-1 gap-1 bg-slate-100 p-1 rounded-lg">
              {[
                { id: 'tenant', label: 'لوحة إدارة المنشأة' },
                { id: 'customer', label: 'بوابة العميل' },
                { id: 'platform', label: 'إدارة منصة مراسيم' },
              ].map((prod) => (
                <button
                  key={prod.id}
                  type="button"
                  onClick={() => {
                    setProductMode(prod.id as ProductMode);
                    setMobileMenuOpen(false);
                  }}
                  className={`px-3 py-1.5 text-right text-xs font-medium rounded-md transition-colors ${
                    productMode === prod.id
                      ? 'bg-white text-teal-800 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {prod.label}
                </button>
              ))}
            </div>
          </div>

          {/* Navigation Links (Tenant Workspace) */}
          {productMode === 'tenant' && (
            <nav className="space-y-1">
              {navItems.map((item) => {
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-teal-50 text-teal-900 font-semibold'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <span className={active ? 'text-teal-700' : 'text-slate-400'}>{item.icon}</span>
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          )}
        </div>

        {/* Active Tenant & Role Context Switcher */}
        <div className="border-t border-slate-200 p-4 space-y-3 bg-slate-50/70 text-xs">
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">المؤسسة النشطة (عزل البيانات)</label>
            <select
              value={session.tenantId}
              onChange={(e) => handleSwitchTenant(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900"
            >
              {publicTenants.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.tradeName} ({t.city})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">الدور الوظيفي (RBAC)</label>
            <select
              value={session.role}
              onChange={(e) => handleSwitchRole(e.target.value as RoleCode)}
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900"
            >
              {(
                [
                  'owner',
                  'branch_manager',
                  'booking_agent',
                  'accountant',
                  'hall_supervisor',
                  'receptionist',
                  'setup_staff',
                  'customer',
                  'super_admin',
                ] as RoleCode[]
              ).map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABEL[r]}
                </option>
              ))}
            </select>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean 3-Zone Top Header */}
        <header className="no-print sticky top-0 z-30 border-b border-slate-200 bg-white px-4 sm:px-8 py-3.5 flex items-center justify-between gap-4">
          {/* Zone 1: Mobile toggle + Breadcrumb / Page Title */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden rounded-lg border border-slate-200 p-2 text-slate-600"
              aria-label="فتح القائمة"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 text-sm truncate">
              <span className="font-semibold text-slate-900 truncate">
                {workspace?.tenant.tradeName || 'مراسيم'}
              </span>
              <span className="text-slate-300" aria-hidden="true">/</span>
              <span className="text-slate-600 truncate">{currentTabTitle}</span>
            </div>
          </div>

          {/* Zone 2: Branch Filter (when in tenant mode) */}
          <div className="hidden md:flex items-center gap-4">
            {productMode === 'tenant' && workspace && (
              <select
                value={selectedBranchId}
                onChange={(e) => setSelectedBranchId(e.target.value)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-700"
              >
                <option value="all">كل الفروع ({workspace.branches.length})</option>
                {workspace.branches.map((br) => (
                  <option key={br.id} value={br.id}>
                    {br.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Zone 3: PWA Install + Primary Action */}
          <div className="flex items-center gap-2.5 shrink-0">
            {pendingOutboxCount > 0 && isOnline && (
              <button
                type="button"
                onClick={syncPendingOutbox}
                className="flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-900"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>مزامنة ({pendingOutboxCount})</span>
              </button>
            )}
            <PWAInstallButton />
            {productMode === 'tenant' && (
              <button
                type="button"
                onClick={() => {
                  setActiveTab('bookings');
                  setShowNewBookingModal(true);
                }}
                className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0"
              >
                + حجز جديد
              </button>
            )}
          </div>
        </header>

        {/* Offline Connectivity Banner */}
        {!isOnline && (
          <div className="no-print bg-amber-600 text-white px-4 sm:px-8 py-2 text-xs flex items-center justify-between">
            <div className="flex items-center gap-2">
              <WifiOff className="w-4 h-4 shrink-0" />
              <span>
                أنت تعمل حالياً دون اتصال بالإنترنت — يتم عرض البيانات المحفوظة في IndexedDB وحفظ ملاحظات الفحص والمهام للمزامنة لاحقاً.
              </span>
            </div>
            {pendingOutboxCount > 0 && (
              <span className="font-mono-nums">قيد الانتظار: {pendingOutboxCount}</span>
            )}
          </div>
        )}

        {/* Viewport Content */}
        <main className="flex-1 p-4 sm:p-8 max-w-[1440px] w-full mx-auto">
          {error && (
            <div className="mb-6 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
              {error}
            </div>
          )}

          {loading && !workspace ? (
            <div className="space-y-4">
              <div className="h-44 rounded-xl bg-slate-200/70 animate-pulse" />
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-24 rounded-xl bg-slate-200/70 animate-pulse" />
                ))}
              </div>
            </div>
          ) : productMode === 'platform' ? (
            <PlatformAdminView session={session} onSwitchTenant={handleSwitchTenant} />
          ) : workspace ? (
            productMode === 'customer' ? (
              <CustomerPortalView
                workspace={workspace}
                session={session}
                onRefresh={loadWorkspace}
              />
            ) : (
              <>
                {activeTab === 'dashboard' && (
                  <DashboardView
                    workspace={workspace}
                    selectedBranchId={selectedBranchId}
                    onNavigate={(tab) => setActiveTab(tab as TenantTab)}
                    onOpenNewBooking={() => {
                      setActiveTab('bookings');
                      setShowNewBookingModal(true);
                    }}
                    onSelectBooking={(bookingId) => {
                      setActiveBookingId(bookingId);
                      setActiveTab('bookings');
                    }}
                  />
                )}
                {activeTab === 'bookings' && (
                  <BookingsModule
                    workspace={workspace}
                    session={session}
                    selectedBranchId={selectedBranchId}
                    showNewModal={showNewBookingModal}
                    onCloseNewModal={() => setShowNewBookingModal(false)}
                    onOpenNewModal={() => setShowNewBookingModal(true)}
                    activeBookingId={activeBookingId}
                    onSelectBooking={setActiveBookingId}
                    onRefresh={loadWorkspace}
                  />
                )}
                {activeTab === 'calendar' && (
                  <CalendarView
                    workspace={workspace}
                    selectedBranchId={selectedBranchId}
                    onSelectBooking={(id) => {
                      setActiveBookingId(id);
                      setActiveTab('bookings');
                    }}
                    onOpenNewBooking={() => {
                      setActiveTab('bookings');
                      setShowNewBookingModal(true);
                    }}
                  />
                )}
                {activeTab === 'halls' && (
                  <BranchesHallsView
                    workspace={workspace}
                    session={session}
                    onRefresh={loadWorkspace}
                  />
                )}
                {activeTab === 'financials' && (
                  <FinancialsContractsView
                    workspace={workspace}
                    session={session}
                    onRefresh={loadWorkspace}
                  />
                )}
                {activeTab === 'guarantees' && (
                  <GuaranteesInspectionsView
                    workspace={workspace}
                    session={session}
                    isOnline={isOnline}
                    onRefresh={loadWorkspace}
                    onOutboxUpdated={refreshOutboxCount}
                  />
                )}
                {activeTab === 'operations' && (
                  <OperationsView
                    workspace={workspace}
                    session={session}
                    isOnline={isOnline}
                    onRefresh={loadWorkspace}
                    onOutboxUpdated={refreshOutboxCount}
                  />
                )}
                {activeTab === 'reports' && (
                  <ReportsSettingsView
                    workspace={workspace}
                    session={session}
                    onRefresh={loadWorkspace}
                  />
                )}
              </>
            )
          ) : null}
        </main>
      </div>
    </div>
  );
}
