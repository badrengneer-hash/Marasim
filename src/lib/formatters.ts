import type {
  BookingStatus,
  GuaranteeStatus,
  GuaranteeType,
  LayoutType,
  RoleCode,
  SubscriptionStatus,
} from '../types/marasim.ts';

export function formatMoney(amount: number, currency: 'YER' | 'SAR' | 'USD' = 'YER'): string {
  const num = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(Math.round(amount));
  if (currency === 'SAR') return `${num} ر.س`;
  if (currency === 'USD') return `${num} $`;
  return `${num} ر.ي`;
}

export function formatDateAr(iso: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('ar-YE', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(d);
}

export function formatTimeAr(iso: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('ar-YE', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function formatDateTimeAr(iso: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('ar-YE', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export const BOOKING_STATUS_LABEL: Record<BookingStatus, string> = {
  confirmed: 'مؤكد',
  tentative: 'مبدئي',
  in_progress: 'مناسبة جارية',
  completed: 'مكتمل',
  cancelled: 'ملغى',
  expired: 'منتهي المهلة',
};

export const BOOKING_STATUS_COLOR: Record<BookingStatus, string> = {
  confirmed: 'text-emerald-700',
  tentative: 'text-amber-700',
  in_progress: 'text-sky-700',
  completed: 'text-slate-700',
  cancelled: 'text-rose-700',
  expired: 'text-slate-500',
};

export const LAYOUT_LABEL: Record<LayoutType, string> = {
  chairs: 'كراسي وطاولات',
  majlis: 'مجلس',
};

export const GUARANTEE_TYPE_LABEL: Record<GuaranteeType, string> = {
  cash: 'نقد',
  gold: 'ذهب',
  weapon: 'سلاح/مسدس (توثيق عهدة)',
  other: 'أخرى',
};

export const GUARANTEE_STATUS_LABEL: Record<GuaranteeStatus, string> = {
  pending: 'منتظر الاستلام',
  held: 'محتفظ به',
  inspecting: 'قيد الفحص',
  settled: 'تمت التسوية',
  returned_full: 'أعيد كاملاً',
  returned_partial: 'أعيد جزئياً',
  disputed: 'نزاع',
  cancelled: 'ملغى',
};

export const ROLE_LABEL: Record<RoleCode, string> = {
  super_admin: 'مدير منصة مراسيم',
  owner: 'مالك المنشأة',
  branch_manager: 'مدير فرع',
  booking_agent: 'مسؤول حجوزات',
  accountant: 'محاسب مالي',
  hall_supervisor: 'مشرف قاعة وضمانات',
  receptionist: 'موظف استقبال',
  setup_staff: 'فريق تجهيز',
  customer: 'عميل',
};

export const SUBSCRIPTION_STATUS_LABEL: Record<SubscriptionStatus, string> = {
  trial: 'تجريبي',
  active: 'نشط',
  expiring: 'قريب الانتهاء',
  expired: 'منتهٍ',
  suspended: 'موقوف',
  cancelled: 'ملغى',
};

export function exportRowsToCsv(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const escape = (val: string | number) => {
    const s = String(val ?? '');
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const csvBody = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob(['\uFEFF' + csvBody], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
