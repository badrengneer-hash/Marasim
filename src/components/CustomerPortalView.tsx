import React, { useState } from 'react';
import { Check, MapPin, Send, X } from 'lucide-react';
import { apiRequest, type ActorSession } from '../lib/apiClient.ts';
import {
  BOOKING_STATUS_LABEL,
  formatDateAr,
  formatMoney,
  formatTimeAr,
  LAYOUT_LABEL,
} from '../lib/formatters.ts';
import { computeBookingFinancials } from '../lib/metrics.ts';
import type { TenantWorkspaceSnapshot } from '../types/marasim.ts';

interface CustomerPortalViewProps {
  workspace: TenantWorkspaceSnapshot;
  session: ActorSession;
  onRefresh: () => Promise<void>;
}

export const CustomerPortalView: React.FC<CustomerPortalViewProps> = ({
  workspace,
  session,
  onRefresh,
}) => {
  const [selectedBookingId, setSelectedBookingId] = useState(workspace.bookings[0]?.id || '');
  const [requestType, setRequestType] = useState<'modification' | 'addon' | 'inquiry'>('addon');
  const [requestedServiceId, setRequestedServiceId] = useState(workspace.services[0]?.id || '');
  const [message, setMessage] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const currency = workspace.tenant.currency;
  const booking = workspace.bookings.find((b) => b.id === selectedBookingId) || workspace.bookings[0];

  if (!booking) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
        لا توجد حجوزات متاحة للعرض في بوابة العميل حالياً.
      </div>
    );
  }

  const hall = workspace.halls.find((h) => h.id === booking.hallId);
  const branch = workspace.branches.find((b) => b.id === booking.branchId);
  const customer = workspace.customers.find((c) => c.id === booking.customerId);
  const fin = computeBookingFinancials(booking, workspace.payments, workspace.refunds);
  const contract = workspace.contracts.find((c) => c.bookingId === booking.id && c.status !== 'superseded');
  const bPayments = workspace.payments.filter((p) => p.bookingId === booking.id);
  const bRequests = workspace.customerRequests.filter((r) => r.bookingId === booking.id);

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiRequest('/api/customer-requests', session, {
        method: 'POST',
        body: JSON.stringify({
          bookingId: booking.id,
          requestType,
          requestedServiceId: requestType === 'addon' ? requestedServiceId : undefined,
          message,
        }),
      });
      setMessage('');
      setNotice('تم إرسال طلبك بنجاح. لن يصبح التعديل نافذاً إلا بعد موافقة الموظف المخول.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر إرسال الطلب');
    }
  };

  const handleReviewRequest = async (reqId: string, status: 'approved' | 'rejected') => {
    setError(null);
    try {
      await apiRequest(`/api/customer-requests/${reqId}/review`, session, {
        method: 'POST',
        body: JSON.stringify({ status }),
      });
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تتطلب الموافقة صلاحية موظف مخول');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5">
        <div>
          <h2 className="text-lg font-bold text-slate-900">بوابة العميل — متابعة المناسبة</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            استعراض العقد والدفعات والمتبقي وتقديم طلبات التعديل أو الخدمات الإضافية
          </p>
        </div>
        <select
          value={booking.id}
          onChange={(e) => setSelectedBookingId(e.target.value)}
          className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium"
        >
          {workspace.bookings.map((b) => (
            <option key={b.id} value={b.id}>
              {b.bookingNumber} — {b.eventName}
            </option>
          ))}
        </select>
      </div>

      {notice && <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs text-emerald-800">{notice}</div>}
      {error && <div className="rounded-lg bg-rose-50 border border-rose-200 px-4 py-2.5 text-xs text-rose-800">{error}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {/* Hall & Event Card */}
          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="grid grid-cols-1 md:grid-cols-3">
              {hall && (
                <img
                  src={hall.imageUrl}
                  alt={hall.name}
                  referrerPolicy="no-referrer"
                  className="h-48 md:h-full w-full object-cover"
                />
              )}
              <div className="md:col-span-2 p-5 space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-bold text-slate-900">{booking.eventName}</h3>
                  <span className="font-semibold text-teal-800">{BOOKING_STATUS_LABEL[booking.status]}</span>
                </div>
                <p className="text-slate-600">
                  العميل: <strong>{customer?.name}</strong> · رقم الحجز:{' '}
                  <span className="font-mono-nums">{booking.bookingNumber}</span>
                </p>
                <div className="flex items-center gap-1.5 text-slate-600">
                  <MapPin className="w-3.5 h-3.5 text-teal-700" />
                  <span>
                    {hall?.name} — {branch?.name} ({branch?.city}، {branch?.address})
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100">
                  <div>
                    <span className="text-slate-500 block">التاريخ والوقت</span>
                    <span className="font-mono-nums font-medium text-slate-900">
                      {formatDateAr(booking.startAt)} · {formatTimeAr(booking.startAt)}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">نوع الفرش</span>
                    <span className="font-medium text-slate-900">{LAYOUT_LABEL[booking.selectedLayout]}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">الباقة</span>
                    <span className="font-medium text-slate-900">{booking.packageNameSnapshot || 'أساسي'}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Financials & Receipts */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 text-xs">
            <h4 className="text-sm font-bold text-slate-900">الدفعات وإيصالات السداد</h4>
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-lg border border-slate-200 p-3">
                <span className="text-slate-500 block">إجمالي قيمة الحجز</span>
                <span className="text-sm font-bold font-mono-nums text-slate-900">
                  {formatMoney(booking.totalAmount, currency)}
                </span>
              </div>
              <div className="rounded-lg border border-slate-200 p-3">
                <span className="text-slate-500 block">المدفوع</span>
                <span className="text-sm font-bold font-mono-nums text-emerald-700">
                  {formatMoney(fin.netPaid, currency)}
                </span>
              </div>
              <div className="rounded-lg border border-slate-200 p-3">
                <span className="text-slate-500 block">المتبقي</span>
                <span className="text-sm font-bold font-mono-nums text-rose-700">
                  {formatMoney(fin.remaining, currency)}
                </span>
              </div>
            </div>

            <div className="divide-y divide-slate-100 border-t border-slate-100 pt-2">
              {bPayments.map((p) => (
                <div key={p.id} className="py-2 flex justify-between">
                  <span>
                    {p.paymentMethod} · سند <span className="font-mono-nums">{p.referenceNumber || p.id}</span>
                  </span>
                  <span className="font-mono-nums font-semibold text-emerald-700">
                    {formatMoney(p.amount, currency)}
                  </span>
                </div>
              ))}
            </div>

            {contract && (
              <div className="rounded-lg bg-slate-50 border border-slate-200 p-3.5 space-y-1">
                <p className="font-semibold text-slate-900">
                  حالة العقد ({contract.contractNumber} · الإصدار {contract.version}):{' '}
                  {contract.status === 'approved' ? 'معتمد وموقع' : 'مسودة قيد المراجعة'}
                </p>
                <p className="text-slate-600">{contract.terms}</p>
              </div>
            )}
          </div>
        </div>

        {/* Requests & Staff Approval Queue */}
        <div className="space-y-6">
          <form onSubmit={handleSubmitRequest} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 text-xs">
            <h4 className="text-sm font-bold text-slate-900">تقديم طلب تعديل أو إضافة خدمة</h4>
            <select
              value={requestType}
              onChange={(e) => setRequestType(e.target.value as typeof requestType)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2"
            >
              <option value="addon">طلب إضافة خدمة إضافية</option>
              <option value="modification">طلب تعديل تفاصيل الحجز</option>
              <option value="inquiry">استفسار عام لإدارة القاعة</option>
            </select>
            {requestType === 'addon' && (
              <select
                value={requestedServiceId}
                onChange={(e) => setRequestedServiceId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2"
              >
                {workspace.services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({formatMoney(s.price, currency)})
                  </option>
                ))}
              </select>
            )}
            <textarea
              required
              rows={3}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="اكتب تفاصيل طلبك أو استفسارك..."
              className="w-full rounded-lg border border-slate-200 px-3 py-2"
            />
            <button
              type="submit"
              className="w-full flex items-center justify-center gap-1.5 rounded-lg bg-teal-700 py-2 text-white font-medium hover:bg-teal-800"
            >
              <Send className="w-3.5 h-3.5" />
              <span>إرسال الطلب للمراجعة</span>
            </button>
          </form>

          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 text-xs">
            <h4 className="text-sm font-bold text-slate-900">طلبات العميل (تتطلب اعتماد الموظف)</h4>
            {bRequests.length === 0 ? (
              <p className="text-slate-500">لا توجد طلبات مسجلة على هذا الحجز.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {bRequests.map((r) => (
                  <div key={r.id} className="py-3 space-y-1.5">
                    <div className="flex justify-between font-semibold">
                      <span>{r.requestType === 'addon' ? 'إضافة خدمة' : r.requestType === 'modification' ? 'طلب تعديل' : 'استفسار'}</span>
                      <span className={r.status === 'approved' ? 'text-emerald-700' : r.status === 'rejected' ? 'text-rose-700' : 'text-amber-700'}>
                        {r.status === 'approved' ? 'معتمد' : r.status === 'rejected' ? 'مرفوض' : 'بانتظار الموافقة'}
                      </span>
                    </div>
                    <p className="text-slate-600">{r.message}</p>
                    {r.status === 'pending' && session.role !== 'customer' && (
                      <div className="flex gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => handleReviewRequest(r.id, 'approved')}
                          className="flex items-center gap-1 rounded bg-teal-700 px-2.5 py-1 text-white"
                        >
                          <Check className="w-3 h-3" />
                          <span>موافقة</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReviewRequest(r.id, 'rejected')}
                          className="flex items-center gap-1 rounded border border-slate-200 px-2.5 py-1"
                        >
                          <X className="w-3 h-3" />
                          <span>رفض</span>
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
