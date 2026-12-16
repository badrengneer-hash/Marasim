import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  Plus,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import { apiRequest, type ActorSession } from '../lib/apiClient.ts';
import {
  BOOKING_STATUS_COLOR,
  BOOKING_STATUS_LABEL,
  formatDateAr,
  formatDateTimeAr,
  formatMoney,
  formatTimeAr,
  GUARANTEE_STATUS_LABEL,
  GUARANTEE_TYPE_LABEL,
  LAYOUT_LABEL,
} from '../lib/formatters.ts';
import { computeBookingFinancials } from '../lib/metrics.ts';
import type {
  Booking,
  BookingStatus,
  LayoutType,
  TenantWorkspaceSnapshot,
} from '../types/marasim.ts';

interface BookingsModuleProps {
  workspace: TenantWorkspaceSnapshot;
  session: ActorSession;
  selectedBranchId: string;
  showNewModal: boolean;
  onCloseNewModal: () => void;
  onOpenNewModal: () => void;
  activeBookingId: string | null;
  onSelectBooking: (id: string | null) => void;
  onRefresh: () => Promise<void>;
}

export const BookingsModule: React.FC<BookingsModuleProps> = ({
  workspace,
  session,
  selectedBranchId,
  showNewModal,
  onCloseNewModal,
  onOpenNewModal,
  activeBookingId,
  onSelectBooking,
  onRefresh,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  const currency = workspace.tenant.currency;

  const filteredBookings = useMemo(() => {
    return workspace.bookings.filter((b) => {
      if (selectedBranchId !== 'all' && b.branchId !== selectedBranchId) return false;
      if (statusFilter !== 'all' && b.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const customer = workspace.customers.find((c) => c.id === b.customerId);
        const hall = workspace.halls.find((h) => h.id === b.hallId);
        return (
          b.bookingNumber.toLowerCase().includes(q) ||
          b.eventName.toLowerCase().includes(q) ||
          (customer?.name || '').toLowerCase().includes(q) ||
          (customer?.phone || '').includes(q) ||
          (hall?.name || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [workspace, selectedBranchId, statusFilter, search]);

  const activeBooking = useMemo(
    () => workspace.bookings.find((b) => b.id === activeBookingId) ?? null,
    [workspace.bookings, activeBookingId],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">إدارة الحجوزات</h2>
          <p className="text-xs text-slate-500 mt-1">
            منع تضارب القاعات التلقائي، حفظ نسخة الأسعار، وتتبع حالة العربون والمتبقي
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenNewModal}
          className="flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>حجز جديد</span>
        </button>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ابحث برقم الحجز، اسم العميل، الهاتف، أو القاعة..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 pr-9 pl-3 py-2 text-xs text-slate-900 focus:border-teal-600 focus:bg-white focus:outline-none"
          />
        </div>
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
          {[
            { id: 'all', label: 'الكل' },
            { id: 'confirmed', label: 'مؤكد' },
            { id: 'tentative', label: 'مبدئي' },
            { id: 'in_progress', label: 'جاري' },
            { id: 'completed', label: 'مكتمل' },
            { id: 'cancelled', label: 'ملغى' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                statusFilter === tab.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Bookings Table */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-3 font-semibold">رقم الحجز</th>
                <th className="px-4 py-3 font-semibold">المناسبة والعميل</th>
                <th className="px-4 py-3 font-semibold">القاعة والفرش</th>
                <th className="px-4 py-3 font-semibold">التاريخ والوقت</th>
                <th className="px-4 py-3 font-semibold">الإجمالي</th>
                <th className="px-4 py-3 font-semibold">المدفوع</th>
                <th className="px-4 py-3 font-semibold">المتبقي</th>
                <th className="px-4 py-3 font-semibold">الحالة</th>
                <th className="px-4 py-3 font-semibold">ملف المناسبة</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredBookings.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-12 text-center text-slate-500">
                    لا توجد حجوزات مطابقة للتصفية الحالية.
                  </td>
                </tr>
              ) : (
                filteredBookings.map((b) => {
                  const customer = workspace.customers.find((c) => c.id === b.customerId);
                  const hall = workspace.halls.find((h) => h.id === b.hallId);
                  const fin = computeBookingFinancials(b, workspace.payments, workspace.refunds);
                  return (
                    <tr key={b.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-4 py-3.5 font-mono-nums font-medium text-slate-900 whitespace-nowrap">
                        {b.bookingNumber}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="font-semibold text-slate-900">{b.eventName}</div>
                        <div className="text-slate-500 mt-0.5">
                          {customer?.name || 'عميل'} · <span className="font-mono-nums">{customer?.phone}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="text-slate-800 font-medium">{hall?.name}</div>
                        <div className="text-slate-500 mt-0.5">{LAYOUT_LABEL[b.selectedLayout]}</div>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <div className="text-slate-800">{formatDateAr(b.startAt)}</div>
                        <div className="text-slate-500 font-mono-nums mt-0.5">
                          {formatTimeAr(b.startAt)} - {formatTimeAr(b.endAt)}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 font-mono-nums font-medium text-slate-900 whitespace-nowrap">
                        {formatMoney(b.totalAmount, currency)}
                      </td>
                      <td className="px-4 py-3.5 font-mono-nums text-emerald-700 whitespace-nowrap">
                        {formatMoney(fin.netPaid, currency)}
                      </td>
                      <td className="px-4 py-3.5 font-mono-nums text-rose-700 whitespace-nowrap">
                        {formatMoney(fin.remaining, currency)}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span className={`font-semibold ${BOOKING_STATUS_COLOR[b.status]}`}>
                          {BOOKING_STATUS_LABEL[b.status]}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onSelectBooking(b.id)}
                          className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                        >
                          فتح الملف
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Booking Modal */}
      {showNewModal && (
        <NewBookingModal
          workspace={workspace}
          session={session}
          onClose={onCloseNewModal}
          onCreated={async (bookingId) => {
            await onRefresh();
            onCloseNewModal();
            onSelectBooking(bookingId);
          }}
        />
      )}

      {/* Unified Event File Modal */}
      {activeBooking && (
        <EventFileModal
          workspace={workspace}
          session={session}
          booking={activeBooking}
          onClose={() => onSelectBooking(null)}
          onRefresh={onRefresh}
        />
      )}
    </div>
  );
};

interface NewBookingModalProps {
  workspace: TenantWorkspaceSnapshot;
  session: ActorSession;
  onClose: () => void;
  onCreated: (bookingId: string) => Promise<void>;
}

const NewBookingModal: React.FC<NewBookingModalProps> = ({
  workspace,
  session,
  onClose,
  onCreated,
}) => {
  const operationalHalls = workspace.halls.filter((h) => h.status === 'operational');
  const [customerMode, setCustomerMode] = useState<'existing' | 'new'>('existing');
  const [customerId, setCustomerId] = useState(workspace.customers[0]?.id || '');
  const [newCustomer, setNewCustomer] = useState({
    name: '',
    phone: '',
    altPhone: '',
    address: '',
    notes: '',
  });

  const [hallId, setHallId] = useState(operationalHalls[0]?.id || '');
  const selectedHall = operationalHalls.find((h) => h.id === hallId) || operationalHalls[0];

  const [eventType, setEventType] = useState('زفاف رجال');
  const [eventName, setEventName] = useState('');
  const defaultDate = new Date(Date.now() + 3 * 86400 * 1000).toISOString().slice(0, 10);
  const [date, setDate] = useState(defaultDate);
  const [startTime, setStartTime] = useState('15:00');
  const [endTime, setEndTime] = useState('21:00');
  const [expectedGuests, setExpectedGuests] = useState(300);

  const [selectedLayout, setSelectedLayout] = useState<LayoutType>(
    selectedHall?.layout.defaultLayout || 'chairs',
  );
  const [packageId, setPackageId] = useState<string>('');
  const [selectedAddons, setSelectedAddons] = useState<Record<string, number>>({});
  const [discountAmount, setDiscountAmount] = useState(0);
  const [additionalFees, setAdditionalFees] = useState(0);
  const [depositRequired, setDepositRequired] = useState(150000);
  const [notes, setNotes] = useState('');

  const [availabilityStatus, setAvailabilityStatus] = useState<{
    checked: boolean;
    available: boolean;
    message: string;
  }>({ checked: false, available: false, message: '' });

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Enforce Hall Layout Rules automatically when hall changes (SRS 9.6)
  useEffect(() => {
    if (!selectedHall) return;
    if (selectedHall.layout.supportsChairs && !selectedHall.layout.supportsMajlis) {
      setSelectedLayout('chairs');
    } else if (!selectedHall.layout.supportsChairs && selectedHall.layout.supportsMajlis) {
      setSelectedLayout('majlis');
    } else {
      setSelectedLayout(selectedHall.layout.defaultLayout);
    }
    setAvailabilityStatus({ checked: false, available: false, message: '' });
  }, [hallId, selectedHall]);

  const startAt = `${date}T${startTime}:00`;
  const endAt = `${date}T${endTime}:00`;

  const selectedPkg = workspace.packages.find((p) => p.id === packageId);
  const addonsTotal = workspace.services.reduce((sum, srv) => {
    const qty = selectedAddons[srv.id] || 0;
    return sum + srv.price * qty;
  }, 0);
  const basePrice = selectedHall?.basePrice || 0;
  const totalAmount = Math.max(
    0,
    basePrice + (selectedPkg?.price || 0) + addonsTotal + additionalFees - discountAmount,
  );

  const handleCheckAvailability = async () => {
    setError(null);
    try {
      const res = await apiRequest<{ available: boolean; reason?: string }>(
        '/api/availability/check',
        session,
        {
          method: 'POST',
          body: JSON.stringify({ hallId, startAt, endAt }),
        },
      );
      setAvailabilityStatus({
        checked: true,
        available: res.available,
        message: res.available
          ? 'القاعة متاحة بالكامل في هذا الموعد (شاملة أوقات التجهيز والتنظيف).'
          : res.reason || 'القاعة محجوزة في هذا الوقت.',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر التحقق من التوفر');
    }
  };

  const handleSubmit = async (targetStatus: 'tentative' | 'confirmed') => {
    setError(null);
    setSubmitting(true);
    try {
      const addons = Object.entries(selectedAddons)
        .filter(([, qty]) => qty > 0)
        .map(([serviceId, quantity]) => ({ serviceId, quantity }));

      const res = await apiRequest<{ booking: Booking }>('/api/bookings', session, {
        method: 'POST',
        body: JSON.stringify({
          customerId: customerMode === 'existing' ? customerId : undefined,
          newCustomer: customerMode === 'new' ? newCustomer : undefined,
          hallId,
          eventType,
          eventName: eventName || `${eventType} - ${date}`,
          startAt,
          endAt,
          expectedGuests,
          selectedLayout,
          packageId: packageId || undefined,
          addons,
          basePrice,
          discountAmount,
          additionalFees,
          depositRequired,
          status: targetStatus,
          notes,
        }),
      });
      await onCreated(res.booking.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حفظ الحجز');
    } finally {
      setSubmitting(false);
    }
  };

  const currency = workspace.tenant.currency;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 overflow-y-auto">
      <div className="my-8 w-full max-w-4xl rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h3 className="text-lg font-bold text-slate-900">إنشاء حجز قاعة جديد</h3>
            <p className="text-xs text-slate-500">التحقق التلقائي من التضارب وحفظ تسعيرة الباقة والفرش</p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 text-slate-400 hover:text-slate-700">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6 max-h-[75vh] overflow-y-auto">
          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Customer Section */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-semibold text-slate-900">1. بيانات العميل</h4>
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setCustomerMode('existing')}
                  className={`px-3 py-1 text-xs rounded-md ${
                    customerMode === 'existing' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  عميل مسجل
                </button>
                <button
                  type="button"
                  onClick={() => setCustomerMode('new')}
                  className={`px-3 py-1 text-xs rounded-md ${
                    customerMode === 'new' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  عميل جديد
                </button>
              </div>
            </div>

            {customerMode === 'existing' ? (
              <select
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900"
              >
                {workspace.customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} — {c.phone}
                  </option>
                ))}
              </select>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  placeholder="اسم العميل الثلاثي *"
                  value={newCustomer.name}
                  onChange={(e) => setNewCustomer({ ...newCustomer, name: e.target.value })}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  placeholder="رقم الهاتف *"
                  value={newCustomer.phone}
                  onChange={(e) => setNewCustomer({ ...newCustomer, phone: e.target.value })}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  placeholder="هاتف بديل"
                  value={newCustomer.altPhone}
                  onChange={(e) => setNewCustomer({ ...newCustomer, altPhone: e.target.value })}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  placeholder="العنوان"
                  value={newCustomer.address}
                  onChange={(e) => setNewCustomer({ ...newCustomer, address: e.target.value })}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
            )}
          </div>

          <hr className="border-slate-100" />

          {/* Hall, Date, Time & Conflict Check */}
          <div className="space-y-3">
            <h4 className="text-sm font-semibold text-slate-900">2. القاعة والموعد والتحقق من التضارب</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-[11px] text-slate-500 mb-1">القاعة</label>
                <select
                  value={hallId}
                  onChange={(e) => setHallId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                >
                  {operationalHalls.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name} (سعة {h.maxCapacity} · {formatMoney(h.basePrice, currency)})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">تاريخ المناسبة</label>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => {
                    setDate(e.target.value);
                    setAvailabilityStatus({ checked: false, available: false, message: '' });
                  }}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono-nums"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">من</label>
                  <input
                    type="time"
                    value={startTime}
                    onChange={(e) => {
                      setStartTime(e.target.value);
                      setAvailabilityStatus({ checked: false, available: false, message: '' });
                    }}
                    className="w-full rounded-lg border border-slate-200 px-2 py-2 text-xs font-mono-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">إلى</label>
                  <input
                    type="time"
                    value={endTime}
                    onChange={(e) => {
                      setEndTime(e.target.value);
                      setAvailabilityStatus({ checked: false, available: false, message: '' });
                    }}
                    className="w-full rounded-lg border border-slate-200 px-2 py-2 text-xs font-mono-nums"
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
              <div className="text-xs text-slate-600">
                {selectedHall && (
                  <span>
                    يشمل الحجز: {selectedHall.setupMinutes} د تجهيز قبل البدء +{' '}
                    {selectedHall.cleanupMinutes + selectedHall.bufferMinutes} د تنظيف وفصل بعد الانتهاء.
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={handleCheckAvailability}
                className="rounded-lg border border-teal-700 bg-white px-3 py-1.5 text-xs font-medium text-teal-700 hover:bg-teal-50 whitespace-nowrap"
              >
                التحقق من التوفر الآن
              </button>
            </div>

            {availabilityStatus.checked && (
              <div
                className={`rounded-lg border px-4 py-2.5 text-xs flex items-center gap-2 ${
                  availabilityStatus.available
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-rose-200 bg-rose-50 text-rose-800'
                }`}
              >
                {availabilityStatus.available ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                )}
                <span>{availabilityStatus.message}</span>
              </div>
            )}
          </div>

          <hr className="border-slate-100" />

          {/* Event Info & Hall Layout Selection */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">نوع المناسبة</label>
              <select
                value={eventType}
                onChange={(e) => setEventType(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              >
                <option value="زفاف رجال">زفاف رجال</option>
                <option value="عرس نساء">عرس نساء</option>
                <option value="عقد قران / خطوبة">عقد قران / خطوبة</option>
                <option value="مؤتمر واجتماع">مؤتمر واجتماع</option>
                <option value="حفل تخرج / تكريم">حفل تخرج / تكريم</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">اسم المناسبة</label>
              <input
                type="text"
                value={eventName}
                onChange={(e) => setEventName(e.target.value)}
                placeholder="مثال: زفاف آل فلان"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">عدد الحضور المتوقع</label>
              <input
                type="number"
                value={expectedGuests}
                max={selectedHall?.maxCapacity || 1000}
                onChange={(e) => setExpectedGuests(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono-nums"
              />
            </div>
          </div>

          {/* Layout Choice constrained by Hall config */}
          {selectedHall && (
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-800">
                3. نوع الفرش والتجهيز (وفق إعدادات {selectedHall.name})
              </label>
              <div className="flex flex-wrap gap-3">
                {selectedHall.layout.supportsChairs && (
                  <button
                    type="button"
                    onClick={() => setSelectedLayout('chairs')}
                    className={`rounded-lg border px-4 py-2 text-xs font-medium transition-colors ${
                      selectedLayout === 'chairs'
                        ? 'border-teal-700 bg-teal-50 text-teal-900'
                        : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    كراسي وطاولات ({selectedHall.layout.chairCount} كرسي)
                  </button>
                )}
                {selectedHall.layout.supportsMajlis && (
                  <button
                    type="button"
                    onClick={() => setSelectedLayout('majlis')}
                    className={`rounded-lg border px-4 py-2 text-xs font-medium transition-colors ${
                      selectedLayout === 'majlis'
                        ? 'border-teal-700 bg-teal-50 text-teal-900'
                        : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    مجلس ({selectedHall.layout.majlisUnits} وحدة مجلس)
                  </button>
                )}
              </div>
            </div>
          )}

          <hr className="border-slate-100" />

          {/* Packages & Add-ons */}
          <div className="space-y-3">
            <h4 className="text-sm font-semibold text-slate-900">4. الباقة والخدمات الإضافية</h4>
            <select
              value={packageId}
              onChange={(e) => setPackageId(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            >
              <option value="">بدون باقة (سعر القاعة الأساسي فقط)</option>
              {workspace.packages.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} — {formatMoney(p.price, currency)}
                </option>
              ))}
            </select>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {workspace.services.map((srv) => {
                const qty = selectedAddons[srv.id] || 0;
                return (
                  <div
                    key={srv.id}
                    className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs"
                  >
                    <div>
                      <p className="font-medium text-slate-800">{srv.name}</p>
                      <p className="text-[11px] text-slate-500 font-mono-nums">
                        {formatMoney(srv.price, currency)} ({srv.category})
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedAddons({
                            ...selectedAddons,
                            [srv.id]: Math.max(0, qty - 1),
                          })
                        }
                        className="w-6 h-6 rounded border border-slate-200 text-slate-700 hover:bg-slate-100"
                      >
                        -
                      </button>
                      <span className="w-5 text-center font-mono-nums">{qty}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedAddons({ ...selectedAddons, [srv.id]: qty + 1 })
                        }
                        className="w-6 h-6 rounded border border-slate-200 text-slate-700 hover:bg-slate-100"
                      >
                        +
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <hr className="border-slate-100" />

          {/* Financial Breakdown */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">الخصم</label>
              <input
                type="number"
                min={0}
                value={discountAmount}
                onChange={(e) => setDiscountAmount(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">رسوم إضافية</label>
              <input
                type="number"
                min={0}
                value={additionalFees}
                onChange={(e) => setAdditionalFees(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">العربون المطلوب</label>
              <input
                type="number"
                min={0}
                value={depositRequired}
                onChange={(e) => setDepositRequired(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono-nums"
              />
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
              <span className="block text-[11px] text-slate-500">الإجمالي النهائي</span>
              <span className="text-base font-bold text-teal-800 font-mono-nums">
                {formatMoney(totalAmount, currency)}
              </span>
            </div>
          </div>

          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="ملاحظات الحجز والتجهيز..."
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            إلغاء
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={() => handleSubmit('tentative')}
              className="rounded-lg border border-amber-600 bg-white px-4 py-2 text-xs font-medium text-amber-800 hover:bg-amber-50 disabled:opacity-50"
            >
              حفظ مبدئي (مهلة {workspace.tenant.holdExpiryHours} ساعة)
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => handleSubmit('confirmed')}
              className="rounded-lg bg-teal-700 px-5 py-2 text-xs font-medium text-white hover:bg-teal-800 disabled:opacity-50"
            >
              تأكيد الحجز
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface EventFileModalProps {
  workspace: TenantWorkspaceSnapshot;
  session: ActorSession;
  booking: Booking;
  onClose: () => void;
  onRefresh: () => Promise<void>;
}

const EventFileModal: React.FC<EventFileModalProps> = ({
  workspace,
  session,
  booking,
  onClose,
  onRefresh,
}) => {
  const [tab, setTab] = useState<'overview' | 'finance' | 'guarantee' | 'inspection' | 'audit'>(
    'overview',
  );
  const [statusLoading, setStatusLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const hall = workspace.halls.find((h) => h.id === booking.hallId);
  const branch = workspace.branches.find((b) => b.id === booking.branchId);
  const customer = workspace.customers.find((c) => c.id === booking.customerId);
  const fin = computeBookingFinancials(booking, workspace.payments, workspace.refunds);
  const bContracts = workspace.contracts.filter((c) => c.bookingId === booking.id);
  const bPayments = workspace.payments.filter((p) => p.bookingId === booking.id);
  const bGuarantees = workspace.guarantees.filter((g) => g.bookingId === booking.id);
  const bInspections = workspace.inspections.filter((i) => i.bookingId === booking.id);
  const bDamages = workspace.damages.filter((d) => d.bookingId === booking.id);
  const bTasks = workspace.tasks.filter((t) => t.bookingId === booking.id);
  const bExpenses = workspace.expenses.filter((e) => e.bookingId === booking.id);
  const bAudits = workspace.auditLogs.filter((a) => a.entityId === booking.id || a.details.includes(booking.bookingNumber));

  const currency = workspace.tenant.currency;

  const updateBookingStatus = async (status: BookingStatus) => {
    setActionError(null);
    setStatusLoading(true);
    try {
      await apiRequest(`/api/bookings/${booking.id}/status`, session, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await onRefresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'تعذر تحديث الحالة');
    } finally {
      setStatusLoading(false);
    }
  };

  const generateDraftContract = async () => {
    setActionError(null);
    setStatusLoading(true);
    try {
      await apiRequest('/api/contracts', session, {
        method: 'POST',
        body: JSON.stringify({ bookingId: booking.id }),
      });
      await onRefresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'تعذر إنشاء العقد');
    } finally {
      setStatusLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 overflow-y-auto">
      <div className="my-6 w-full max-w-5xl rounded-xl border border-slate-200 bg-white overflow-hidden">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div>
            <div className="flex items-center gap-3">
              <h3 className="text-lg font-bold text-slate-900">{booking.eventName}</h3>
              <span className={`text-xs font-semibold ${BOOKING_STATUS_COLOR[booking.status]}`}>
                {BOOKING_STATUS_LABEL[booking.status]}
              </span>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-mono-nums">{booking.bookingNumber}</span>
              <span aria-hidden="true">·</span>
              <span>{hall?.name}</span>
              <span aria-hidden="true">·</span>
              <span>{branch?.name}</span>
              <span aria-hidden="true">·</span>
              <span>{customer?.name}</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {booking.status === 'tentative' && (
              <button
                type="button"
                disabled={statusLoading}
                onClick={() => updateBookingStatus('confirmed')}
                className="rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-800"
              >
                تأكيد الحجز
              </button>
            )}
            {booking.status === 'confirmed' && (
              <button
                type="button"
                disabled={statusLoading}
                onClick={() => updateBookingStatus('in_progress')}
                className="rounded-lg bg-sky-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-sky-800"
              >
                بدء المناسبة
              </button>
            )}
            {booking.status === 'in_progress' && (
              <button
                type="button"
                disabled={statusLoading}
                onClick={() => updateBookingStatus('completed')}
                className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-800"
              >
                إغلاق المناسبة
              </button>
            )}
            {['tentative', 'confirmed'].includes(booking.status) && (
              <button
                type="button"
                disabled={statusLoading}
                onClick={() => updateBookingStatus('cancelled')}
                className="rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50"
              >
                إلغاء الحجز
              </button>
            )}
            <button type="button" onClick={onClose} className="p-1.5 text-slate-400 hover:text-slate-700">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Sub-navigation */}
        <div className="border-b border-slate-200 bg-slate-50 px-6 flex items-center gap-4 overflow-x-auto">
          {[
            { id: 'overview', label: 'البيانات والعقد' },
            { id: 'finance', label: 'الدفعات والمصروفات' },
            { id: 'guarantee', label: 'الضمان والعهدة' },
            { id: 'inspection', label: 'الفحص والأضرار والمهام' },
            { id: 'audit', label: 'سجل التعديلات' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className={`py-3 text-xs font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                tab === t.id
                  ? 'border-teal-700 text-teal-800'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="p-6 max-h-[68vh] overflow-y-auto space-y-5">
          {actionError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-800">
              {actionError}
            </div>
          )}

          {tab === 'overview' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-4">
                <h4 className="text-sm font-semibold text-slate-900">تفاصيل المناسبة والتجهيز</h4>
                <dl className="divide-y divide-slate-100 rounded-lg border border-slate-200 text-xs">
                  <div className="flex justify-between px-4 py-2.5">
                    <dt className="text-slate-500">العميل</dt>
                    <dd className="font-medium text-slate-900">{customer?.name} ({customer?.phone})</dd>
                  </div>
                  <div className="flex justify-between px-4 py-2.5">
                    <dt className="text-slate-500">نوع المناسبة</dt>
                    <dd className="font-medium text-slate-900">{booking.eventType}</dd>
                  </div>
                  <div className="flex justify-between px-4 py-2.5">
                    <dt className="text-slate-500">الوقت الفعلي</dt>
                    <dd className="font-mono-nums text-slate-900">
                      {formatDateAr(booking.startAt)} · {formatTimeAr(booking.startAt)} - {formatTimeAr(booking.endAt)}
                    </dd>
                  </div>
                  <div className="flex justify-between px-4 py-2.5">
                    <dt className="text-slate-500">الفرش المعتمد</dt>
                    <dd className="font-medium text-slate-900">{LAYOUT_LABEL[booking.selectedLayout]}</dd>
                  </div>
                  <div className="flex justify-between px-4 py-2.5">
                    <dt className="text-slate-500">الباقة</dt>
                    <dd className="font-medium text-slate-900">{booking.packageNameSnapshot || 'بدون باقة'}</dd>
                  </div>
                  <div className="flex justify-between px-4 py-2.5">
                    <dt className="text-slate-500">عدد الحضور</dt>
                    <dd className="font-mono-nums text-slate-900">{booking.expectedGuests} ضيف</dd>
                  </div>
                </dl>

                {booking.addons.length > 0 && (
                  <div>
                    <h5 className="text-xs font-semibold text-slate-800 mb-2">الخدمات الإضافية (نسخة محفوظة)</h5>
                    <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 text-xs">
                      {booking.addons.map((a) => (
                        <div key={a.serviceId} className="flex justify-between px-4 py-2">
                          <span>{a.serviceNameSnapshot} × {a.quantity}</span>
                          <span className="font-mono-nums font-medium">{formatMoney(a.lineTotal, currency)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-semibold text-slate-900">العقود والإصدارات</h4>
                  <button
                    type="button"
                    onClick={generateDraftContract}
                    disabled={statusLoading}
                    className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>{bContracts.length ? 'إصدار نسخة جديدة' : 'إنشاء عقد'}</span>
                  </button>
                </div>
                {bContracts.length === 0 ? (
                  <p className="rounded-lg border border-slate-200 p-4 text-xs text-slate-500">
                    لم يتم إصدار عقد لهذا الحجز بعد.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {bContracts.map((c) => (
                      <div key={c.id} className="rounded-lg border border-slate-200 p-3.5 text-xs space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-slate-900 font-mono-nums">
                            {c.contractNumber} · الإصدار {c.version}
                          </span>
                          <span className="font-medium text-teal-700">
                            {c.status === 'approved' ? 'معتمد وموقع' : c.status === 'superseded' ? 'نسخة سابقة' : 'مسودة'}
                          </span>
                        </div>
                        <p className="text-slate-600 leading-relaxed">{c.terms}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'finance' && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-lg border border-slate-200 p-3.5">
                  <span className="text-[11px] text-slate-500">إجمالي الحجز</span>
                  <p className="mt-1 text-base font-bold font-mono-nums text-slate-900">
                    {formatMoney(booking.totalAmount, currency)}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 p-3.5">
                  <span className="text-[11px] text-slate-500">المدفوع الصافي</span>
                  <p className="mt-1 text-base font-bold font-mono-nums text-emerald-700">
                    {formatMoney(fin.netPaid, currency)}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 p-3.5">
                  <span className="text-[11px] text-slate-500">المتبقي</span>
                  <p className="mt-1 text-base font-bold font-mono-nums text-rose-700">
                    {formatMoney(fin.remaining, currency)}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 p-3.5">
                  <span className="text-[11px] text-slate-500">مصروفات المناسبة المباشرة</span>
                  <p className="mt-1 text-base font-bold font-mono-nums text-slate-900">
                    {formatMoney(bExpenses.reduce((s, e) => s + e.amount, 0), currency)}
                  </p>
                </div>
              </div>

              <div>
                <h4 className="text-sm font-semibold text-slate-900 mb-2">سجل الدفعات المعتمدة</h4>
                {bPayments.length === 0 ? (
                  <p className="text-xs text-slate-500">لا توجد دفعات مسجلة.</p>
                ) : (
                  <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 text-xs">
                    {bPayments.map((p) => (
                      <div key={p.id} className="flex items-center justify-between px-4 py-2.5">
                        <div>
                          <span className="font-semibold text-slate-900">{p.paymentMethod}</span>
                          <span className="text-slate-500 mr-2">
                            {p.referenceNumber ? `مرجع: ${p.referenceNumber}` : ''} · استلمها {p.receivedBy}
                          </span>
                        </div>
                        <div className="text-left font-mono-nums">
                          <span className="font-bold text-emerald-700">{formatMoney(p.amount, currency)}</span>
                          <span className="block text-[11px] text-slate-400">{formatDateAr(p.paidAt)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'guarantee' && (
            <div className="space-y-4">
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>الضمانات والعهد مستقلة تماماً عن الدفعات والإيرادات، ولا يخصم منها إلا بضرر موثق ومعتمد.</span>
              </div>
              {bGuarantees.length === 0 ? (
                <p className="text-xs text-slate-500">لم يتم تسجيل ضمان لهذه المناسبة بعد (يتم استلامه قبل الدخول من تبويب الضمانات).</p>
              ) : (
                bGuarantees.map((g) => (
                  <div key={g.id} className="rounded-lg border border-slate-200 p-4 text-xs space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900 font-mono-nums">
                        {g.guaranteeNumber} · {GUARANTEE_TYPE_LABEL[g.guaranteeType]}
                      </span>
                      <span className="font-semibold text-teal-800">{GUARANTEE_STATUS_LABEL[g.status]}</span>
                    </div>
                    <p className="text-slate-600">{g.description}</p>
                    <p className="text-slate-500 font-mono-nums">
                      القيمة التقديرية: {formatMoney(g.estimatedValue, currency)} · المستلم: {g.receivedBy || '—'}
                    </p>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'inspection' && (
            <div className="space-y-5 text-xs">
              <div>
                <h4 className="text-sm font-semibold text-slate-900 mb-2">محاضر الفحص والأضرار</h4>
                {bInspections.length === 0 && bDamages.length === 0 ? (
                  <p className="text-slate-500">لا توجد تقارير فحص أو أضرار مسجلة حتى الآن.</p>
                ) : (
                  <div className="space-y-3">
                    {bInspections.map((ins) => (
                      <div key={ins.id} className="rounded-lg border border-slate-200 p-3.5">
                        <div className="flex justify-between font-semibold">
                          <span>فحص {ins.phase === 'post_event' ? 'بعد المناسبة' : 'قبل المناسبة'} — {ins.inspectorName}</span>
                          <span className="font-mono-nums text-slate-500">{formatDateTimeAr(ins.inspectedAt)}</span>
                        </div>
                        <p className="mt-1 text-slate-600">{ins.notes}</p>
                      </div>
                    ))}
                    {bDamages.map((d) => (
                      <div key={d.id} className="rounded-lg border border-rose-200 bg-rose-50/40 p-3.5">
                        <div className="flex justify-between font-semibold text-rose-900">
                          <span>{d.damageType} ({d.location})</span>
                          <span className="font-mono-nums">{formatMoney(d.repairCost, currency)}</span>
                        </div>
                        <p className="mt-1 text-slate-700">{d.description}</p>
                        <p className="mt-1 text-slate-500">
                          الحالة: {d.status === 'approved' ? `معتمد من ${d.approvedBy}` : 'بانتظار اعتماد المسؤول'}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <h4 className="text-sm font-semibold text-slate-900 mb-2">المهام المرتبطة</h4>
                {bTasks.length === 0 ? (
                  <p className="text-slate-500">لا توجد مهام مرتبطة.</p>
                ) : (
                  <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                    {bTasks.map((t) => (
                      <div key={t.id} className="flex justify-between px-4 py-2.5">
                        <span>{t.title} ({t.assigneeName})</span>
                        <span className="font-medium text-slate-700">{t.status === 'completed' ? 'مكتملة' : 'قيد التنفيذ'}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'audit' && (
            <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 text-xs">
              {bAudits.length === 0 ? (
                <p className="p-4 text-slate-500">لا توجد سجلات تدقيق إضافية.</p>
              ) : (
                bAudits.map((a) => (
                  <div key={a.id} className="px-4 py-3 flex items-center justify-between gap-4">
                    <div>
                      <p className="font-medium text-slate-800">{a.details}</p>
                      <p className="text-[11px] text-slate-500">بواسطة: {a.actorName}</p>
                    </div>
                    <span className="font-mono-nums text-[11px] text-slate-400 shrink-0">
                      {formatDateTimeAr(a.createdAt)}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
