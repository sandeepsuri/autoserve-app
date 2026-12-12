import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import React from 'react';

import VendorBookingsScreen from '@/app/(vendor)/bookings';
import { listBookingsForVendorOwner } from '@/lib/bookings';
import { BookingRecord } from '@/types/domain';

const mockPush = jest.fn();
let mockParams: Record<string, string | undefined> = {};
const mockScrollTo = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush }),
  useLocalSearchParams: () => mockParams,
}));
jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Icon' }));
// Stand-in Screen exposes a scrollTo spy through the forwarded ref and fires
// layout synchronously for the status chips anchor.
jest.mock('@/components/Screen', () => {
  const { View } = jest.requireActual('react-native');
  const R = jest.requireActual('react');
  return {
    Screen: ({ children, scrollRef }: { children: React.ReactNode; scrollRef?: { current: unknown } }) => {
      if (scrollRef) scrollRef.current = { scrollTo: mockScrollTo };
      return R.createElement(View, null, children);
    },
  };
});
jest.mock('@/components/AdjustAvailabilityModal', () => ({ AdjustAvailabilityModal: () => null }));
jest.mock('@/store/useAuthStore', () => ({
  useAuthStore: (selector: (state: unknown) => unknown) => selector({ session: { userId: 'owner-1' } }),
}));
jest.mock('@/store/useVendorAvailabilityStore', () => ({
  useVendorAvailabilityStore: (selector: (state: unknown) => unknown) => selector({ setAvailability: jest.fn() }),
}));
jest.mock('@/lib/vendor-admin', () => ({ getVendorForOwner: jest.fn().mockResolvedValue(null) }));
jest.mock('@/lib/vendor-availability', () => ({ loadVendorAvailability: jest.fn() }));
jest.mock('@/lib/payments', () => ({ captureBookingPayment: jest.fn(), cancelBookingPayment: jest.fn() }));
jest.mock('@/lib/supabase', () => ({ isSupabaseConfigured: true }));
jest.mock('@/lib/bookings', () => ({
  listBookingsForVendorOwner: jest.fn(),
  bookingPaymentLabel: () => 'Pay at shop',
}));

function makeBooking(id: string, extra: Partial<BookingRecord> = {}): BookingRecord {
  return {
    id,
    clientName: `Client ${id}`,
    vendorId: 'vendor-1',
    serviceIds: ['svc-oil'],
    services: [{ serviceId: 'svc-oil', title: 'Oil change', category: 'oil', price: 80, durationMinutes: 30 }],
    bookingMode: 'shop',
    scheduledAt: '2026-12-16T15:00:00.000Z',
    appointmentDate: '2026-12-16',
    appointmentTime: '10:00',
    status: 'pending',
    subtotal: 80,
    serviceFee: 0,
    total: 80,
    totalPrice: 80,
    createdAt: '2026-12-10T12:00:00.000Z',
    ...extra,
  } as BookingRecord;
}

const BOOKINGS = [
  makeBooking('p1', { status: 'pending' }),
  makeBooking('c1', { status: 'confirmed', appointmentDate: '2026-12-18' }),
];

function renderScreen() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(
    <QueryClientProvider client={client}>
      <VendorBookingsScreen />
    </QueryClientProvider>,
  );
}

async function layoutStatusChips(y = 640) {
  await act(async () => {
    fireEvent(screen.getByTestId('vendor-status-filters'), 'layout', { nativeEvent: { layout: { x: 0, y, width: 300, height: 40 } } });
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
  (listBookingsForVendorOwner as jest.Mock).mockResolvedValue(BOOKINGS);
});

describe('pending metric', () => {
  it('switches to the pending queue and scrolls to it', async () => {
    renderScreen();
    await screen.findByText('Client p1');
    await layoutStatusChips(640);

    fireEvent.press(screen.getByText('Confirmed'));
    expect(screen.getByText('Confirmed bookings')).toBeTruthy();

    fireEvent.press(screen.getByLabelText('1 pending. Show pending bookings'));
    expect(screen.getByText('Pending review')).toBeTruthy();
    expect(screen.getByText('Client p1')).toBeTruthy();
    expect(mockScrollTo).toHaveBeenLastCalledWith(expect.objectContaining({ y: expect.any(Number), animated: true }));
    expect(mockScrollTo.mock.lastCall[0].y).toBeGreaterThan(600);
  });

  it('waits for the queue to lay out when jumping from the schedule view', async () => {
    renderScreen();
    await screen.findByText('Client p1');
    fireEvent.press(screen.getByText('Schedule'));
    fireEvent.press(screen.getByLabelText('1 pending. Show pending bookings'));
    expect(mockScrollTo).not.toHaveBeenCalled();
    await layoutStatusChips(500);
    expect(mockScrollTo).toHaveBeenCalledWith(expect.objectContaining({ animated: true }));
  });

  it('honours a ?status= deep link from the dashboard', async () => {
    mockParams = { status: 'confirmed', t: '1' };
    renderScreen();
    await screen.findByText('Client c1');
    expect(screen.getByText('Confirmed bookings')).toBeTruthy();
    await layoutStatusChips(400);
    expect(mockScrollTo).toHaveBeenCalled();
  });

  it('opens the schedule for ?view=schedule', async () => {
    mockParams = { view: 'schedule', t: '1' };
    renderScreen();
    await screen.findByText('Day');
    expect(screen.queryByTestId('vendor-status-filters')).toBeNull();
  });
});

describe('schedule calendar', () => {
  beforeEach(() => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] });
    // Friday 1 January 2027: previously rendered as the first cell of the grid.
    jest.setSystemTime(new Date(2027, 0, 1, 9, 0));
  });
  afterEach(() => jest.useRealTimers());

  it('starts the week view on Sunday', async () => {
    renderScreen();
    await screen.findByText('Client p1');
    fireEvent.press(screen.getByText('Schedule'));
    fireEvent.press(screen.getByText('Week'));
    const grid = screen.getByTestId('vendor-week-grid');
    const labels = within(grid).getAllByText(/^(Sun|Mon|Tue|Wed|Thu|Fri|Sat)$/).map((n) => n.props.children);
    expect(labels).toEqual(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']);
    // Sunday 27 December 2026 opens the week containing Friday 1 January.
    expect(within(grid).getByLabelText(/^Sunday, December 27/)).toBeTruthy();
  });

  it('lays the month out Sunday-first with the 1st under Friday', async () => {
    renderScreen();
    await screen.findByText('Client p1');
    fireEvent.press(screen.getByText('Schedule'));
    fireEvent.press(screen.getByText('Month'));
    const grid = screen.getByTestId('vendor-month-grid');
    const headers = within(grid).getAllByText(/^[SMTWF]$/).map((n) => n.props.children);
    expect(headers).toEqual(['S', 'M', 'T', 'W', 'T', 'F', 'S']);
    expect(within(grid).getByLabelText(/^Friday, January 1,/)).toBeTruthy();
  });
});

describe('expected earnings metric', () => {
  it('opens a breakdown of pending and confirmed revenue by service', async () => {
    renderScreen();
    await screen.findByText('Client p1');
    fireEvent.press(screen.getByLabelText('$160 expected. Show earnings breakdown'));
    expect(screen.getByText('Expected earnings')).toBeTruthy();
    expect(screen.getByTestId('earnings-total').props.children).toBe('$160.00');
    expect(screen.getByLabelText('Oil change, $160.00, 2 bookings')).toBeTruthy();
  });
});

describe('payout setup prompt', () => {
  it('no longer interrupts the queue with a "Set up payouts" banner', async () => {
    renderScreen();
    await screen.findByText('Client p1');
    expect(screen.queryByText('Payouts not set up')).toBeNull();
    expect(screen.queryByText('Set up payouts')).toBeNull();
  });
});
