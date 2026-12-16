import React, { useEffect, useState } from 'react';
import { Building, Plus, RefreshCw, ShieldOff } from 'lucide-react';
import { apiRequest, type ActorSession } from '../lib/apiClient.ts';
import { formatDateAr, formatMoney, SUBSCRIPTION_STATUS_LABEL } from '../lib/formatters.ts';
import type { PlatformOverview } from '../types/marasim.ts';

interface PlatformAdminViewProps {
  session: ActorSession;
  onSwitchTenant: (tenantId: string) => void;
}

export const PlatformAdminView: React.FC<PlatformAdminViewProps> = ({
  session,
  onSwitchTenant,
}) => {
  const [overview, setOverview] = useState<PlatformOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showCreateTenant, setShowCreateTenant] = useState(false);
  const [newTenant, setNewTenant] = useState({
    name: '',
    tradeName: '',
    ownerName: '',
    phone: '',
    email: '',
    city: 'صنعاء',
    currency: 'YER',
  });

  const loadPlatform = async () => {
    setError(null);
    try {
      const data = await apiRequest<PlatformOverview>('/api/platform/overview', {
        ...session,
        role: 'super_admin',
      });
      setOverview(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تحميل بيانات المنصة');
    }
  };

  useEffect(() => {
    void loadPlatform();
  }, []);

  const handleSubAction = async (tenantId: string, action: 'renew' | 'suspend' | 'activate') => {
    setError(null);
    try {
      await apiRequest(
        `/api/platform/subscriptions/${tenantId}/action`,
        { ...session, role: 'super_admin' },
        { method: 'POST', body: JSON.stringify({ action }) },
      );
      await loadPlatform();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تنفيذ الإجراء');
    }
  };

  const handleCreateTenant = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await fetch('/api/tenants', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newTenant),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'تعذر إنشاء المؤسسة');
      setShowCreateTenant(false);
      setNewTenant({
        name: '',
        tradeName: '',
        ownerName: '',
        phone: '',
        email: '',
        city: 'صنعاء',
        currency: 'YER',
      });
      await loadPlatform();
      onSwitchTenant(data.tenant.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر إنشاء المؤسسة');
    }
  };

  if (!overview) {
    return <div className="p-8 text-center text-xs text-slate-500">جاري تحميل لوحة إدارة منصة مراسيم...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">لوحة إدارة منصة مراسيم (SaaS Super Admin)</h2>
          <p className="text-xs text-slate-500 mt-1">
            إدارة المؤسسات المشتركة، الباقات، التجديدات، ومراقبة العزل متعدد المؤسسات
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreateTenant(!showCreateTenant)}
          className="flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800 whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>إنشاء مؤسسة جديدة</span>
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-800">
          {error}
        </div>
      )}

      {showCreateTenant && (
        <form onSubmit={handleCreateTenant} className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 text-xs">
          <h3 className="text-sm font-bold text-slate-900">تأسيس حساب مؤسسة قاعات جديدة</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              required
              placeholder="اسم المؤسسة الرسمي *"
              value={newTenant.name}
              onChange={(e) => setNewTenant({ ...newTenant, name: e.target.value })}
              className="rounded-lg border border-slate-200 px-3 py-2"
            />
            <input
              placeholder="الاسم التجاري"
              value={newTenant.tradeName}
              onChange={(e) => setNewTenant({ ...newTenant, tradeName: e.target.value })}
              className="rounded-lg border border-slate-200 px-3 py-2"
            />
            <input
              required
              placeholder="اسم المالك *"
              value={newTenant.ownerName}
              onChange={(e) => setNewTenant({ ...newTenant, ownerName: e.target.value })}
              className="rounded-lg border border-slate-200 px-3 py-2"
            />
            <input
              required
              placeholder="رقم الهاتف *"
              value={newTenant.phone}
              onChange={(e) => setNewTenant({ ...newTenant, phone: e.target.value })}
              className="rounded-lg border border-slate-200 px-3 py-2 font-mono-nums"
            />
            <input
              placeholder="المدينة"
              value={newTenant.city}
              onChange={(e) => setNewTenant({ ...newTenant, city: e.target.value })}
              className="rounded-lg border border-slate-200 px-3 py-2"
            />
            <select
              value={newTenant.currency}
              onChange={(e) => setNewTenant({ ...newTenant, currency: e.target.value })}
              className="rounded-lg border border-slate-200 px-3 py-2"
            >
              <option value="YER">ريال يمني (YER)</option>
              <option value="SAR">ريال سعودي (SAR)</option>
              <option value="USD">دولار أمريكي (USD)</option>
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowCreateTenant(false)} className="rounded-lg border border-slate-200 px-4 py-2">
              إلغاء
            </button>
            <button type="submit" className="rounded-lg bg-teal-700 px-5 py-2 text-white font-medium">
              إنشاء المؤسسة والانتقال إليها
            </button>
          </div>
        </form>
      )}

      {/* Platform KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs text-slate-500">إجمالي المؤسسات</p>
          <p className="mt-2 text-2xl font-bold font-mono-nums text-slate-900">{overview.stats.totalTenants}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs text-slate-500">المؤسسات النشطة</p>
          <p className="mt-2 text-2xl font-bold font-mono-nums text-emerald-700">{overview.stats.activeTenants}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs text-slate-500">عوائد الاشتراكات الشهرية</p>
          <p className="mt-2 text-2xl font-bold font-mono-nums text-teal-800">
            {formatMoney(overview.stats.totalMonthlyRevenue, 'YER')}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs text-slate-500">إجمالي الحجوزات بالمنصة</p>
          <p className="mt-2 text-2xl font-bold font-mono-nums text-slate-900">
            {overview.stats.totalBookingsAcrossPlatform}
          </p>
        </div>
      </div>

      {/* Subscribed Tenants Table */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
        <table className="w-full text-right text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
            <tr>
              <th className="px-4 py-3 font-semibold">المؤسسة</th>
              <th className="px-4 py-3 font-semibold">المالك والمدينة</th>
              <th className="px-4 py-3 font-semibold">الباقة</th>
              <th className="px-4 py-3 font-semibold">حالة الاشتراك</th>
              <th className="px-4 py-3 font-semibold">تاريخ الانتهاء</th>
              <th className="px-4 py-3 font-semibold">الإجراءات</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {overview.tenants.map((t) => {
              const sub = overview.subscriptions.find((s) => s.tenantId === t.id);
              const plan = overview.plans.find((p) => p.id === sub?.planId);
              return (
                <tr key={t.id}>
                  <td className="px-4 py-3.5">
                    <div className="flex items-center gap-2 font-semibold text-slate-900">
                      <Building className="w-4 h-4 text-teal-700" />
                      <span>{t.tradeName}</span>
                    </div>
                    <span className="text-[11px] text-slate-500">{t.name}</span>
                  </td>
                  <td className="px-4 py-3.5">
                    <span className="text-slate-800">{t.ownerName}</span>
                    <span className="block text-[11px] text-slate-500">{t.city} · {t.currency}</span>
                  </td>
                  <td className="px-4 py-3.5 text-slate-800">{plan?.name || 'تجريبي'}</td>
                  <td className="px-4 py-3.5 font-semibold text-teal-800">
                    {sub ? SUBSCRIPTION_STATUS_LABEL[sub.status] : 'تجريبي'}
                  </td>
                  <td className="px-4 py-3.5 font-mono-nums text-slate-600">
                    {sub ? formatDateAr(sub.endsAt) : '—'}
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onSwitchTenant(t.id)}
                        className="rounded border border-teal-700 px-2.5 py-1 text-teal-700 hover:bg-teal-50"
                      >
                        فتح مساحة العمل
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSubAction(t.id, 'renew')}
                        className="flex items-center gap-1 rounded border border-slate-200 px-2.5 py-1 text-slate-700 hover:bg-slate-50"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>تجديد</span>
                      </button>
                      {t.status === 'active' ? (
                        <button
                          type="button"
                          onClick={() => handleSubAction(t.id, 'suspend')}
                          className="flex items-center gap-1 rounded border border-rose-200 px-2.5 py-1 text-rose-700 hover:bg-rose-50"
                        >
                          <ShieldOff className="w-3 h-3" />
                          <span>تعليق</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleSubAction(t.id, 'activate')}
                          className="rounded border border-emerald-200 px-2.5 py-1 text-emerald-700 hover:bg-emerald-50"
                        >
                          تفعيل
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Subscription Plans */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {overview.plans.map((p) => (
          <div key={p.id} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
            <div>
              <h3 className="text-base font-bold text-slate-900">{p.name}</h3>
              <p className="text-xs text-slate-500 mt-0.5">{p.audience}</p>
            </div>
            <p className="text-2xl font-bold font-mono-nums text-teal-800">
              {formatMoney(p.priceMonthly, 'YER')}{' '}
              <span className="text-xs font-normal text-slate-500">/ شهرياً</span>
            </p>
            <div className="border-t border-slate-100 pt-3 text-xs text-slate-600 space-y-1">
              <p>الفروع: {p.maxBranches} · القاعات: {p.maxHalls} · المستخدمون: {p.maxUsers}</p>
              <p>مساحة التخزين: {p.storageGb} جيجابايت · تجربة مجانية {p.trialDays} يوماً</p>
              <ul className="pt-2 space-y-1 text-slate-700">
                {p.features.map((f) => (
                  <li key={f}>· {f}</li>
                ))}
              </ul>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
