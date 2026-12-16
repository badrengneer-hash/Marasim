import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import {
  BOOKING_STATUS_LABEL,
  formatDateAr,
  formatTimeAr,
} from '../lib/formatters.ts';
import type { BookingStatus, TenantWorkspaceSnapshot } from '../types/marasim.ts';

interface CalendarViewProps {
  workspace: TenantWorkspaceSnapshot;
  selectedBranchId: string;
  onSelectBooking: (id: string) => void;
  onOpenNewBooking: () => void;
}

const STATUS_SURFACE: Record<BookingStatus, string> = {
  confirmed: 'bg-emerald-50 border-emerald-200 text-emerald-900',
  tentative: 'bg-amber-50 border-amber-200 text-amber-900',
  cancelled: 'bg-rose-50 border-rose-200 text-rose-900',
  in_progress: 'bg-sky-50 border-sky-200 text-sky-900',
  completed: 'bg-slate-100 border-slate-200 text-slate-700',
  expired: 'bg-slate-50 border-slate-200 text-slate-500',
};

export const CalendarView: React.FC<CalendarViewProps> = ({
  workspace,
  selectedBranchId,
  onSelectBooking,
  onOpenNewBooking,
}) => {
  const [viewMode, setViewMode] = useState<'month' | 'week' | 'day' | 'hall'>('week');
  const [anchorDate, setAnchorDate] = useState(() => new Date());
  const [hallFilter, setHallFilter] = useState<string>('all');

  const halls = useMemo(
    () =>
      workspace.halls.filter(
        (h) =>
          h.status !== 'archived' &&
          (selectedBranchId === 'all' || h.branchId === selectedBranchId),
      ),
    [workspace.halls, selectedBranchId],
  );

  const visibleBookings = useMemo(() => {
    return workspace.bookings.filter((b) => {
      if (selectedBranchId !== 'all' && b.branchId !== selectedBranchId) return false;
      if (hallFilter !== 'all' && b.hallId !== hallFilter) return false;
      return true;
    });
  }, [workspace.bookings, selectedBranchId, hallFilter]);

  const shiftDate = (delta: number) => {
    const next = new Date(anchorDate);
    if (viewMode === 'month') next.setMonth(next.getMonth() + delta);
    else if (viewMode === 'week' || viewMode === 'hall') next.setDate(next.getDate() + delta * 7);
    else next.setDate(next.getDate() + delta);
    setAnchorDate(next);
  };

  const weekDays = useMemo(() => {
    const start = new Date(anchorDate);
    start.setDate(start.getDate() - 2);
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return d.toISOString().slice(0, 10);
    });
  }, [anchorDate]);

  const monthDays = useMemo(() => {
    const y = anchorDate.getFullYear();
    const m = anchorDate.getMonth();
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    return Array.from({ length: daysInMonth }, (_, i) => {
      const d = new Date(y, m, i + 1);
      return d.toISOString().slice(0, 10);
    });
  }, [anchorDate]);

  const anchorIso = anchorDate.toISOString().slice(0, 10);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">التقويم وجدول القاعات</h2>
          <p className="text-xs text-slate-500 mt-1">
            عرض متكامل للحجوزات المؤكدة والمبدئية والمناسبات الجارية وأعمال الصيانة
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenNewBooking}
          className="flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800 whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>حجز جديد</span>
        </button>
      </div>

      {/* Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => shiftDate(-1)}
            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
            aria-label="السابق"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setAnchorDate(new Date())}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            اليوم
          </button>
          <button
            type="button"
            onClick={() => shiftDate(1)}
            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
            aria-label="التالي"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <input
            type="date"
            value={anchorIso}
            onChange={(e) => e.target.value && setAnchorDate(new Date(`${e.target.value}T00:00:00`))}
            className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-mono-nums"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={hallFilter}
            onChange={(e) => setHallFilter(e.target.value)}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs"
          >
            <option value="all">جميع القاعات</option>
            {halls.map((h) => (
              <option key={h.id} value={h.id}>
                {h.name}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {[
              { id: 'day', label: 'يومي' },
              { id: 'week', label: 'أسبوعي' },
              { id: 'month', label: 'شهري' },
              { id: 'hall', label: 'حسب القاعة' },
            ].map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => setViewMode(mode.id as typeof viewMode)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  viewMode === mode.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Color Legend (explicit text labels, no hue-only signaling) */}
      <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded border border-emerald-300 bg-emerald-100" />
          مؤكد
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded border border-amber-300 bg-amber-100" />
          مبدئي
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded border border-sky-300 bg-sky-100" />
          مناسبة جارية
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded border border-rose-300 bg-rose-100" />
          ملغى
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded border border-slate-300 bg-slate-200" />
          تجهيز أو صيانة
        </span>
      </div>

      {/* Calendar Views */}
      {viewMode === 'week' && (
        <div className="grid grid-cols-1 md:grid-cols-7 gap-3">
          {weekDays.map((dayStr) => {
            const dayBookings = visibleBookings.filter((b) => b.startAt.slice(0, 10) === dayStr);
            const isToday = dayStr === new Date().toISOString().slice(0, 10);
            return (
              <div
                key={dayStr}
                className={`rounded-xl border bg-white p-3 min-h-[220px] flex flex-col ${
                  isToday ? 'border-teal-600' : 'border-slate-200'
                }`}
              >
                <div className="border-b border-slate-100 pb-2 mb-2">
                  <p className="text-xs font-semibold text-slate-900">{formatDateAr(dayStr)}</p>
                  {isToday && <p className="text-[11px] text-teal-700 font-medium">اليوم</p>}
                </div>
                <div className="space-y-2 flex-1">
                  {dayBookings.length === 0 ? (
                    <p className="text-[11px] text-slate-400">متاح</p>
                  ) : (
                    dayBookings.map((b) => {
                      const hall = workspace.halls.find((h) => h.id === b.hallId);
                      return (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => onSelectBooking(b.id)}
                          className={`w-full text-right rounded-lg border p-2 text-[11px] transition-opacity hover:opacity-90 ${
                            STATUS_SURFACE[b.status]
                          }`}
                        >
                          <p className="font-semibold truncate">{b.eventName}</p>
                          <p className="mt-0.5 truncate">{hall?.name}</p>
                          <p className="mt-0.5 font-mono-nums">
                            {formatTimeAr(b.startAt)} · {BOOKING_STATUS_LABEL[b.status]}
                          </p>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {viewMode === 'month' && (
        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2.5">
          {monthDays.map((dayStr) => {
            const dayBookings = visibleBookings.filter((b) => b.startAt.slice(0, 10) === dayStr);
            return (
              <div key={dayStr} className="rounded-lg border border-slate-200 bg-white p-2.5 min-h-[110px]">
                <p className="text-[11px] font-mono-nums font-semibold text-slate-700 mb-1.5">
                  {dayStr.slice(8)}
                </p>
                <div className="space-y-1">
                  {dayBookings.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => onSelectBooking(b.id)}
                      className={`w-full text-right rounded border px-1.5 py-1 text-[10px] truncate ${
                        STATUS_SURFACE[b.status]
                      }`}
                    >
                      {b.eventName}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {viewMode === 'day' && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900">جدول يوم {formatDateAr(anchorIso)}</h3>
          {visibleBookings.filter((b) => b.startAt.slice(0, 10) === anchorIso).length === 0 ? (
            <p className="text-xs text-slate-500">لا توجد حجوزات مجدولة في هذا اليوم.</p>
          ) : (
            visibleBookings
              .filter((b) => b.startAt.slice(0, 10) === anchorIso)
              .map((b) => {
                const hall = workspace.halls.find((h) => h.id === b.hallId);
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => onSelectBooking(b.id)}
                    className={`w-full text-right rounded-lg border p-3.5 flex items-center justify-between ${
                      STATUS_SURFACE[b.status]
                    }`}
                  >
                    <div>
                      <p className="text-sm font-semibold">{b.eventName}</p>
                      <p className="text-xs mt-0.5">{hall?.name} · {BOOKING_STATUS_LABEL[b.status]}</p>
                    </div>
                    <span className="text-xs font-mono-nums">
                      {formatTimeAr(b.startAt)} - {formatTimeAr(b.endAt)}
                    </span>
                  </button>
                );
              })
          )}
        </div>
      )}

      {viewMode === 'hall' && (
        <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="border-b border-slate-200 bg-slate-50">
              <tr>
                <th className="px-4 py-3 font-semibold text-slate-700">القاعة</th>
                {weekDays.map((d) => (
                  <th key={d} className="px-3 py-3 font-semibold text-slate-700 whitespace-nowrap">
                    {formatDateAr(d)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {halls.map((h) => (
                <tr key={h.id}>
                  <td className="px-4 py-3 font-semibold text-slate-900 whitespace-nowrap">
                    {h.name}
                    {h.status === 'maintenance' && (
                      <span className="block text-[11px] font-normal text-slate-500">صيانة</span>
                    )}
                  </td>
                  {weekDays.map((d) => {
                    const slotBookings = visibleBookings.filter(
                      (b) => b.hallId === h.id && b.startAt.slice(0, 10) === d,
                    );
                    return (
                      <td key={d} className="px-2 py-2 align-top min-w-[140px]">
                        {h.status === 'maintenance' ? (
                          <div className="rounded border border-slate-200 bg-slate-100 p-1.5 text-[11px] text-slate-600">
                            قاعة في الصيانة
                          </div>
                        ) : slotBookings.length === 0 ? (
                          <span className="text-[11px] text-slate-400">متاح</span>
                        ) : (
                          <div className="space-y-1">
                            {slotBookings.map((b) => (
                              <button
                                key={b.id}
                                type="button"
                                onClick={() => onSelectBooking(b.id)}
                                className={`w-full text-right rounded border p-1.5 text-[11px] ${
                                  STATUS_SURFACE[b.status]
                                }`}
                              >
                                <p className="font-semibold truncate">{b.eventName}</p>
                                <p className="font-mono-nums">{formatTimeAr(b.startAt)}</p>
                              </button>
                            ))}
                          </div>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
