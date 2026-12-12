import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';
import { Linking } from 'react-native';

import VendorBookingDetailScreen from '@/app/(vendor)/booking-detail/[id]';
import { getBookingById, getBookingClientContact } from '@/lib/bookings';
import { BookingRecord } from '@/types/domain';

jest.mock('expo-router', () => ({
  useRouter: () => ({ canGoBack: () => true, back: jest.fn(), replace: jest.fn() }),
  useLocalSearchParams: () => ({ id: 'b1' }),
  useFocusEffect: jest.fn(),
}));
jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Icon' }));
jest.mock('@/lib/bookings', () => ({
  getBookingById: jest.fn(),
  getBookingClientContact: jest.fn(),
  updateBookingStatus: jest.fn(),
  bookingPaymentLabel: () => 'Pay at shop',
}));
jest.mock('@/lib/payments', () => ({ captureBookingPayment: jest.fn(), cancelBookingPayment: jest.fn() }));
jest.mock('@/lib/vendor-payouts', () => ({ getCurrentVendorPayoutStatus: jest.fn().mockResolvedValue(null) }));
jest.mock('@/lib/supabase', () => ({ isSupabaseConfigured: false }));
jest.mock('@/store/useAuthStore', () => ({
  useAuthStore: (selector: (state: unknown) => unknown) => selector({ session: { userId: 'owner-1' } }),
}));

const base: BookingRecord = {
  id: 'b1',
  bookingOrigin: 'client',
  clientId: 'client-1',
  clientName: 'Pat Lee',
  vendorId: 'vendor-1',
  vehicleLabel: '2020 Honda Civic',
  serviceIds: ['svc-oil'],
  services: [{ serviceId: 'svc-oil', title: 'Oil change', category: 'oil', price: 80, durationMinutes: 30 }],
  bookingMode: 'shop',
  scheduledAt: '2026-12-17T15:00:00.000Z',
  status: 'pending',
  subtotal: 80,
  serviceFee: 9.6,
  total: 89.6,
  totalPrice: 89.6,
  createdAt: '2026-12-10T12:00:00.000Z',
} as BookingRecord;

function renderDetail() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(
    <QueryClientProvider client={client}>
      <VendorBookingDetailScreen />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
});

it("shows a registered client's email and phone, tappable to email/call", async () => {
  (getBookingById as jest.Mock).mockResolvedValue(base);
  (getBookingClientContact as jest.Mock).mockResolvedValue({ email: 'pat@example.com', phone: '4165550123' });
  renderDetail();

  fireEvent.press(await screen.findByLabelText('Email pat@example.com'));
  expect(Linking.openURL).toHaveBeenCalledWith('mailto:pat@example.com');
  expect(screen.getByText('(416) 555-0123')).toBeTruthy();
  fireEvent.press(screen.getByLabelText('Call (416) 555-0123'));
  expect(Linking.openURL).toHaveBeenCalledWith('tel:4165550123');
  expect(getBookingClientContact).toHaveBeenCalledWith('b1');
});

it('uses the guest contact snapshot without calling the RPC', async () => {
  (getBookingById as jest.Mock).mockResolvedValue({
    ...base, bookingOrigin: 'guest', clientId: undefined, guestEmail: 'guest@example.com', guestPhone: '6475550199',
  });
  renderDetail();
  expect(await screen.findByLabelText('Email guest@example.com')).toBeTruthy();
  expect(screen.getByText('(647) 555-0199')).toBeTruthy();
  expect(getBookingClientContact).not.toHaveBeenCalled();
});

it('hides contact rows when nothing is available', async () => {
  (getBookingById as jest.Mock).mockResolvedValue(base);
  (getBookingClientContact as jest.Mock).mockResolvedValue(null);
  renderDetail();
  await screen.findByText('Pat Lee');
  expect(screen.queryByText('Email')).toBeNull();
  expect(screen.queryByText('Phone')).toBeNull();
});
