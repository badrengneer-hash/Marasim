export function computeBookingFinancials(
  booking: { id: string; totalAmount: number },
  payments: Array<{ bookingId: string; amount: number }>,
  refunds: Array<{ bookingId: string; amount: number }>,
) {
  const grossPaid = payments
    .filter((p) => p.bookingId === booking.id)
    .reduce((s, p) => s + p.amount, 0);
  const totalRefunded = refunds
    .filter((r) => r.bookingId === booking.id)
    .reduce((s, r) => s + r.amount, 0);
  const netPaid = Math.max(0, grossPaid - totalRefunded);
  const remaining = Math.max(0, booking.totalAmount - netPaid);
  return { grossPaid, totalRefunded, netPaid, remaining };
}
