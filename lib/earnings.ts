import { BookingRecord } from '@/types/domain';

import { addDays } from './format';
import { weekStartFor } from './calendar';

export interface EarningsLine {
  /** Stable key: the service id, or a title-based key for legacy snapshots. */
  key: string;
  title: string;
  /** Bookings that included this service. */
  bookingCount: number;
  revenue: number;
  /** Fraction of the services total, 0–1. */
  share: number;
}

export interface EarningsBreakdown {
  lines: EarningsLine[];
  /** Sum of service prices (booking subtotals). */
  servicesTotal: number;
  /** Booking/service fees on top of the service prices. */
  fees: number;
  /** servicesTotal + fees: equals the sum of booking totals. */
  total: number;
  bookingCount: number;
}

const round2 = (value: number) => Math.round(value * 100) / 100;

/** When the appointment starts, preferring the local date/time fields. */
export function bookingStartsAt(booking: Pick<BookingRecord, 'appointmentDate' | 'appointmentTime' | 'scheduledAt'>): Date | null {
  if (booking.appointmentDate && booking.appointmentTime) {
    const date = new Date(`${booking.appointmentDate}T${booking.appointmentTime}:00`);
    if (!Number.isNaN(date.getTime())) return date;
  }
  const fallback = new Date(booking.scheduledAt);
  return Number.isNaN(fallback.getTime()) ? null : fallback;
}

/** Bookings whose appointment falls in the Sunday-first week containing `date`. */
export function bookingsInWeekOf<T extends Pick<BookingRecord, 'appointmentDate' | 'appointmentTime' | 'scheduledAt'>>(
  bookings: T[],
  date: Date,
): T[] {
  const start = weekStartFor(date).getTime();
  const end = addDays(weekStartFor(date), 7).getTime();
  return bookings.filter((booking) => {
    const startsAt = bookingStartsAt(booking)?.getTime();
    return startsAt != null && startsAt >= start && startsAt < end;
  });
}

/**
 * Groups booking revenue by service. Service lines sum each snapshot's price;
 * the difference to the booking total is reported as `fees`, so the parts
 * always reconcile with the headline figure. Callers decide which statuses count.
 */
export function earningsBreakdown(bookings: BookingRecord[]): EarningsBreakdown {
  const lines = new Map<string, Omit<EarningsLine, 'share'>>();
  let servicesTotal = 0;
  let total = 0;

  for (const booking of bookings) {
    total += booking.total ?? 0;
    const services = booking.services ?? [];
    if (!services.length) {
      // No snapshot (legacy rows): attribute the subtotal to a catch-all line.
      const amount = booking.subtotal ?? booking.total ?? 0;
      const line = lines.get('__other') ?? { key: '__other', title: 'Other services', bookingCount: 0, revenue: 0 };
      line.bookingCount += 1;
      line.revenue += amount;
      lines.set('__other', line);
      servicesTotal += amount;
      continue;
    }

    const seenInBooking = new Set<string>();
    for (const service of services) {
      const key = service.serviceId || `title:${service.title}`;
      const line = lines.get(key) ?? { key, title: service.title, bookingCount: 0, revenue: 0 };
      if (!seenInBooking.has(key)) {
        line.bookingCount += 1;
        seenInBooking.add(key);
      }
      line.revenue += service.price ?? 0;
      lines.set(key, line);
      servicesTotal += service.price ?? 0;
    }
  }

  servicesTotal = round2(servicesTotal);
  total = round2(total);
  const sorted = Array.from(lines.values())
    .map((line) => ({
      ...line,
      revenue: round2(line.revenue),
      share: servicesTotal > 0 ? line.revenue / servicesTotal : 0,
    }))
    .sort((a, b) => b.revenue - a.revenue || a.title.localeCompare(b.title));

  return {
    lines: sorted,
    servicesTotal,
    fees: round2(total - servicesTotal),
    total,
    bookingCount: bookings.length,
  };
}
