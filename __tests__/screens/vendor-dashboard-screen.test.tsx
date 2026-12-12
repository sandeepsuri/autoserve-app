import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';

import VendorDashboardScreen from '@/app/(vendor)/index';
import { listBookingsForVendorOwner } from '@/lib/bookings';
import { BookingRecord } from '@/types/domain';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Icon' }));
jest.mock('@/lib/use-vendor-identity', () => ({
  useVendorIdentity: () => ({ data: { name: 'Test Garage' }, isLoading: false }),
}));
jest.mock('@/store/useAuthStore', () => ({
  useAuthStore: (selector: (state: unknown) => unknown) => selector({ session: { userId: 'owner-1' } }),
}));
jest.mock('@/lib/bookings', () => ({ listBookingsForVendorOwner: jest.fn() }));

const NOW = new Date(2026, 11, 16, 9, 0); // Wednesday 16 December 2026

function booking(id: string, extra: Partial<BookingRecord> = {}): BookingRecord {
  return {
    id,
    clientName: `Client ${id}`,
    vendorId: 'vendor-1',
    vehicleLabel: '2020 Honda Civic',
    serviceIds: ['svc-oil'],
    services: [{ serviceId: 'svc-oil', title: 'Oil change', category: 'oil', price: 80, durationMinutes: 30 }],
    bookingMode: 'shop',
    scheduledAt: '2026-12-17T15:00:00.000Z',
    appointmentDate: '2026-12-17',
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

function renderDashboard() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(
    <QueryClientProvider client={client}>
      <VendorDashboardScreen />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] });
  jest.setSystemTime(NOW);
});
afterEach(() => jest.useRealTimers());

describe('dashboard metrics', () => {
  it('opens the pending queue from the pending card', async () => {
    (listBookingsForVendorOwner as jest.Mock).mockResolvedValue([booking('p1'), booking('p2'), booking('c1', { status: 'confirmed' })]);
    renderDashboard();
    const card = await screen.findByLabelText('Pending review: 2');
    fireEvent.press(card);
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/(vendor)/bookings',
      params: expect.objectContaining({ status: 'pending', t: expect.any(String) }),
    });
  });
});

describe('Up Next header action', () => {
  it('links to the schedule when appointments are upcoming', async () => {
    (listBookingsForVendorOwner as jest.Mock).mockResolvedValue([booking('p1')]);
    renderDashboard();
    fireEvent.press(await screen.findByLabelText('View schedule'));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/(vendor)/bookings',
      params: expect.objectContaining({ view: 'schedule' }),
    });
    expect(screen.queryByText('Clear')).toBeNull();
  });

  it('shows a non-interactive "All clear" when nothing is upcoming', async () => {
    (listBookingsForVendorOwner as jest.Mock).mockResolvedValue([]);
    renderDashboard();
    const status = await screen.findByText('All clear');
    expect(status.props.accessibilityRole).toBeUndefined();
    expect(screen.queryByLabelText('View schedule')).toBeNull();
  });
});
