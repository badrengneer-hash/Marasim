import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, ClipboardCheck, Printer, ShieldAlert, ShieldCheck } from 'lucide-react';
import { apiRequest, type ActorSession } from '../lib/apiClient.ts';
import {
  formatDateTimeAr,
  formatMoney,
  GUARANTEE_STATUS_LABEL,
  GUARANTEE_TYPE_LABEL,
} from '../lib/formatters.ts';
import { enqueueOfflineOperation } from '../lib/offlineDb.ts';
import type { Guarantee, GuaranteeType, TenantWorkspaceSnapshot } from '../types/marasim.ts';

interface GuaranteesInspectionsViewProps {
  workspace: TenantWorkspaceSnapshot;
  session: ActorSession;
  isOnline: boolean;
  onRefresh: () => Promise<void>;
  onOutboxUpdated: () => Promise<void>;
}

export const GuaranteesInspectionsView: React.FC<GuaranteesInspectionsViewProps> = ({
  workspace,
  session,
  isOnline,
  onRefresh,
  onOutboxUpdated,
}) => {
  const [subTab, setSubTab] = useState<'guarantees' | 'inspections'>('guarantees');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [receiptGuarantee, setReceiptGuarantee] = useState<Guarantee | null>(null);
  const [settleTarget, setSettleTarget] = useState<Guarantee | null>(null);
  const [deductAmount, setDeductAmount] = useState(0);
  const [settleNotes, setSettleNotes] = useState('');

  const currency = workspace.tenant.currency;

  const [receiveForm, setReceiveForm] = useState({
    bookingId: workspace.bookings[0]?.id || '',
    guaranteeType: (workspace.tenant.enabledGuaranteeTypes[0] || 'cash') as GuaranteeType,
    description: '',
    estimatedValue: 150000,
    deliveredBy: '',
    notes: '',
  });

  const [inspForm, setInspForm] = useState({
    bookingId: workspace.bookings[0]?.id || '',
    phase: 'post_event' as 'pre_event' | 'post_event',
    floorsWallsOk: true,
    seatingOk: true,
    tablesOk: true,
    lightingSoundOk: true,
    restroomsOk: true,
    facilitiesOk: true,
    notes: '',
  });

  const [dmgForm, setDmgForm] = useState({
    bookingId: workspace.bookings[0]?.id || '',
    damageType: 'تلف أثاث / كراسي',
    location: 'القاعة الرئيسية',
    description: '',
    estimatedCost: 20000,
    repairCost: 20000,
  });

  const handleReceiveGuarantee = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiRequest('/api/guarantees', session, {
        method: 'POST',
        body: JSON.stringify(receiveForm),
      });
      setReceiveForm({ ...receiveForm, description: '', deliveredBy: '', notes: '' });
      setNotice('تم استلام وتوثيق الضمان في سجل العهد المستقل عن الإيرادات.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تسجيل استلام الضمان');
    }
  };

  const handleSettle = async (settlementType: 'full_return' | 'partial_deduction' | 'dispute') => {
    if (!settleTarget) return;
    setError(null);
    try {
      await apiRequest(`/api/guarantees/${settleTarget.id}/settle`, session, {
        method: 'POST',
        body: JSON.stringify({
          settlementType,
          deductedAmount: settlementType === 'partial_deduction' ? deductAmount : 0,
          notes: settleNotes,
        }),
      });
      setSettleTarget(null);
      setSettleNotes('');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تسوية الضمان');
    }
  };

  const handleSubmitInspection = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (!isOnline) {
      await enqueueOfflineOperation({
        operationId: `insp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        tenantId: workspace.tenant.id,
        type: 'inspection.note',
        payload: inspForm,
        createdAt: new Date().toISOString(),
        status: 'pending',
      });
      await onOutboxUpdated();
      setNotice('تم حفظ ملاحظات الفحص محلياً دون اتصال، وستُزامَن تلقائياً عند عودة الشبكة.');
      setInspForm({ ...inspForm, notes: '' });
      return;
    }

    try {
      await apiRequest('/api/inspections', session, {
        method: 'POST',
        body: JSON.stringify(inspForm),
      });
      setInspForm({ ...inspForm, notes: '' });
      setNotice('تم حفظ محضر الفحص الميداني بنجاح.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حفظ الفحص');
    }
  };

  const handleRecordDamage = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest('/api/damages', session, {
        method: 'POST',
        body: JSON.stringify(dmgForm),
      });
      setDmgForm({ ...dmgForm, description: '' });
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تسجيل الضرر');
    }
  };

  const handleApproveDamage = async (damageId: string, status: 'approved' | 'rejected') => {
    setError(null);
    try {
      await apiRequest(`/api/damages/${damageId}/approve`, session, {
        method: 'POST',
        body: JSON.stringify({ status }),
      });
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر اعتماد الضرر');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">الضمانات والعهد والفحص والأضرار</h2>
          <p className="text-xs text-slate-500 mt-1">
            توثيق العهد المستقلة عن الإيرادات، فحص القاعة قبل وبعد المناسبة، واعتماد الأضرار قبل أي خصم
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => setSubTab('guarantees')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md ${
              subTab === 'guarantees' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            سجل الضمانات والعهد
          </button>
          <button
            type="button"
            onClick={() => setSubTab('inspections')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md ${
              subTab === 'inspections' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            فحص القاعات والأضرار
          </button>
        </div>
      </div>

      {/* Policy Disclaimer */}
      <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-950 flex items-start gap-2.5">
        <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
        <div>
          <strong>ضابط مالي وتشغيلي:</strong> لا يحتسب الضمان إيراداً ولا دفعة حجز، وتقتصر وظيفة توثيق العهد (بما فيها المقتنيات الشخصية) على الإثبات والحفظ وفق سياسة المنشأة والقوانين المحلية دون أي تداول أو نقل. لا يسمح بالخصم إلا بضرر موثق ومعتمد.
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-800 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {subTab === 'guarantees' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Receive Guarantee Form */}
          <form
            onSubmit={handleReceiveGuarantee}
            className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 h-fit text-xs"
          >
            <h3 className="text-sm font-bold text-slate-900">استلام وتوثيق ضمان / عهدة</h3>
            <div>
              <label className="block text-slate-500 mb-1">المناسبة / الحجز</label>
              <select
                value={receiveForm.bookingId}
                onChange={(e) => setReceiveForm({ ...receiveForm, bookingId: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2"
              >
                {workspace.bookings
                  .filter((b) => b.status !== 'cancelled')
                  .map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.bookingNumber} — {b.eventName}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block text-slate-500 mb-1">نوع الضمان</label>
              <select
                value={receiveForm.guaranteeType}
                onChange={(e) =>
                  setReceiveForm({ ...receiveForm, guaranteeType: e.target.value as GuaranteeType })
                }
                className="w-full rounded-lg border border-slate-200 px-3 py-2"
              >
                {workspace.tenant.enabledGuaranteeTypes.map((gt) => (
                  <option key={gt} value={gt}>
                    {GUARANTEE_TYPE_LABEL[gt]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-slate-500 mb-1">وصف الضمان / العهدة *</label>
              <textarea
                required
                rows={2}
                value={receiveForm.description}
                onChange={(e) => setReceiveForm({ ...receiveForm, description: e.target.value })}
                placeholder="مثال: مبلغ نقدي في خزنة الأمانات أو حرز ذهبي موصوف..."
                className="w-full rounded-lg border border-slate-200 px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-slate-500 mb-1">القيمة التقديرية</label>
              <input
                type="number"
                min={0}
                value={receiveForm.estimatedValue}
                onChange={(e) =>
                  setReceiveForm({ ...receiveForm, estimatedValue: Number(e.target.value) })
                }
                className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono-nums"
              />
            </div>
            <div>
              <label className="block text-slate-500 mb-1">المسلم (العميل / المندوب)</label>
              <input
                type="text"
                value={receiveForm.deliveredBy}
                onChange={(e) => setReceiveForm({ ...receiveForm, deliveredBy: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2"
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-lg bg-teal-700 py-2.5 font-medium text-white hover:bg-teal-800"
            >
              تسجيل استلام وإقرار الطرفين
            </button>
          </form>

          {/* Guarantees List */}
          <div className="lg:col-span-2 space-y-3">
            {workspace.guarantees.map((g) => {
              const bk = workspace.bookings.find((b) => b.id === g.bookingId);
              const cust = workspace.customers.find((c) => c.id === g.customerId);
              const approvedDamages = workspace.damages.filter(
                (d) => d.bookingId === g.bookingId && d.status === 'approved',
              );
              const approvedDamageTotal = approvedDamages.reduce((s, d) => s + d.repairCost, 0);
              const settlement = workspace.settlements.find((s) => s.guaranteeId === g.id);

              return (
                <div key={g.id} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-sm font-bold text-slate-900 font-mono-nums">
                        {g.guaranteeNumber}
                      </span>
                      <span className="text-xs text-slate-500 mr-2">
                        {GUARANTEE_TYPE_LABEL[g.guaranteeType]} · {bk?.eventName} ({cust?.name})
                      </span>
                    </div>
                    <span className="text-xs font-semibold text-teal-800">
                      {GUARANTEE_STATUS_LABEL[g.status]}
                    </span>
                  </div>

                  <p className="text-xs text-slate-700 leading-relaxed">{g.description}</p>

                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500">
                    <span className="font-mono-nums">
                      القيمة التقديرية: <strong className="text-slate-900">{formatMoney(g.estimatedValue, currency)}</strong>
                    </span>
                    <span>المستلم: {g.receivedBy || 'منتظر'}</span>
                    {approvedDamageTotal > 0 && (
                      <span className="text-rose-700 font-medium font-mono-nums">
                        ضرر معتمد: {formatMoney(approvedDamageTotal, currency)}
                      </span>
                    )}
                  </div>

                  {settlement && (
                    <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs text-slate-700">
                      التسوية: {settlement.returnedDescription} · مخصوم:{' '}
                      <span className="font-mono-nums">{formatMoney(settlement.deductedAmount, currency)}</span> · معاد:{' '}
                      <span className="font-mono-nums">{formatMoney(settlement.returnedAmount, currency)}</span>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
                    <button
                      type="button"
                      onClick={() => setReceiptGuarantee(g)}
                      className="flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-slate-700 hover:bg-slate-50"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>إيصال العهدة</span>
                    </button>

                    {['held', 'inspecting'].includes(g.status) && (
                      <button
                        type="button"
                        onClick={() => {
                          setSettleTarget(g);
                          setDeductAmount(approvedDamageTotal);
                        }}
                        className="rounded-lg bg-teal-700 px-3.5 py-1.5 font-medium text-white hover:bg-teal-800"
                      >
                        تسوية وإرجاع الضمان
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Inspections & Damages Tab */}
      {subTab === 'inspections' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Post-event Inspection Form */}
          <form
            onSubmit={handleSubmitInspection}
            className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ClipboardCheck className="w-4 h-4 text-teal-700" />
                <h3 className="text-sm font-bold text-slate-900">فحص القاعة (يعمل حتى دون إنترنت)</h3>
              </div>
              {!isOnline && <span className="text-[11px] font-medium text-amber-700">وضع محلي</span>}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <select
                value={inspForm.bookingId}
                onChange={(e) => setInspForm({ ...inspForm, bookingId: e.target.value })}
                className="rounded-lg border border-slate-200 px-3 py-2"
              >
                {workspace.bookings.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.bookingNumber} — {b.eventName}
                  </option>
                ))}
              </select>
              <select
                value={inspForm.phase}
                onChange={(e) =>
                  setInspForm({ ...inspForm, phase: e.target.value as 'pre_event' | 'post_event' })
                }
                className="rounded-lg border border-slate-200 px-3 py-2"
              >
                <option value="post_event">فحص ما بعد المناسبة</option>
                <option value="pre_event">فحص ما قبل المناسبة</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              {[
                { key: 'floorsWallsOk', label: 'الأرضيات والجدران سليمة' },
                { key: 'seatingOk', label: 'الكراسي والمجالس سليمة' },
                { key: 'tablesOk', label: 'الطاولات سليمة' },
                { key: 'lightingSoundOk', label: 'الإضاءة والصوتيات سليمة' },
                { key: 'restroomsOk', label: 'دورات المياه نظيفة وسليمة' },
                { key: 'facilitiesOk', label: 'المرافق والمداخل سليمة' },
              ].map((item) => (
                <label key={item.key} className="flex items-center gap-2 text-slate-700">
                  <input
                    type="checkbox"
                    checked={Boolean(inspForm[item.key as keyof typeof inspForm])}
                    onChange={(e) =>
                      setInspForm({ ...inspForm, [item.key]: e.target.checked })
                    }
                  />
                  <span>{item.label}</span>
                </label>
              ))}
            </div>

            <textarea
              rows={2}
              value={inspForm.notes}
              onChange={(e) => setInspForm({ ...inspForm, notes: e.target.value })}
              placeholder="ملاحظات الفاحص..."
              className="w-full rounded-lg border border-slate-200 px-3 py-2"
            />
            <button
              type="submit"
              className="w-full rounded-lg bg-teal-700 py-2 font-medium text-white hover:bg-teal-800"
            >
              {isOnline ? 'حفظ محضر الفحص' : 'حفظ محلياً للمزامنة لاحقاً'}
            </button>
          </form>

          {/* Damage Recording + Approval */}
          <div className="space-y-4">
            <form
              onSubmit={handleRecordDamage}
              className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 text-xs"
            >
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-rose-700" />
                <h3 className="text-sm font-bold text-slate-900">توثيق ضرر بعد المناسبة</h3>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={dmgForm.bookingId}
                  onChange={(e) => setDmgForm({ ...dmgForm, bookingId: e.target.value })}
                  className="rounded-lg border border-slate-200 px-3 py-2"
                >
                  {workspace.bookings.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.bookingNumber} — {b.eventName}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  placeholder="نوع الضرر"
                  value={dmgForm.damageType}
                  onChange={(e) => setDmgForm({ ...dmgForm, damageType: e.target.value })}
                  className="rounded-lg border border-slate-200 px-3 py-2"
                />
                <input
                  type="text"
                  required
                  placeholder="الموقع داخل القاعة"
                  value={dmgForm.location}
                  onChange={(e) => setDmgForm({ ...dmgForm, location: e.target.value })}
                  className="rounded-lg border border-slate-200 px-3 py-2"
                />
                <input
                  type="number"
                  min={0}
                  required
                  placeholder="تكلفة الإصلاح"
                  value={dmgForm.repairCost}
                  onChange={(e) => setDmgForm({ ...dmgForm, repairCost: Number(e.target.value) })}
                  className="rounded-lg border border-slate-200 px-3 py-2 font-mono-nums"
                />
              </div>
              <textarea
                required
                rows={2}
                value={dmgForm.description}
                onChange={(e) => setDmgForm({ ...dmgForm, description: e.target.value })}
                placeholder="وصف الضرر والتوثيق..."
                className="w-full rounded-lg border border-slate-200 px-3 py-2"
              />
              <button
                type="submit"
                className="w-full rounded-lg bg-rose-700 py-2 font-medium text-white hover:bg-rose-800"
              >
                تسجيل الضرر وإرساله للاعتماد
              </button>
            </form>

            {/* Existing Damages Queue */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 text-xs">
              <h4 className="text-sm font-bold text-slate-900">سجل الأضرار واعتماد المسؤول</h4>
              {workspace.damages.length === 0 ? (
                <p className="text-slate-500">لا توجد أضرار مسجلة.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {workspace.damages.map((d) => {
                    const bk = workspace.bookings.find((b) => b.id === d.bookingId);
                    return (
                      <div key={d.id} className="py-3 space-y-1.5">
                        <div className="flex justify-between font-semibold text-slate-900">
                          <span>
                            {d.damageType} ({bk?.bookingNumber})
                          </span>
                          <span className="font-mono-nums text-rose-700">
                            {formatMoney(d.repairCost, currency)}
                          </span>
                        </div>
                        <p className="text-slate-600">{d.description} · {d.location}</p>
                        <div className="flex items-center justify-between pt-1">
                          <span className="text-slate-500">
                            {d.status === 'approved'
                              ? `معتمد من ${d.approvedBy}`
                              : d.status === 'rejected'
                                ? 'مرفوض'
                                : 'بانتظار اعتماد المسؤول'}
                          </span>
                          {d.status === 'pending_approval' && (
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() => handleApproveDamage(d.id, 'approved')}
                                className="rounded bg-teal-700 px-2.5 py-1 text-white hover:bg-teal-800"
                              >
                                اعتماد الخصم
                              </button>
                              <button
                                type="button"
                                onClick={() => handleApproveDamage(d.id, 'rejected')}
                                className="rounded border border-slate-200 px-2.5 py-1 text-slate-700"
                              >
                                رفض
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Settlement Modal */}
      {settleTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 space-y-4 text-xs">
            <h3 className="text-base font-bold text-slate-900">
              تسوية الضمان {settleTarget.guaranteeNumber}
            </h3>
            <p className="text-slate-600">
              القيمة التقديرية للعهدة:{' '}
              <strong className="font-mono-nums">{formatMoney(settleTarget.estimatedValue, currency)}</strong>
            </p>
            <div>
              <label className="block text-slate-500 mb-1">قيمة الخصم (في حال وجود ضرر معتمد فقط)</label>
              <input
                type="number"
                min={0}
                value={deductAmount}
                onChange={(e) => setDeductAmount(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono-nums"
              />
            </div>
            <textarea
              rows={2}
              value={settleNotes}
              onChange={(e) => setSettleNotes(e.target.value)}
              placeholder="ملاحظات التسوية والإرجاع..."
              className="w-full rounded-lg border border-slate-200 px-3 py-2"
            />
            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSettleTarget(null)}
                className="rounded-lg border border-slate-200 px-3 py-2"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={() => handleSettle('partial_deduction')}
                className="rounded-lg border border-rose-600 px-3 py-2 text-rose-700 hover:bg-rose-50"
              >
                خصم معتمد وإعادة المتبقي
              </button>
              <button
                type="button"
                onClick={() => handleSettle('full_return')}
                className="rounded-lg bg-teal-700 px-4 py-2 text-white hover:bg-teal-800"
              >
                إعادة كاملاً
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Printable Guarantee Receipt Modal */}
      {receiptGuarantee && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-7 space-y-4 text-xs">
            <div className="flex items-start justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">سند استلام / تسوية عهدة ضمان</h3>
                <p className="text-slate-500 font-mono-nums">{receiptGuarantee.guaranteeNumber}</p>
              </div>
              <div className="flex gap-2 no-print">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="rounded-lg bg-teal-700 px-3 py-1.5 text-white"
                >
                  طباعة
                </button>
                <button
                  type="button"
                  onClick={() => setReceiptGuarantee(null)}
                  className="rounded-lg border border-slate-200 px-3 py-1.5"
                >
                  إغلاق
                </button>
              </div>
            </div>
            <p><strong>المنشأة:</strong> {workspace.tenant.name}</p>
            <p><strong>نوع الضمان:</strong> {GUARANTEE_TYPE_LABEL[receiptGuarantee.guaranteeType]}</p>
            <p><strong>الوصف:</strong> {receiptGuarantee.description}</p>
            <p><strong>القيمة التقديرية:</strong> <span className="font-mono-nums">{formatMoney(receiptGuarantee.estimatedValue, currency)}</span></p>
            <p><strong>تاريخ الاستلام:</strong> <span className="font-mono-nums">{receiptGuarantee.receivedAt ? formatDateTimeAr(receiptGuarantee.receivedAt) : '—'}</span></p>
            <p><strong>الحالة الحالية:</strong> {GUARANTEE_STATUS_LABEL[receiptGuarantee.status]}</p>
            <p className="text-[11px] text-slate-500 pt-2 border-t border-slate-100">
              تقر المنشأة بأن هذا السند خاص بتوثيق العهدة كضمان مستقل ولا يُعد إيراداً مالياً ولا دفعة من قيمة الإيجار.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
