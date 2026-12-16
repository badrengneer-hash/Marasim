import React, { useState } from 'react';
import { Download, Printer, Save } from 'lucide-react';
import { apiRequest, type ActorSession } from '../lib/apiClient.ts';
import {
  BOOKING_STATUS_LABEL,
  exportRowsToCsv,
  formatDateTimeAr,
  formatMoney,
  GUARANTEE_STATUS_LABEL,
  GUARANTEE_TYPE_LABEL,
} from '../lib/formatters.ts';
import { computeBookingFinancials } from '../lib/metrics.ts';
import type { GuaranteeType, TenantWorkspaceSnapshot } from '../types/marasim.ts';

interface ReportsSettingsViewProps {
  workspace: TenantWorkspaceSnapshot;
  session: ActorSession;
  onRefresh: () => Promise<void>;
}

export const ReportsSettingsView: React.FC<ReportsSettingsViewProps> = ({
  workspace,
  session,
  onRefresh,
}) => {
  const [subTab, setSubTab] = useState<'reports' | 'settings' | 'audit'>('reports');
  const [settingsForm, setSettingsForm] = useState({
    tradeName: workspace.tenant.tradeName,
    city: workspace.tenant.city,
    currency: workspace.tenant.currency,
    holdExpiryHours: workspace.tenant.holdExpiryHours,
    cancellationPolicy: workspace.tenant.cancellationPolicy,
    guaranteePolicy: workspace.tenant.guaranteePolicy,
    enabledGuaranteeTypes: workspace.tenant.enabledGuaranteeTypes,
  });
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const currency = workspace.tenant.currency;

  const totalBookingValue = workspace.bookings
    .filter((b) => b.status !== 'cancelled')
    .reduce((s, b) => s + b.totalAmount, 0);
  const totalCollected = workspace.bookings.reduce(
    (s, b) => s + computeBookingFinancials(b, workspace.payments, workspace.refunds).netPaid,
    0,
  );
  const totalRefunded = workspace.refunds.reduce((s, r) => s + r.amount, 0);
  const totalDiscounts = workspace.bookings.reduce((s, b) => s + b.discountAmount, 0);
  const totalExpenses = workspace.expenses.reduce((s, e) => s + e.amount, 0);
  const operatingNet = totalCollected - totalExpenses;

  const handleExportBookingsCsv = () => {
    exportRowsToCsv(
      `marasim-bookings-${workspace.tenant.id}.csv`,
      ['رقم الحجز', 'المناسبة', 'القاعة', 'التاريخ', 'الإجمالي', 'المدفوع', 'المتبقي', 'الحالة'],
      workspace.bookings.map((b) => {
        const hall = workspace.halls.find((h) => h.id === b.hallId);
        const fin = computeBookingFinancials(b, workspace.payments, workspace.refunds);
        return [
          b.bookingNumber,
          b.eventName,
          hall?.name || '',
          b.startAt.slice(0, 10),
          b.totalAmount,
          fin.netPaid,
          fin.remaining,
          BOOKING_STATUS_LABEL[b.status],
        ];
      }),
    );
  };

  const handleExportBackupJson = () => {
    const blob = new Blob([JSON.stringify(workspace, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `marasim-backup-${workspace.tenant.id}-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaveMessage(null);
    try {
      await apiRequest('/api/tenant/settings', session, {
        method: 'PATCH',
        body: JSON.stringify(settingsForm),
      });
      setSaveMessage('تم حفظ إعدادات المؤسسة وسياسات الحجز والضمانات بنجاح.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حفظ الإعدادات');
    }
  };

  const toggleGuaranteeType = (gt: GuaranteeType) => {
    const exists = settingsForm.enabledGuaranteeTypes.includes(gt);
    const next = exists
      ? settingsForm.enabledGuaranteeTypes.filter((x) => x !== gt)
      : [...settingsForm.enabledGuaranteeTypes, gt];
    if (next.length > 0) {
      setSettingsForm({ ...settingsForm, enabledGuaranteeTypes: next });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">التقارير وإعدادات المؤسسة وسجل التدقيق</h2>
          <p className="text-xs text-slate-500 mt-1">
            تقارير الحجوزات والمالية والضمانات مع التصدير إلى CSV والنسخ الاحتياطي
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {[
            { id: 'reports', label: 'التقارير والتصدير' },
            { id: 'settings', label: 'إعدادات المؤسسة' },
            { id: 'audit', label: 'سجل التدقيق' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id as typeof subTab)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md ${
                subTab === t.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {subTab === 'reports' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm font-bold text-slate-900">الملخص المالي والتشغيلي</h3>
            <div className="flex items-center gap-2 no-print">
              <button
                type="button"
                onClick={handleExportBookingsCsv}
                className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Download className="w-3.5 h-3.5 text-teal-700" />
                <span>تصدير CSV (Excel)</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-teal-800"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>طباعة التقرير / PDF</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            {[
              { label: 'قيمة الحجوزات', val: formatMoney(totalBookingValue, currency) },
              { label: 'الإيرادات المحصلة', val: formatMoney(totalCollected, currency) },
              { label: 'الاستردادات', val: formatMoney(totalRefunded, currency) },
              { label: 'الخصومات', val: formatMoney(totalDiscounts, currency) },
              { label: 'المصروفات', val: formatMoney(totalExpenses, currency) },
              { label: 'الصافي التشغيلي', val: formatMoney(operatingNet, currency) },
            ].map((item) => (
              <div key={item.label} className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-[11px] text-slate-500">{item.label}</p>
                <p className="mt-1.5 text-sm font-bold font-mono-nums text-slate-900">{item.val}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
              <h4 className="text-sm font-bold text-slate-900">تقرير إشغال القاعات</h4>
              <div className="divide-y divide-slate-100 text-xs">
                {workspace.halls.map((h) => {
                  const hallBookings = workspace.bookings.filter(
                    (b) => b.hallId === h.id && b.status !== 'cancelled',
                  );
                  const rev = hallBookings.reduce((s, b) => s + b.totalAmount, 0);
                  return (
                    <div key={h.id} className="py-2.5 flex items-center justify-between">
                      <div>
                        <p className="font-semibold text-slate-900">{h.name}</p>
                        <p className="text-slate-500">{hallBookings.length} حجوزات نشطة ومكتملة</p>
                      </div>
                      <span className="font-mono-nums font-bold text-teal-800">
                        {formatMoney(rev, currency)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
              <h4 className="text-sm font-bold text-slate-900">تقرير الضمانات المستقلة</h4>
              <div className="divide-y divide-slate-100 text-xs">
                {workspace.guarantees.map((g) => (
                  <div key={g.id} className="py-2.5 flex items-center justify-between">
                    <div>
                      <p className="font-mono-nums font-semibold text-slate-900">
                        {g.guaranteeNumber} · {GUARANTEE_TYPE_LABEL[g.guaranteeType]}
                      </p>
                      <p className="text-slate-500">{GUARANTEE_STATUS_LABEL[g.status]}</p>
                    </div>
                    <span className="font-mono-nums text-slate-800">
                      {formatMoney(g.estimatedValue, currency)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {subTab === 'settings' && (
        <form onSubmit={handleSaveSettings} className="rounded-xl border border-slate-200 bg-white p-6 space-y-5 text-xs">
          {error && <div className="rounded-lg bg-rose-50 p-3 text-rose-800">{error}</div>}
          {saveMessage && <div className="rounded-lg bg-emerald-50 p-3 text-emerald-800">{saveMessage}</div>}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-slate-500 mb-1">الاسم التجاري للمنشأة</label>
              <input
                type="text"
                value={settingsForm.tradeName}
                onChange={(e) => setSettingsForm({ ...settingsForm, tradeName: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-slate-500 mb-1">المدينة</label>
              <input
                type="text"
                value={settingsForm.city}
                onChange={(e) => setSettingsForm({ ...settingsForm, city: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-slate-500 mb-1">العملة</label>
              <select
                value={settingsForm.currency}
                onChange={(e) =>
                  setSettingsForm({
                    ...settingsForm,
                    currency: e.target.value as 'YER' | 'SAR' | 'USD',
                  })
                }
                className="w-full rounded-lg border border-slate-200 px-3 py-2"
              >
                <option value="YER">ريال يمني (YER)</option>
                <option value="SAR">ريال سعودي (SAR)</option>
                <option value="USD">دولار أمريكي (USD)</option>
              </select>
            </div>
            <div>
              <label className="block text-slate-500 mb-1">مهلة الحجز المبدئي (ساعة)</label>
              <input
                type="number"
                min={1}
                max={168}
                value={settingsForm.holdExpiryHours}
                onChange={(e) =>
                  setSettingsForm({ ...settingsForm, holdExpiryHours: Number(e.target.value) })
                }
                className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono-nums"
              />
            </div>
          </div>

          <div className="space-y-2">
            <p className="font-semibold text-slate-800">أنواع الضمانات المفعلة وفق سياسة المنشأة</p>
            <div className="flex flex-wrap gap-4">
              {(['cash', 'gold', 'weapon', 'other'] as GuaranteeType[]).map((gt) => (
                <label key={gt} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={settingsForm.enabledGuaranteeTypes.includes(gt)}
                    onChange={() => toggleGuaranteeType(gt)}
                  />
                  <span>{GUARANTEE_TYPE_LABEL[gt]}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-slate-500 mb-1">سياسة الإلغاء</label>
              <textarea
                rows={3}
                value={settingsForm.cancellationPolicy}
                onChange={(e) =>
                  setSettingsForm({ ...settingsForm, cancellationPolicy: e.target.value })
                }
                className="w-full rounded-lg border border-slate-200 px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-slate-500 mb-1">سياسة الضمان والأضرار</label>
              <textarea
                rows={3}
                value={settingsForm.guaranteePolicy}
                onChange={(e) =>
                  setSettingsForm({ ...settingsForm, guaranteePolicy: e.target.value })
                }
                className="w-full rounded-lg border border-slate-200 px-3 py-2"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={handleExportBackupJson}
              className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-4 py-2 text-slate-700 hover:bg-slate-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>تنزيل نسخة احتياطية كاملة (JSON)</span>
            </button>
            <button
              type="submit"
              className="flex items-center gap-1.5 rounded-lg bg-teal-700 px-5 py-2 font-medium text-white hover:bg-teal-800"
            >
              <Save className="w-3.5 h-3.5" />
              <span>حفظ الإعدادات</span>
            </button>
          </div>
        </form>
      )}

      {subTab === 'audit' && (
        <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100 text-xs">
          {workspace.auditLogs.map((log) => (
            <div key={log.id} className="px-5 py-3.5 flex items-center justify-between gap-4">
              <div>
                <p className="font-semibold text-slate-900">{log.details}</p>
                <p className="text-slate-500 mt-0.5">
                  المنفذ: {log.actorName} · الإجراء: <span className="font-mono-nums">{log.action}</span>
                </p>
              </div>
              <span className="font-mono-nums text-slate-400 shrink-0">
                {formatDateTimeAr(log.createdAt)}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
