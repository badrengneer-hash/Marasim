import React, { useState } from 'react';
import { ArrowDownUp, CheckCircle2, Package, Plus, UserCheck } from 'lucide-react';
import { apiRequest, type ActorSession } from '../lib/apiClient.ts';
import { formatDateAr, formatMoney, ROLE_LABEL } from '../lib/formatters.ts';
import { enqueueOfflineOperation } from '../lib/offlineDb.ts';
import type { RoleCode, TenantWorkspaceSnapshot } from '../types/marasim.ts';

interface OperationsViewProps {
  workspace: TenantWorkspaceSnapshot;
  session: ActorSession;
  isOnline: boolean;
  onRefresh: () => Promise<void>;
  onOutboxUpdated: () => Promise<void>;
}

export const OperationsView: React.FC<OperationsViewProps> = ({
  workspace,
  session,
  isOnline,
  onRefresh,
  onOutboxUpdated,
}) => {
  const [subTab, setSubTab] = useState<'tasks' | 'inventory' | 'employees'>('tasks');
  const [error, setError] = useState<string | null>(null);
  const currency = workspace.tenant.currency;

  const [taskTitle, setTaskTitle] = useState('');
  const [taskAssignee, setTaskAssignee] = useState(workspace.employees[0]?.name || session.actorName);
  const [taskPriority, setTaskPriority] = useState<'low' | 'medium' | 'high' | 'urgent'>('medium');

  const [movForm, setMovForm] = useState({
    itemId: workspace.inventoryItems[0]?.id || '',
    movementType: 'in' as 'in' | 'out' | 'adjustment',
    quantity: 5,
    reason: '',
  });

  const [empForm, setEmpForm] = useState({
    name: '',
    phone: '',
    email: '',
    jobTitle: '',
    roleCode: 'receptionist' as RoleCode,
  });

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest('/api/tasks', session, {
        method: 'POST',
        body: JSON.stringify({
          title: taskTitle,
          assigneeName: taskAssignee,
          priority: taskPriority,
          dueAt: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
        }),
      });
      setTaskTitle('');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر إضافة المهمة');
    }
  };

  const handleCompleteTask = async (taskId: string) => {
    setError(null);
    if (!isOnline) {
      await enqueueOfflineOperation({
        operationId: `tsk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        tenantId: workspace.tenant.id,
        type: 'task.complete',
        payload: { taskId },
        createdAt: new Date().toISOString(),
        status: 'pending',
      });
      await onOutboxUpdated();
      return;
    }
    try {
      await apiRequest(`/api/tasks/${taskId}`, session, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'completed' }),
      });
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تحديث المهمة');
    }
  };

  const handleInventoryMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest(`/api/inventory/${movForm.itemId}/movements`, session, {
        method: 'POST',
        body: JSON.stringify(movForm),
      });
      setMovForm({ ...movForm, reason: '' });
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تسجيل حركة المخزون');
    }
  };

  const handleAddEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest('/api/employees', session, {
        method: 'POST',
        body: JSON.stringify(empForm),
      });
      setEmpForm({ name: '', phone: '', email: '', jobTitle: '', roleCode: 'receptionist' });
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر إضافة الموظف');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">التشغيل والمهام والمخزون والموظفون</h2>
          <p className="text-xs text-slate-500 mt-1">
            توزيع المهام، سجل حركات المخزون الموثقة، الموردون، وصلاحيات فريق العمل
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {[
            { id: 'tasks', label: 'المهام التشغيلية' },
            { id: 'inventory', label: 'المخزون والموردون' },
            { id: 'employees', label: 'الموظفون والصلاحيات' },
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

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-800">
          {error}
        </div>
      )}

      {/* Tasks */}
      {subTab === 'tasks' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form onSubmit={handleAddTask} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 h-fit text-xs">
            <h3 className="text-sm font-bold text-slate-900">إضافة مهمة تشغيلية</h3>
            <input
              required
              type="text"
              placeholder="عنوان المهمة *"
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2"
            />
            <select
              value={taskAssignee}
              onChange={(e) => setTaskAssignee(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2"
            >
              {workspace.employees.map((emp) => (
                <option key={emp.id} value={emp.name}>
                  {emp.name} ({emp.jobTitle})
                </option>
              ))}
            </select>
            <select
              value={taskPriority}
              onChange={(e) => setTaskPriority(e.target.value as typeof taskPriority)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2"
            >
              <option value="low">أولوية منخفضة</option>
              <option value="medium">أولوية متوسطة</option>
              <option value="high">أولوية عالية</option>
              <option value="urgent">عاجل</option>
            </select>
            <button type="submit" className="w-full rounded-lg bg-teal-700 py-2 text-white font-medium hover:bg-teal-800">
              إسناد المهمة
            </button>
          </form>

          <div className="lg:col-span-2 rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
            {workspace.tasks.map((t) => (
              <div key={t.id} className="px-5 py-4 flex items-center justify-between gap-4 text-xs">
                <div>
                  <p className="font-semibold text-slate-900">{t.title}</p>
                  <p className="mt-1 text-slate-500">
                    المسؤول: {t.assigneeName} · الموعد: {formatDateAr(t.dueAt)} · الأولوية: {t.priority}
                  </p>
                </div>
                {t.status === 'completed' ? (
                  <span className="flex items-center gap-1 text-emerald-700 font-medium shrink-0">
                    <CheckCircle2 className="w-4 h-4" />
                    مكتملة
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleCompleteTask(t.id)}
                    className="rounded-lg border border-slate-200 px-3 py-1.5 text-slate-700 hover:bg-slate-50 shrink-0"
                  >
                    إتمام المهمة
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Inventory & Suppliers */}
      {subTab === 'inventory' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <form
              onSubmit={handleInventoryMovement}
              className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 h-fit text-xs"
            >
              <div className="flex items-center gap-2">
                <ArrowDownUp className="w-4 h-4 text-teal-700" />
                <h3 className="text-sm font-bold text-slate-900">تسجيل حركة مخزنية موثقة</h3>
              </div>
              <p className="text-[11px] text-slate-500">
                لا يعدل الرصيد مباشرة أبداً؛ تتم كافة التغييرات عبر حركات التوريد والصرف والتسوية.
              </p>
              <select
                value={movForm.itemId}
                onChange={(e) => setMovForm({ ...movForm, itemId: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2"
              >
                {workspace.inventoryItems.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.name} (المتوفر: {i.quantity} {i.unit})
                  </option>
                ))}
              </select>
              <select
                value={movForm.movementType}
                onChange={(e) =>
                  setMovForm({ ...movForm, movementType: e.target.value as 'in' | 'out' | 'adjustment' })
                }
                className="w-full rounded-lg border border-slate-200 px-3 py-2"
              >
                <option value="in">توريد للمخزن (+)</option>
                <option value="out">صرف لمناسبة (-)</option>
                <option value="adjustment">تسوية جردية (=)</option>
              </select>
              <input
                type="number"
                min={1}
                required
                value={movForm.quantity}
                onChange={(e) => setMovForm({ ...movForm, quantity: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono-nums"
              />
              <input
                type="text"
                required
                placeholder="السبب / المرجع *"
                value={movForm.reason}
                onChange={(e) => setMovForm({ ...movForm, reason: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2"
              />
              <button type="submit" className="w-full rounded-lg bg-teal-700 py-2 text-white font-medium hover:bg-teal-800">
                اعتماد الحركة
              </button>
            </form>

            <div className="lg:col-span-2 space-y-4">
              <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-4 py-3 font-semibold">الصنف</th>
                      <th className="px-4 py-3 font-semibold">التصنيف</th>
                      <th className="px-4 py-3 font-semibold">الموقع</th>
                      <th className="px-4 py-3 font-semibold">الرصيد الحالي</th>
                      <th className="px-4 py-3 font-semibold">تكلفة الوحدة</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {workspace.inventoryItems.map((it) => {
                      const low = it.quantity <= it.minThreshold;
                      return (
                        <tr key={it.id}>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2">
                              <Package className="w-3.5 h-3.5 text-slate-400" />
                              <span className="font-semibold text-slate-900">{it.name}</span>
                            </div>
                            <span className="text-[11px] font-mono-nums text-slate-400">{it.sku}</span>
                          </td>
                          <td className="px-4 py-3 text-slate-600">{it.category}</td>
                          <td className="px-4 py-3 text-slate-600">{it.storageLocation}</td>
                          <td className="px-4 py-3 font-mono-nums">
                            <span className={`font-bold ${low ? 'text-rose-700' : 'text-slate-900'}`}>
                              {it.quantity} {it.unit}
                            </span>
                            {low && <span className="block text-[11px] text-rose-600">تحت الحد الأدنى ({it.minThreshold})</span>}
                          </td>
                          <td className="px-4 py-3 font-mono-nums text-slate-700">
                            {formatMoney(it.unitCost, currency)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <h4 className="text-sm font-bold text-slate-900 mb-3">الموردون المعتمدون</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  {workspace.suppliers.map((sup) => (
                    <div key={sup.id} className="rounded-lg border border-slate-200 p-3">
                      <p className="font-semibold text-slate-900">{sup.name}</p>
                      <p className="text-slate-500 mt-0.5">{sup.supplyType} · {sup.address}</p>
                      <p className="font-mono-nums text-slate-700 mt-1">{sup.phone}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Employees & RBAC */}
      {subTab === 'employees' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form onSubmit={handleAddEmployee} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 h-fit text-xs">
            <div className="flex items-center gap-2">
              <Plus className="w-4 h-4 text-teal-700" />
              <h3 className="text-sm font-bold text-slate-900">إضافة موظف وتعيين الدور</h3>
            </div>
            <input
              required
              placeholder="الاسم الكامل *"
              value={empForm.name}
              onChange={(e) => setEmpForm({ ...empForm, name: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2"
            />
            <input
              required
              placeholder="رقم الهاتف *"
              value={empForm.phone}
              onChange={(e) => setEmpForm({ ...empForm, phone: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono-nums"
            />
            <input
              placeholder="المسمى الوظيفي"
              value={empForm.jobTitle}
              onChange={(e) => setEmpForm({ ...empForm, jobTitle: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2"
            />
            <select
              value={empForm.roleCode}
              onChange={(e) => setEmpForm({ ...empForm, roleCode: e.target.value as RoleCode })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2"
            >
              {(['owner', 'branch_manager', 'booking_agent', 'accountant', 'hall_supervisor', 'receptionist', 'setup_staff'] as RoleCode[]).map(
                (r) => (
                  <option key={r} value={r}>
                    {ROLE_LABEL[r]}
                  </option>
                ),
              )}
            </select>
            <button type="submit" className="w-full rounded-lg bg-teal-700 py-2 text-white font-medium hover:bg-teal-800">
              إضافة الموظف
            </button>
          </form>

          <div className="lg:col-span-2 rounded-xl border border-slate-200 bg-white overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold">الموظف</th>
                  <th className="px-4 py-3 font-semibold">المسمى الوظيفي</th>
                  <th className="px-4 py-3 font-semibold">الدور والصلاحية</th>
                  <th className="px-4 py-3 font-semibold">الهاتف</th>
                  <th className="px-4 py-3 font-semibold">تاريخ التعيين</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {workspace.employees.map((emp) => (
                  <tr key={emp.id}>
                    <td className="px-4 py-3 font-semibold text-slate-900 flex items-center gap-2">
                      <UserCheck className="w-3.5 h-3.5 text-teal-700" />
                      <span>{emp.name}</span>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{emp.jobTitle}</td>
                    <td className="px-4 py-3 font-medium text-teal-800">{ROLE_LABEL[emp.roleCode]}</td>
                    <td className="px-4 py-3 font-mono-nums text-slate-600">{emp.phone}</td>
                    <td className="px-4 py-3 font-mono-nums text-slate-500">{emp.hiredAt}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
