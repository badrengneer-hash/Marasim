import React, { useState } from 'react';
import { Archive, Building2, Check, Plus, Settings2, Users } from 'lucide-react';
import { apiRequest, type ActorSession } from '../lib/apiClient.ts';
import { formatMoney, LAYOUT_LABEL } from '../lib/formatters.ts';
import type { Hall, LayoutType, TenantWorkspaceSnapshot } from '../types/marasim.ts';

interface BranchesHallsViewProps {
  workspace: TenantWorkspaceSnapshot;
  session: ActorSession;
  onRefresh: () => Promise<void>;
}

export const BranchesHallsView: React.FC<BranchesHallsViewProps> = ({
  workspace,
  session,
  onRefresh,
}) => {
  const [subTab, setSubTab] = useState<'halls' | 'branches' | 'packages' | 'customers'>('halls');
  const [editingHall, setEditingHall] = useState<Hall | null>(null);
  const [showNewHall, setShowNewHall] = useState(false);
  const [showNewBranch, setShowNewBranch] = useState(false);
  const [showNewCustomer, setShowNewCustomer] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const currency = workspace.tenant.currency;

  const [newBranch, setNewBranch] = useState({
    name: '',
    city: workspace.tenant.city,
    address: '',
    phone: '',
    managerName: '',
  });

  const [newHall, setNewHall] = useState({
    branchId: workspace.branches[0]?.id || '',
    name: '',
    maxCapacity: 350,
    areaSqm: 500,
    basePrice: 280000,
    setupMinutes: 90,
    cleanupMinutes: 60,
    bufferMinutes: 30,
    supportsChairs: true,
    supportsMajlis: true,
    defaultLayout: 'chairs' as LayoutType,
    chairCount: 350,
    majlisUnits: 25,
    setupCost: 15000,
    description: '',
  });

  const [newCustomer, setNewCustomer] = useState({
    name: '',
    phone: '',
    altPhone: '',
    address: '',
    notes: '',
  });

  const handleCreateBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest('/api/branches', session, {
        method: 'POST',
        body: JSON.stringify(newBranch),
      });
      setShowNewBranch(false);
      setNewBranch({ name: '', city: workspace.tenant.city, address: '', phone: '', managerName: '' });
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر إضافة الفرع');
    }
  };

  const handleToggleBranchStatus = async (branchId: string, status: string) => {
    setError(null);
    try {
      await apiRequest(`/api/branches/${branchId}/status`, session, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تحديث الفرع');
    }
  };

  const handleCreateHall = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest('/api/halls', session, {
        method: 'POST',
        body: JSON.stringify({
          branchId: newHall.branchId,
          name: newHall.name,
          maxCapacity: newHall.maxCapacity,
          areaSqm: newHall.areaSqm,
          basePrice: newHall.basePrice,
          setupMinutes: newHall.setupMinutes,
          cleanupMinutes: newHall.cleanupMinutes,
          bufferMinutes: newHall.bufferMinutes,
          description: newHall.description,
          layout: {
            supportsChairs: newHall.supportsChairs,
            supportsMajlis: newHall.supportsMajlis,
            defaultLayout: newHall.defaultLayout,
            chairCount: newHall.chairCount,
            majlisUnits: newHall.majlisUnits,
            setupCost: newHall.setupCost,
          },
        }),
      });
      setShowNewHall(false);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر إضافة القاعة');
    }
  };

  const handleSaveHallLayout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingHall) return;
    setError(null);
    try {
      await apiRequest(`/api/halls/${editingHall.id}`, session, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editingHall.name,
          basePrice: editingHall.basePrice,
          maxCapacity: editingHall.maxCapacity,
          setupMinutes: editingHall.setupMinutes,
          cleanupMinutes: editingHall.cleanupMinutes,
          bufferMinutes: editingHall.bufferMinutes,
          status: editingHall.status,
          layout: editingHall.layout,
        }),
      });
      setEditingHall(null);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تحديث إعدادات القاعة');
    }
  };

  const handleCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest('/api/customers', session, {
        method: 'POST',
        body: JSON.stringify(newCustomer),
      });
      setShowNewCustomer(false);
      setNewCustomer({ name: '', phone: '', altPhone: '', address: '', notes: '' });
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر إضافة العميل');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">الفروع والقاعات والفرش والعملاء</h2>
          <p className="text-xs text-slate-500 mt-1">
            إعدادات مستقلة لكل قاعة، دعم الكراسي والمجلس، والباقات والخدمات وقاعدة العملاء
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
          {[
            { id: 'halls', label: 'القاعات والفرش' },
            { id: 'branches', label: 'الفروع' },
            { id: 'packages', label: 'الباقات والخدمات' },
            { id: 'customers', label: 'العملاء' },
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

      {/* Halls & Layout Settings */}
      {subTab === 'halls' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setShowNewHall(!showNewHall)}
              className="flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800"
            >
              <Plus className="w-4 h-4" />
              <span>إضافة قاعة جديدة</span>
            </button>
          </div>

          {showNewHall && (
            <form onSubmit={handleCreateHall} className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
              <h3 className="text-sm font-semibold text-slate-900">إضافة قاعة وإعداد الفرش</h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <select
                  value={newHall.branchId}
                  onChange={(e) => setNewHall({ ...newHall, branchId: e.target.value })}
                  className="rounded-lg border border-slate-200 px-3 py-2"
                >
                  {workspace.branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
                <input
                  required
                  type="text"
                  placeholder="اسم القاعة *"
                  value={newHall.name}
                  onChange={(e) => setNewHall({ ...newHall, name: e.target.value })}
                  className="rounded-lg border border-slate-200 px-3 py-2"
                />
                <input
                  required
                  type="number"
                  placeholder="السعر الأساسي"
                  value={newHall.basePrice}
                  onChange={(e) => setNewHall({ ...newHall, basePrice: Number(e.target.value) })}
                  className="rounded-lg border border-slate-200 px-3 py-2 font-mono-nums"
                />
                <input
                  type="number"
                  placeholder="السعة القصوى"
                  value={newHall.maxCapacity}
                  onChange={(e) => setNewHall({ ...newHall, maxCapacity: Number(e.target.value) })}
                  className="rounded-lg border border-slate-200 px-3 py-2 font-mono-nums"
                />
                <label className="flex items-center gap-2 px-2">
                  <input
                    type="checkbox"
                    checked={newHall.supportsChairs}
                    onChange={(e) => setNewHall({ ...newHall, supportsChairs: e.target.checked })}
                  />
                  <span>تدعم نظام الكراسي</span>
                </label>
                <label className="flex items-center gap-2 px-2">
                  <input
                    type="checkbox"
                    checked={newHall.supportsMajlis}
                    onChange={(e) => setNewHall({ ...newHall, supportsMajlis: e.target.checked })}
                  />
                  <span>تدعم نظام المجلس</span>
                </label>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowNewHall(false)}
                  className="rounded-lg border border-slate-200 px-4 py-1.5 text-xs"
                >
                  إلغاء
                </button>
                <button type="submit" className="rounded-lg bg-teal-700 px-4 py-1.5 text-xs text-white">
                  حفظ القاعة
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {workspace.halls.map((h) => {
              const branch = workspace.branches.find((b) => b.id === h.branchId);
              return (
                <div key={h.id} className="rounded-xl border border-slate-200 bg-white overflow-hidden flex flex-col">
                  <div className="aspect-[4/3] w-full bg-slate-100 relative overflow-hidden">
                    <img
                      src={h.imageUrl}
                      alt={h.name}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-base font-bold text-slate-900">{h.name}</h3>
                        <span className="text-xs font-mono-nums text-slate-500">{h.code}</span>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        {branch?.name} · سعة {h.maxCapacity} ضيف · {h.areaSqm} م²
                      </p>
                      <p className="mt-2 text-xs text-slate-600 leading-relaxed">{h.description}</p>

                      <div className="mt-4 pt-3 border-t border-slate-100 text-xs space-y-1.5">
                        <div className="flex justify-between">
                          <span className="text-slate-500">السعر الأساسي</span>
                          <span className="font-mono-nums font-bold text-teal-800">
                            {formatMoney(h.basePrice, currency)}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-500">الفرش المدعوم</span>
                          <span className="font-medium text-slate-800">
                            {h.layout.supportsChairs && h.layout.supportsMajlis
                              ? 'كراسي ومجلس'
                              : h.layout.supportsChairs
                                ? 'كراسي فقط'
                                : 'مجلس فقط'}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-500">الافتراضي</span>
                          <span className="text-slate-800">{LAYOUT_LABEL[h.layout.defaultLayout]}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-500">التجهيز والتنظيف</span>
                          <span className="font-mono-nums text-slate-700">
                            {h.setupMinutes}د تجهيز · {h.cleanupMinutes}د تنظيف
                          </span>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setEditingHall(JSON.parse(JSON.stringify(h)))}
                      className="w-full flex items-center justify-center gap-2 rounded-lg border border-slate-200 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Settings2 className="w-3.5 h-3.5" />
                      <span>إعداد الفرش والتشغيل</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Branches */}
      {subTab === 'branches' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setShowNewBranch(!showNewBranch)}
              className="flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800"
            >
              <Plus className="w-4 h-4" />
              <span>إضافة فرع</span>
            </button>
          </div>

          {showNewBranch && (
            <form onSubmit={handleCreateBranch} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <input
                  required
                  type="text"
                  placeholder="اسم الفرع *"
                  value={newBranch.name}
                  onChange={(e) => setNewBranch({ ...newBranch, name: e.target.value })}
                  className="rounded-lg border border-slate-200 px-3 py-2"
                />
                <input
                  required
                  type="text"
                  placeholder="المدينة *"
                  value={newBranch.city}
                  onChange={(e) => setNewBranch({ ...newBranch, city: e.target.value })}
                  className="rounded-lg border border-slate-200 px-3 py-2"
                />
                <input
                  type="text"
                  placeholder="مدير الفرع"
                  value={newBranch.managerName}
                  onChange={(e) => setNewBranch({ ...newBranch, managerName: e.target.value })}
                  className="rounded-lg border border-slate-200 px-3 py-2"
                />
                <input
                  type="text"
                  placeholder="العنوان"
                  value={newBranch.address}
                  onChange={(e) => setNewBranch({ ...newBranch, address: e.target.value })}
                  className="rounded-lg border border-slate-200 px-3 py-2 sm:col-span-2"
                />
                <input
                  type="text"
                  placeholder="الهاتف"
                  value={newBranch.phone}
                  onChange={(e) => setNewBranch({ ...newBranch, phone: e.target.value })}
                  className="rounded-lg border border-slate-200 px-3 py-2"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button type="submit" className="rounded-lg bg-teal-700 px-4 py-1.5 text-xs text-white">
                  حفظ الفرع
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {workspace.branches.map((br) => {
              const hallCount = workspace.halls.filter((h) => h.branchId === br.id).length;
              return (
                <div key={br.id} className="rounded-xl border border-slate-200 bg-white p-5 flex items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Building2 className="w-4 h-4 text-teal-700" />
                      <h3 className="text-sm font-bold text-slate-900">{br.name}</h3>
                      <span className="text-xs font-mono-nums text-slate-400">{br.code}</span>
                    </div>
                    <p className="text-xs text-slate-500">
                      {br.city} · {br.address}
                    </p>
                    <p className="text-xs text-slate-600">
                      المدير: {br.managerName || '—'} · الهاتف: <span className="font-mono-nums">{br.phone}</span> · {hallCount} قاعات
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      handleToggleBranchStatus(br.id, br.status === 'active' ? 'archived' : 'active')
                    }
                    className="flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-50 shrink-0"
                  >
                    <Archive className="w-3.5 h-3.5" />
                    <span>{br.status === 'active' ? 'أرشفة' : 'تفعيل'}</span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Packages & Add-ons */}
      {subTab === 'packages' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
            <h3 className="text-sm font-bold text-slate-900">الباقات المعتمدة</h3>
            <div className="divide-y divide-slate-100">
              {workspace.packages.map((p) => (
                <div key={p.id} className="py-3.5 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-slate-900">{p.name}</span>
                    <span className="font-mono-nums text-sm font-bold text-teal-800">
                      {formatMoney(p.price, currency)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600">{p.description}</p>
                  <p className="text-[11px] text-slate-500">
                    تشمل: {p.includedServices.join(' · ')}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
            <h3 className="text-sm font-bold text-slate-900">الخدمات الإضافية</h3>
            <div className="divide-y divide-slate-100">
              {workspace.services.map((s) => (
                <div key={s.id} className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-slate-900">{s.name}</p>
                    <p className="text-[11px] text-slate-500">
                      {s.category} · {s.pricingMode === 'per_unit' ? 'بالوحدة' : 'سعر ثابت'}
                    </p>
                  </div>
                  <div className="text-left font-mono-nums">
                    <p className="text-xs font-bold text-slate-900">{formatMoney(s.price, currency)}</p>
                    <p className="text-[11px] text-slate-400">تكلفة: {formatMoney(s.estimatedCost, currency)}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Customers */}
      {subTab === 'customers' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setShowNewCustomer(!showNewCustomer)}
              className="flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800"
            >
              <Users className="w-4 h-4" />
              <span>إضافة عميل</span>
            </button>
          </div>

          {showNewCustomer && (
            <form onSubmit={handleCreateCustomer} className="rounded-xl border border-slate-200 bg-white p-5 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <input
                required
                placeholder="اسم العميل *"
                value={newCustomer.name}
                onChange={(e) => setNewCustomer({ ...newCustomer, name: e.target.value })}
                className="rounded-lg border border-slate-200 px-3 py-2"
              />
              <input
                required
                placeholder="الهاتف *"
                value={newCustomer.phone}
                onChange={(e) => setNewCustomer({ ...newCustomer, phone: e.target.value })}
                className="rounded-lg border border-slate-200 px-3 py-2"
              />
              <input
                placeholder="العنوان"
                value={newCustomer.address}
                onChange={(e) => setNewCustomer({ ...newCustomer, address: e.target.value })}
                className="rounded-lg border border-slate-200 px-3 py-2"
              />
              <button type="submit" className="rounded-lg bg-teal-700 px-4 py-2 text-white sm:col-span-3 sm:w-fit">
                حفظ العميل
              </button>
            </form>
          )}

          <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold">العميل</th>
                  <th className="px-4 py-3 font-semibold">الهاتف</th>
                  <th className="px-4 py-3 font-semibold">العنوان</th>
                  <th className="px-4 py-3 font-semibold">عدد الحجوزات</th>
                  <th className="px-4 py-3 font-semibold">ملاحظات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {workspace.customers.map((c) => {
                  const count = workspace.bookings.filter((b) => b.customerId === c.id).length;
                  return (
                    <tr key={c.id}>
                      <td className="px-4 py-3 font-semibold text-slate-900">{c.name}</td>
                      <td className="px-4 py-3 font-mono-nums text-slate-700">
                        {c.phone} {c.altPhone ? ` / ${c.altPhone}` : ''}
                      </td>
                      <td className="px-4 py-3 text-slate-600">{c.address || '—'}</td>
                      <td className="px-4 py-3 font-mono-nums">{count}</td>
                      <td className="px-4 py-3 text-slate-500">{c.notes || '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Hall Layout & Settings Editor Modal */}
      {editingHall && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleSaveHallLayout}
            className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 space-y-4"
          >
            <h3 className="text-base font-bold text-slate-900">إعدادات القاعة والفرش: {editingHall.name}</h3>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-slate-500 mb-1">السعر الأساسي</label>
                <input
                  type="number"
                  value={editingHall.basePrice}
                  onChange={(e) =>
                    setEditingHall({ ...editingHall, basePrice: Number(e.target.value) })
                  }
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono-nums"
                />
              </div>
              <div>
                <label className="block text-slate-500 mb-1">حالة التشغيل</label>
                <select
                  value={editingHall.status}
                  onChange={(e) =>
                    setEditingHall({
                      ...editingHall,
                      status: e.target.value as Hall['status'],
                    })
                  }
                  className="w-full rounded-lg border border-slate-200 px-3 py-2"
                >
                  <option value="operational">قيد التشغيل</option>
                  <option value="maintenance">صيانة</option>
                  <option value="archived">مؤرشفة</option>
                </select>
              </div>
              <div>
                <label className="block text-slate-500 mb-1">مدة التجهيز (دقيقة)</label>
                <input
                  type="number"
                  value={editingHall.setupMinutes}
                  onChange={(e) =>
                    setEditingHall({ ...editingHall, setupMinutes: Number(e.target.value) })
                  }
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono-nums"
                />
              </div>
              <div>
                <label className="block text-slate-500 mb-1">مدة التنظيف (دقيقة)</label>
                <input
                  type="number"
                  value={editingHall.cleanupMinutes}
                  onChange={(e) =>
                    setEditingHall({ ...editingHall, cleanupMinutes: Number(e.target.value) })
                  }
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono-nums"
                />
              </div>
            </div>

            <div className="border-t border-slate-100 pt-3 space-y-3 text-xs">
              <p className="font-semibold text-slate-800">خيارات الفرش المتاحة في القاعة</p>
              <div className="flex items-center gap-6">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={editingHall.layout.supportsChairs}
                    onChange={(e) =>
                      setEditingHall({
                        ...editingHall,
                        layout: { ...editingHall.layout, supportsChairs: e.target.checked },
                      })
                    }
                  />
                  <span>كراسي</span>
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={editingHall.layout.supportsMajlis}
                    onChange={(e) =>
                      setEditingHall({
                        ...editingHall,
                        layout: { ...editingHall.layout, supportsMajlis: e.target.checked },
                      })
                    }
                  />
                  <span>مجلس</span>
                </label>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-slate-500 mb-1">الفرش الافتراضي</label>
                  <select
                    value={editingHall.layout.defaultLayout}
                    onChange={(e) =>
                      setEditingHall({
                        ...editingHall,
                        layout: {
                          ...editingHall.layout,
                          defaultLayout: e.target.value as LayoutType,
                        },
                      })
                    }
                    className="w-full rounded-lg border border-slate-200 px-2 py-1.5"
                  >
                    {editingHall.layout.supportsChairs && <option value="chairs">كراسي</option>}
                    {editingHall.layout.supportsMajlis && <option value="majlis">مجلس</option>}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">عدد الكراسي</label>
                  <input
                    type="number"
                    disabled={!editingHall.layout.supportsChairs}
                    value={editingHall.layout.chairCount}
                    onChange={(e) =>
                      setEditingHall({
                        ...editingHall,
                        layout: { ...editingHall.layout, chairCount: Number(e.target.value) },
                      })
                    }
                    className="w-full rounded-lg border border-slate-200 px-2 py-1.5 font-mono-nums disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">وحدات المجلس</label>
                  <input
                    type="number"
                    disabled={!editingHall.layout.supportsMajlis}
                    value={editingHall.layout.majlisUnits}
                    onChange={(e) =>
                      setEditingHall({
                        ...editingHall,
                        layout: { ...editingHall.layout, majlisUnits: Number(e.target.value) },
                      })
                    }
                    className="w-full rounded-lg border border-slate-200 px-2 py-1.5 font-mono-nums disabled:bg-slate-100"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setEditingHall(null)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800"
              >
                <Check className="w-3.5 h-3.5" />
                <span>حفظ الإعدادات</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
