import React from 'react';
import {
  ArrowUpLeft,
  Building2,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import { computeBookingFinancials } from '../lib/metrics.ts';
import {
  BOOKING_STATUS_COLOR,
  BOOKING_STATUS_LABEL,
  formatDateAr,
  formatMoney,
  formatTimeAr,
  GUARANTEE_STATUS_LABEL,
  LAYOUT_LABEL,
} from '../lib/formatters.ts';
import type { TenantWorkspaceSnapshot } from '../types/marasim.ts';

interface DashboardViewProps {
  workspace: TenantWorkspaceSnapshot;
  selectedBranchId: string;
  onNavigate: (tab: string) => void;
  onOpenNewBooking: () => void;
  onSelectBooking: (bookingId: string) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  workspace,
  selectedBranchId,
  onNavigate,
  onOpenNewBooking,
  onSelectBooking,
}) => {
  const { tenant, halls, bookings, payments, refunds, expenses, guarantees, tasks, notifications } =
    workspace;
  const currency = tenant.currency;

  const filteredHalls =
    selectedBranchId === 'all'
      ? halls.filter((h) => h.status !== 'archived')
      : halls.filter((h) => h.branchId === selectedBranchId && h.status !== 'archived');

  const filteredBookings =
    selectedBranchId === 'all'
      ? bookings
      : bookings.filter((b) => b.branchId === selectedBranchId);

  const todayStr = new Date().toISOString().slice(0, 10);
  const weekAhead = new Date(Date.now() + 7 * 86400 * 1000).toISOString();

  const todayBookings = filteredBookings.filter(
    (b) => b.startAt.slice(0, 10) === todayStr && b.status !== 'cancelled',
  );
  const weekBookings = filteredBookings.filter(
    (b) => b.startAt >= todayStr && b.startAt <= weekAhead && b.status !== 'cancelled',
  );
  const upcomingBookings = filteredBookings.filter(
    (b) => b.startAt.slice(0, 10) >= todayStr && ['confirmed', 'tentative', 'in_progress'].includes(b.status),
  );
  const cancelledCount = filteredBookings.filter((b) => b.status === 'cancelled').length;

  const collectedRevenue = filteredBookings.reduce((sum, b) => {
    const fin = computeBookingFinancials(b, payments, refunds);
    return sum + fin.netPaid;
  }, 0);

  const remainingReceivables = filteredBookings
    .filter((b) => b.status !== 'cancelled' && b.status !== 'expired')
    .reduce((sum, b) => {
      const fin = computeBookingFinancials(b, payments, refunds);
      return sum + fin.remaining;
    }, 0);

  const totalExpenses = expenses
    .filter((e) => selectedBranchId === 'all' || !e.branchId || e.branchId === selectedBranchId)
    .reduce((s, e) => s + e.amount, 0);

  const heldGuarantees = guarantees.filter((g) => ['held', 'inspecting'].includes(g.status));
  const heldGuaranteesValue = heldGuarantees.reduce((s, g) => s + g.estimatedValue, 0);

  const availableHallsCount = filteredHalls.filter(
    (h) =>
      h.status === 'operational' &&
      !todayBookings.some((b) => b.hallId === h.id && b.status !== 'cancelled'),
  ).length;

  const overdueBookings = filteredBookings.filter((b) => {
    if (b.status === 'cancelled' || b.status === 'expired') return false;
    const fin = computeBookingFinancials(b, payments, refunds);
    return fin.remaining > 0 && b.startAt.slice(0, 10) <= todayStr;
  });

  const kpis = [
    { label: 'إجمالي القاعات', value: String(filteredHalls.length), sub: `${availableHallsCount} متاحة اليوم` },
    { label: 'حجوزات اليوم', value: String(todayBookings.length), sub: 'مناسبات مجدولة اليوم' },
    { label: 'حجوزات الأسبوع', value: String(weekBookings.length), sub: `${upcomingBookings.length} قادمة إجمالاً` },
    { label: 'الحجوزات الملغاة', value: String(cancelledCount), sub: 'ضمن السجل التاريخي' },
    { label: 'الإيرادات المحصلة', value: formatMoney(collectedRevenue, currency), sub: 'صافي الدفعات بعد الاسترداد' },
    { label: 'المبالغ المتبقية', value: formatMoney(remainingReceivables, currency), sub: 'مستحقات على الحجوزات' },
    { label: 'إجمالي المصروفات', value: formatMoney(totalExpenses, currency), sub: `صافي تشغيلي: ${formatMoney(collectedRevenue - totalExpenses, currency)}` },
    { label: 'الضمانات المحتفظ بها', value: `${heldGuarantees.length} عهدة`, sub: `${formatMoney(heldGuaranteesValue, currency)} (مستقلة عن الإيراد)` },
  ];

  return (
    <div className="space-y-8">
      {/* Architectural Overview Hero */}
      <section className="relative overflow-hidden rounded-xl border border-slate-200 bg-slate-900">
        <img
          src="/src/assets/images/marasim_hero_hall_1797448509484.jpg"
          alt={tenant.tradeName}
          referrerPolicy="no-referrer"
          className="h-56 w-full object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-l from-slate-950/90 via-slate-900/75 to-slate-900/40" />
        <div className="absolute inset-0 flex flex-col justify-between p-6 md:p-8 text-white">
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-300">
            <span>{tenant.name}</span>
            <span aria-hidden="true">·</span>
            <span>{tenant.city}</span>
            <span aria-hidden="true">·</span>
            <span>العملة: {currency}</span>
          </div>
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl md:text-3xl font-bold tracking-tight text-white">
                {tenant.tradeName}
              </h2>
              <p className="mt-1.5 max-w-2xl text-sm text-slate-200">
                متابعة دورة المناسبة كاملة من الاستفسار ومنع تضارب القاعات حتى العقود، التحصيل المالي، استلام الضمانات، الفحص وإغلاق الحساب.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={onOpenNewBooking}
                className="rounded-lg bg-teal-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-teal-500 transition-colors whitespace-nowrap"
              >
                + حجز جديد
              </button>
              <button
                type="button"
                onClick={() => onNavigate('calendar')}
                className="rounded-lg border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-medium text-white hover:bg-white/20 transition-colors whitespace-nowrap"
              >
                عرض التقويم
              </button>
              <button
                type="button"
                onClick={() => onNavigate('guarantees')}
                className="rounded-lg border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-medium text-white hover:bg-white/20 transition-colors whitespace-nowrap"
              >
                الضمانات والعهد
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 8-Card Clean KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((kpi) => (
          <div key={kpi.label} className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-medium text-slate-500">{kpi.label}</p>
            <p className="mt-2 text-2xl font-bold text-slate-900 font-mono-nums">{kpi.value}</p>
            <p className="mt-1.5 text-xs text-slate-500">{kpi.sub}</p>
          </div>
        ))}
      </section>

      {/* Main Workspace Grid: Today's Events + Latest Bookings & Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Today's Events & Latest Bookings (2 cols) */}
        <div className="lg:col-span-2 space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">مناسبات اليوم والحجوزات القادمة</h3>
                <p className="text-xs text-slate-500 mt-0.5">اضغط على أي مناسبة لفتح ملف المناسبة الموحد</p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('bookings')}
                className="flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-800 whitespace-nowrap"
              >
                <span>كافة الحجوزات</span>
                <ArrowUpLeft className="w-3.5 h-3.5" />
              </button>
            </div>

            {filteredBookings.length === 0 ? (
              <div className="p-10 text-center">
                <p className="text-sm text-slate-500">لا توجد حجوزات مسجلة في هذا الفرع بعد.</p>
                <button
                  type="button"
                  onClick={onOpenNewBooking}
                  className="mt-4 rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800"
                >
                  إنشاء أول حجز
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {filteredBookings.slice(0, 5).map((bk) => {
                  const hall = halls.find((h) => h.id === bk.hallId);
                  const customer = workspace.customers.find((c) => c.id === bk.customerId);
                  const fin = computeBookingFinancials(bk, payments, refunds);
                  return (
                    <button
                      key={bk.id}
                      type="button"
                      onClick={() => onSelectBooking(bk.id)}
                      className="w-full text-right px-6 py-4 hover:bg-slate-50 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-slate-900">{bk.eventName}</span>
                          <span className="text-xs text-slate-400 font-mono-nums">{bk.bookingNumber}</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span>{hall?.name || 'قاعة'}</span>
                          <span aria-hidden="true">·</span>
                          <span>{customer?.name || 'عميل'}</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatDateAr(bk.startAt)}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {formatTimeAr(bk.startAt)} - {formatTimeAr(bk.endAt)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{LAYOUT_LABEL[bk.selectedLayout]}</span>
                        </div>
                      </div>
                      <div className="flex sm:flex-col items-center sm:items-end justify-between gap-1 shrink-0">
                        <span className={`text-xs font-semibold ${BOOKING_STATUS_COLOR[bk.status]}`}>
                          {BOOKING_STATUS_LABEL[bk.status]}
                        </span>
                        <span className="text-xs text-slate-600 font-mono-nums">
                          متبقي: {formatMoney(fin.remaining, currency)}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Quick Actions & Overdue Receivables */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <h3 className="text-sm font-semibold text-slate-900">إجراءات سريعة</h3>
              <div className="mt-4 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={onOpenNewBooking}
                  className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 text-right"
                >
                  <CalendarDays className="w-4 h-4 text-teal-700 shrink-0" />
                  <span>حجز جديد</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('financials')}
                  className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 text-right"
                >
                  <CreditCard className="w-4 h-4 text-teal-700 shrink-0" />
                  <span>تسجيل دفعة</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('guarantees')}
                  className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 text-right"
                >
                  <ShieldCheck className="w-4 h-4 text-amber-700 shrink-0" />
                  <span>استلام ضمان</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('reports')}
                  className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 text-right"
                >
                  <TrendingUp className="w-4 h-4 text-teal-700 shrink-0" />
                  <span>التقارير المالية</span>
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900">الدفعات المتأخرة والمستحقة</h3>
                <span className="text-xs text-slate-500 font-mono-nums">{overdueBookings.length}</span>
              </div>
              {overdueBookings.length === 0 ? (
                <p className="mt-4 text-xs text-slate-500">لا توجد دفعات متأخرة مستحقة حتى الآن.</p>
              ) : (
                <div className="mt-3 divide-y divide-slate-100">
                  {overdueBookings.slice(0, 3).map((ob) => {
                    const fin = computeBookingFinancials(ob, payments, refunds);
                    return (
                      <button
                        key={ob.id}
                        type="button"
                        onClick={() => onSelectBooking(ob.id)}
                        className="w-full py-2.5 flex items-center justify-between text-right hover:bg-slate-50"
                      >
                        <div>
                          <p className="text-xs font-medium text-slate-800">{ob.eventName}</p>
                          <p className="text-[11px] text-slate-500 font-mono-nums">{ob.bookingNumber}</p>
                        </div>
                        <span className="text-xs font-semibold text-rose-700 font-mono-nums">
                          {formatMoney(fin.remaining, currency)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Tasks, Guarantees & Alerts */}
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <ClipboardList className="w-4 h-4 text-teal-700" />
                <h3 className="text-sm font-semibold text-slate-900">المهام التشغيلية</h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('operations')}
                className="text-xs text-teal-700 hover:text-teal-800"
              >
                الكل
              </button>
            </div>
            <div className="mt-3 divide-y divide-slate-100">
              {tasks.slice(0, 4).map((t) => (
                <div key={t.id} className="py-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-medium text-slate-800">{t.title}</p>
                    {t.status === 'completed' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    ) : (
                      <span className="text-[11px] font-medium text-amber-700 shrink-0">قيد المتابعة</span>
                    )}
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500">
                    {t.assigneeName} · {formatDateAr(t.dueAt)}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-amber-700" />
                <h3 className="text-sm font-semibold text-slate-900">حالة الضمانات النشطة</h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('guarantees')}
                className="text-xs text-teal-700 hover:text-teal-800"
              >
                إدارة
              </button>
            </div>
            <div className="mt-3 divide-y divide-slate-100">
              {guarantees.slice(0, 3).map((g) => (
                <div key={g.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-medium text-slate-800 font-mono-nums">{g.guaranteeNumber}</p>
                    <p className="text-[11px] text-slate-500 truncate max-w-[170px]">{g.description}</p>
                  </div>
                  <span className="text-[11px] font-semibold text-slate-700 shrink-0">
                    {GUARANTEE_STATUS_LABEL[g.status]}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <Building2 className="w-4 h-4 text-slate-600" />
              <h3 className="text-sm font-semibold text-slate-900">التنبيهات الداخلية</h3>
            </div>
            <div className="mt-3 divide-y divide-slate-100">
              {notifications.slice(0, 3).map((n) => (
                <div key={n.id} className="py-2.5">
                  <p className="text-xs font-semibold text-slate-800">{n.title}</p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">{n.body}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
