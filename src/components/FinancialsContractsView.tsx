import React, { useState } from 'react';
import { Check, FileText, Plus, Printer, RotateCcw } from 'lucide-react';
import { apiRequest, type ActorSession } from '../lib/apiClient.ts';
import { formatDateAr, formatMoney, LAYOUT_LABEL } from '../lib/formatters.ts';
import { computeBookingFinancials } from '../lib/metrics.ts';
import type { Contract, Expense, TenantWorkspaceSnapshot } from '../types/marasim.ts';

interface FinancialsContractsViewProps {
  workspace: TenantWorkspaceSnapshot;
  session: ActorSession;
  onRefresh: () => Promise<void>;
}

export const FinancialsContractsView: React.FC<FinancialsContractsViewProps> = ({
  workspace,
  session,
  onRefresh,
}) => {
  const [subTab, setSubTab] = useState<'payments' | 'contracts' | 'expenses'>('payments');
  const [error, setError] = useState<string | null>(null);
  const [previewContract, setPreviewContract] = useState<Contract | null>(null);

  const currency = workspace.tenant.currency;

  // Payment form
  const [payForm, setPayForm] = useState({
    bookingId: workspace.bookings[0]?.id || '',
    amount: 50000,
    paymentMethod: 'نقداً' as 'نقداً' | 'تحويل بنكي' | 'محفظة إلكترونية',
    referenceNumber: '',
    notes: '',
  });

  // Refund modal
  const [refundTarget, setRefundTarget] = useState<{ paymentId: string; maxAmount: number } | null>(
    null,
  );
  const [refundAmount, setRefundAmount] = useState(0);
  const [refundReason, setRefundReason] = useState('');

  // Contract creation
  const [contractBookingId, setContractBookingId] = useState(workspace.bookings[0]?.id || '');
  const [contractTerms, setContractTerms] = useState('');

  // Expense form
  const [expForm, setExpForm] = useState({
    category: 'ضيافة' as Expense['category'],
    description: '',
    amount: 15000,
    bookingId: '',
    paymentMethod: 'نقداً',
  });

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const idempotencyKey = `pay-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      await apiRequest('/api/payments', session, {
        method: 'POST',
        body: JSON.stringify({ ...payForm, idempotencyKey }),
      });
      setPayForm({ ...payForm, referenceNumber: '', notes: '' });
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تسجيل الدفعة');
    }
  };

  const handleRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refundTarget) return;
    setError(null);
    try {
      await apiRequest('/api/refunds', session, {
        method: 'POST',
        body: JSON.stringify({
          paymentId: refundTarget.paymentId,
          amount: refundAmount,
          reason: refundReason,
          idempotencyKey: `ref-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        }),
      });
      setRefundTarget(null);
      setRefundReason('');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تسجيل الاسترداد');
    }
  };

  const handleCreateContractVersion = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest('/api/contracts', session, {
        method: 'POST',
        body: JSON.stringify({ bookingId: contractBookingId, terms: contractTerms }),
      });
      setContractTerms('');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر إنشاء العقد');
    }
  };

  const handleApproveContract = async (id: string) => {
    setError(null);
    try {
      await apiRequest(`/api/contracts/${id}/approve`, session, { method: 'POST' });
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر اعتماد العقد');
    }
  };

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest('/api/expenses', session, {
        method: 'POST',
        body: JSON.stringify({
          ...expForm,
          bookingId: expForm.bookingId || undefined,
        }),
      });
      setExpForm({ ...expForm, description: '' });
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تسجيل المصروف');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">النظام المالي والعقود والمصروفات</h2>
          <p className="text-xs text-slate-500 mt-1">
            منع تكرار الدفعات، فصل الضمانات عن الإيرادات، الاسترداد الموثق، وإصدارات العقود
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {[
            { id: 'payments', label: 'الدفعات والاسترداد' },
            { id: 'contracts', label: 'العقود وإصداراتها' },
            { id: 'expenses', label: 'المصروفات' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id as typeof subTab)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                subTab === t.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-800">
          {error}
        </div>
      )}

      {/* Payments & Refunds */}
      {subTab === 'payments' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={handleRecordPayment}
            className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 h-fit"
          >
            <h3 className="text-sm font-bold text-slate-900">تسجيل دفعة جديدة</h3>
            <div className="space-y-2.5 text-xs">
              <div>
                <label className="block text-slate-500 mb-1">الحجز</label>
                <select
                  value={payForm.bookingId}
                  onChange={(e) => setPayForm({ ...payForm, bookingId: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2"
                >
                  {workspace.bookings
                    .filter((b) => b.status !== 'cancelled')
                    .map((b) => {
                      const fin = computeBookingFinancials(
                        b,
                        workspace.payments,
                        workspace.refunds,
                      );
                      return (
                        <option key={b.id} value={b.id}>
                          {b.bookingNumber} — {b.eventName} (متبقي: {formatMoney(fin.remaining, currency)})
                        </option>
                      );
                    })}
                </select>
              </div>
              <div>
                <label className="block text-slate-500 mb-1">المبلغ</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={payForm.amount}
                  onChange={(e) => setPayForm({ ...payForm, amount: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono-nums"
                />
              </div>
              <div>
                <label className="block text-slate-500 mb-1">طريقة الدفع</label>
                <select
                  value={payForm.paymentMethod}
                  onChange={(e) =>
                    setPayForm({
                      ...payForm,
                      paymentMethod: e.target.value as typeof payForm.paymentMethod,
                    })
                  }
                  className="w-full rounded-lg border border-slate-200 px-3 py-2"
                >
                  <option value="نقداً">نقداً</option>
                  <option value="تحويل بنكي">تحويل بنكي</option>
                  <option value="محفظة إلكترونية">محفظة إلكترونية</option>
                </select>
              </div>
              <div>
                <label className="block text-slate-500 mb-1">رقم المرجع / السند</label>
                <input
                  type="text"
                  value={payForm.referenceNumber}
                  onChange={(e) => setPayForm({ ...payForm, referenceNumber: e.target.value })}
                  placeholder="مثال: REC-9021"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono-nums"
                />
              </div>
              <div>
                <label className="block text-slate-500 mb-1">ملاحظات</label>
                <input
                  type="text"
                  value={payForm.notes}
                  onChange={(e) => setPayForm({ ...payForm, notes: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2"
                />
              </div>
              <button
                type="submit"
                className="w-full rounded-lg bg-teal-700 py-2.5 font-medium text-white hover:bg-teal-800"
              >
                اعتماد وتحصيل الدفعة
              </button>
            </div>
          </form>

          <div className="lg:col-span-2 space-y-4">
            <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
              <div className="border-b border-slate-100 px-5 py-3.5 flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">سجل الدفعات المعتمدة</h3>
                <span className="text-[11px] text-slate-500">لا تحذف الدفعات — التصحيح عبر الاسترداد الموثق</span>
              </div>
              <table className="w-full text-right text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">الحجز</th>
                    <th className="px-4 py-2.5 font-semibold">الطريقة والمرجع</th>
                    <th className="px-4 py-2.5 font-semibold">المستلم</th>
                    <th className="px-4 py-2.5 font-semibold">المبلغ</th>
                    <th className="px-4 py-2.5 font-semibold">عكس / استرداد</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {workspace.payments.map((p) => {
                    const bk = workspace.bookings.find((b) => b.id === p.bookingId);
                    const refunded = workspace.refunds
                      .filter((r) => r.paymentId === p.id)
                      .reduce((s, r) => s + r.amount, 0);
                    return (
                      <tr key={p.id}>
                        <td className="px-4 py-3">
                          <span className="font-mono-nums font-medium text-slate-900">
                            {bk?.bookingNumber}
                          </span>
                          <span className="block text-[11px] text-slate-500">{formatDateAr(p.paidAt)}</span>
                        </td>
                        <td className="px-4 py-3">
                          <span>{p.paymentMethod}</span>
                          <span className="block text-[11px] text-slate-400 font-mono-nums">
                            {p.referenceNumber || '—'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-700">{p.receivedBy}</td>
                        <td className="px-4 py-3 font-mono-nums font-bold text-emerald-700">
                          {formatMoney(p.amount, currency)}
                          {refunded > 0 && (
                            <span className="block text-[11px] font-normal text-rose-700">
                              مسترد: {formatMoney(refunded, currency)}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {p.amount - refunded > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setRefundTarget({ paymentId: p.id, maxAmount: p.amount - refunded });
                                setRefundAmount(p.amount - refunded);
                              }}
                              className="flex items-center gap-1 rounded border border-slate-200 px-2.5 py-1 text-[11px] text-slate-700 hover:bg-slate-50"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>استرداد</span>
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {workspace.refunds.length > 0 && (
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <h4 className="text-xs font-bold text-slate-900 mb-2">سجل الاستردادات الموثقة</h4>
                <div className="divide-y divide-slate-100 text-xs">
                  {workspace.refunds.map((r) => (
                    <div key={r.id} className="py-2 flex justify-between">
                      <span>
                        {r.reason} (اعتماد: {r.approvedBy})
                      </span>
                      <span className="font-mono-nums font-semibold text-rose-700">
                        -{formatMoney(r.amount, currency)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Contracts & Versioning */}
      {subTab === 'contracts' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={handleCreateContractVersion}
            className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 h-fit text-xs"
          >
            <h3 className="text-sm font-bold text-slate-900">إنشاء عقد / إصدار جديد</h3>
            <p className="text-slate-500">
              تعديل أي عقد معتمد ينشئ إصداراً جديداً مع حفظ النسخة السابقة دون حذف.
            </p>
            <select
              value={contractBookingId}
              onChange={(e) => setContractBookingId(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2"
            >
              {workspace.bookings.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.bookingNumber} — {b.eventName}
                </option>
              ))}
            </select>
            <textarea
              rows={4}
              value={contractTerms}
              onChange={(e) => setContractTerms(e.target.value)}
              placeholder="شروط العقد الإضافية (أو اتركه فارغاً لاستخدام الشروط الافتراضية)..."
              className="w-full rounded-lg border border-slate-200 px-3 py-2"
            />
            <button
              type="submit"
              className="w-full flex items-center justify-center gap-1.5 rounded-lg bg-teal-700 py-2 font-medium text-white hover:bg-teal-800"
            >
              <Plus className="w-4 h-4" />
              <span>إنشاء مسودة العقد</span>
            </button>
          </form>

          <div className="lg:col-span-2 space-y-3">
            {workspace.contracts.map((c) => {
              const bk = workspace.bookings.find((b) => b.id === c.bookingId);
              return (
                <div key={c.id} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-sm font-bold text-slate-900 font-mono-nums">
                        {c.contractNumber} · الإصدار {c.version}
                      </span>
                      <span className="text-xs text-slate-500 mr-2">
                        {bk?.eventName} ({bk?.bookingNumber})
                      </span>
                    </div>
                    <span className="text-xs font-semibold text-teal-800">
                      {c.status === 'approved' ? 'معتمد وموقع' : c.status === 'superseded' ? 'مؤرشف بإصدار أحدث' : 'مسودة'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">{c.terms}</p>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
                    <span className="text-slate-500">
                      توقيع العميل: {c.customerSigned ? 'نعم' : 'لا'} · توقيع المنشأة: {c.staffSigned ? 'نعم' : 'لا'}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setPreviewContract(c)}
                        className="flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-slate-700 hover:bg-slate-50"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>معاينة وطباعة</span>
                      </button>
                      {c.status === 'draft' && (
                        <button
                          type="button"
                          onClick={() => handleApproveContract(c.id)}
                          className="flex items-center gap-1 rounded-lg bg-teal-700 px-3 py-1.5 text-white hover:bg-teal-800"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>اعتماد وتوقيع</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Expenses */}
      {subTab === 'expenses' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form onSubmit={handleAddExpense} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 h-fit text-xs">
            <h3 className="text-sm font-bold text-slate-900">تسجيل مصروف تشغيلي</h3>
            <select
              value={expForm.category}
              onChange={(e) => setExpForm({ ...expForm, category: e.target.value as Expense['category'] })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2"
            >
              {['صيانة', 'كهرباء', 'نظافة', 'رواتب', 'مشتريات', 'ضيافة', 'تجهيزات', 'نقل', 'إدارية', 'أخرى'].map(
                (cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ),
              )}
            </select>
            <input
              required
              type="text"
              placeholder="وصف المصروف *"
              value={expForm.description}
              onChange={(e) => setExpForm({ ...expForm, description: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2"
            />
            <input
              required
              type="number"
              min={1}
              placeholder="المبلغ *"
              value={expForm.amount}
              onChange={(e) => setExpForm({ ...expForm, amount: Number(e.target.value) })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono-nums"
            />
            <select
              value={expForm.bookingId}
              onChange={(e) => setExpForm({ ...expForm, bookingId: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2"
            >
              <option value="">مصروف عام (غير مرتبط بمناسبة محددة)</option>
              {workspace.bookings.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.bookingNumber} — {b.eventName}
                </option>
              ))}
            </select>
            <button type="submit" className="w-full rounded-lg bg-teal-700 py-2 font-medium text-white hover:bg-teal-800">
              تسجيل المصروف
            </button>
          </form>

          <div className="lg:col-span-2 rounded-xl border border-slate-200 bg-white overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold">الرقم</th>
                  <th className="px-4 py-3 font-semibold">التصنيف والوصف</th>
                  <th className="px-4 py-3 font-semibold">التاريخ</th>
                  <th className="px-4 py-3 font-semibold">المسجل</th>
                  <th className="px-4 py-3 font-semibold">المبلغ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {workspace.expenses.map((ex) => (
                  <tr key={ex.id}>
                    <td className="px-4 py-3 font-mono-nums text-slate-800">{ex.expenseNumber}</td>
                    <td className="px-4 py-3">
                      <span className="font-semibold text-slate-900">{ex.category}</span>
                      <span className="block text-slate-500">{ex.description}</span>
                    </td>
                    <td className="px-4 py-3 font-mono-nums text-slate-600">{ex.expenseDate}</td>
                    <td className="px-4 py-3 text-slate-700">{ex.recordedBy}</td>
                    <td className="px-4 py-3 font-mono-nums font-bold text-slate-900">
                      {formatMoney(ex.amount, currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Refund Modal */}
      {refundTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleRefund}
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 space-y-4 text-xs"
          >
            <h3 className="text-base font-bold text-slate-900">تسجيل استرداد / عكس مالي</h3>
            <div>
              <label className="block text-slate-500 mb-1">المبلغ المسترد</label>
              <input
                type="number"
                min={1}
                max={refundTarget.maxAmount}
                value={refundAmount}
                onChange={(e) => setRefundAmount(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono-nums"
              />
            </div>
            <div>
              <label className="block text-slate-500 mb-1">سبب الاسترداد الموثق</label>
              <input
                required
                type="text"
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                placeholder="مثال: تعديل باقة أو إلغاء وفق السياسة"
                className="w-full rounded-lg border border-slate-200 px-3 py-2"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRefundTarget(null)}
                className="rounded-lg border border-slate-200 px-4 py-2"
              >
                إلغاء
              </button>
              <button type="submit" className="rounded-lg bg-rose-700 px-4 py-2 text-white">
                تأكيد الاسترداد
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Printable Contract Preview Modal */}
      {previewContract && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 overflow-y-auto">
          <div className="w-full max-w-2xl rounded-xl border border-slate-200 bg-white p-8 space-y-5">
            {(() => {
              const bk = workspace.bookings.find((b) => b.id === previewContract.bookingId);
              const cust = workspace.customers.find((c) => c.id === bk?.customerId);
              const hall = workspace.halls.find((h) => h.id === bk?.hallId);
              return (
                <>
                  <div className="flex items-start justify-between border-b border-slate-200 pb-4">
                    <div>
                      <h3 className="text-lg font-bold text-slate-900">{workspace.tenant.name}</h3>
                      <p className="text-xs text-slate-500">
                        عقد حجز قاعة مناسبات رقم <span className="font-mono-nums">{previewContract.contractNumber}</span> (الإصدار {previewContract.version})
                      </p>
                    </div>
                    <div className="flex items-center gap-2 no-print">
                      <button
                        type="button"
                        onClick={() => window.print()}
                        className="flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-xs text-white"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>طباعة / PDF</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewContract(null)}
                        className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs"
                      >
                        إغلاق
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-xs bg-slate-50 p-4 rounded-lg border border-slate-200">
                    <div>العميل: <strong>{cust?.name}</strong></div>
                    <div>الهاتف: <strong className="font-mono-nums">{cust?.phone}</strong></div>
                    <div>القاعة: <strong>{hall?.name}</strong></div>
                    <div>الفرش: <strong>{bk ? LAYOUT_LABEL[bk.selectedLayout] : '—'}</strong></div>
                    <div>تاريخ المناسبة: <strong className="font-mono-nums">{bk ? formatDateAr(bk.startAt) : '—'}</strong></div>
                    <div>القيمة الإجمالية: <strong className="font-mono-nums">{bk ? formatMoney(bk.totalAmount, currency) : '—'}</strong></div>
                  </div>
                  <div className="space-y-3 text-xs leading-relaxed text-slate-700">
                    <p><strong>البنود والشروط:</strong> {previewContract.terms}</p>
                    <p><strong>سياسة الإلغاء:</strong> {previewContract.cancellationPolicy}</p>
                    <p><strong>سياسة الضمان والأضرار:</strong> {previewContract.guaranteePolicy}</p>
                  </div>
                  <div className="grid grid-cols-2 gap-6 pt-6 border-t border-slate-200 text-xs text-center">
                    <div>
                      <p className="font-semibold text-slate-900">توقيع الطرف الأول (المنشأة)</p>
                      <p className="mt-4 text-slate-500">{previewContract.staffSigned ? 'تم التوقيع والاعتماد' : 'بانتظار التوقيع'}</p>
                    </div>
                    <div>
                      <p className="font-semibold text-slate-900">توقيع الطرف الثاني (العميل)</p>
                      <p className="mt-4 text-slate-500">{previewContract.customerSigned ? 'تم التوقيع' : 'بانتظار التوقيع'}</p>
                    </div>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
};
