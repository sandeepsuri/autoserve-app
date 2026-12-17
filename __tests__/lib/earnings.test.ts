import { bookingsInWeekOf, earningsBreakdown } from '@/lib/earnings';
import { BookingRecord } from '@/types/domain';

const svc = (serviceId: string, title: string, price: number) => ({ serviceId, title, category: 'oil' as const, price, durationMinutes: 30 });

function booking(id: string, services: ReturnType<typeof svc>[], extra: Partial<BookingRecord> = {}): BookingRecord {
  const subtotal = services.reduce((sum, s) => sum + s.price, 0);
  const serviceFee = Math.round(subtotal * 0.12 * 100) / 100;
  return {
    id,
    vendorId: 'v1',
    serviceIds: services.map((s) => s.serviceId),
    services,
    bookingMode: 'shop',
    scheduledAt: '2026-12-16T15:00:00.000Z',
    appointmentDate: '2026-12-16',
    appointmentTime: '10:00',
    status: 'confirmed',
    subtotal,
    serviceFee,
    total: subtotal + serviceFee,
    totalPrice: subtotal + serviceFee,
    createdAt: '2026-12-10T12:00:00.000Z',
    ...extra,
  } as BookingRecord;
}

describe('earningsBreakdown', () => {
  it('groups revenue by service, sorted highest first, and reconciles with booking totals', () => {
    const result = earningsBreakdown([
      booking('b1', [svc('oil', 'Oil change', 80), svc('tire', 'Tire rotation', 40)]),
      booking('b2', [svc('oil', 'Oil change', 80)]),
      booking('b3', [svc('brake', 'Brake inspection', 150)]),
    ]);

    expect(result.lines.map((l) => [l.title, l.bookingCount, l.revenue])).toEqual([
      ['Oil change', 2, 160],
      ['Brake inspection', 1, 150],
      ['Tire rotation', 1, 40],
    ]);
    expect(result.servicesTotal).toBe(350);
    expect(result.fees).toBe(42);
    expect(result.total).toBe(392);
    expect(result.bookingCount).toBe(3);
    expect(result.lines.reduce((sum, l) => sum + l.share, 0)).toBeCloseTo(1);
    expect(result.lines[0].share).toBeCloseTo(160 / 350);
  });

  it('attributes bookings without a services snapshot to a catch-all line', () => {
    const legacy = booking('old', [], { subtotal: 60, serviceFee: 0, total: 60 });
    const result = earningsBreakdown([legacy]);
    expect(result.lines).toEqual([expect.objectContaining({ title: 'Other services', revenue: 60, bookingCount: 1 })]);
    expect(result.fees).toBe(0);
  });

  it('is empty for no bookings', () => {
    expect(earningsBreakdown([])).toEqual({ lines: [], servicesTotal: 0, fees: 0, total: 0, bookingCount: 0 });
  });
});

describe('bookingsInWeekOf', () => {
  it('keeps bookings in the Sunday–Saturday week of the given date', () => {
    const list = [
      booking('sat-before', [svc('a', 'A', 1)], { appointmentDate: '2026-12-12' }),
      booking('sun', [svc('a', 'A', 1)], { appointmentDate: '2026-12-13', appointmentTime: '00:00' }),
      booking('wed', [svc('a', 'A', 1)], { appointmentDate: '2026-12-16' }),
      booking('sat', [svc('a', 'A', 1)], { appointmentDate: '2026-12-19', appointmentTime: '23:30' }),
      booking('next-sun', [svc('a', 'A', 1)], { appointmentDate: '2026-12-20' }),
    ];
    expect(bookingsInWeekOf(list, new Date(2026, 11, 16, 12)).map((b) => b.id)).toEqual(['sun', 'wed', 'sat']);
  });
});
