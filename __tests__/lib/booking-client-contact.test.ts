const mockRpc = jest.fn();
const mockSupabaseState = { configured: true };
jest.mock('@/lib/supabase', () => ({
  get isSupabaseConfigured() { return mockSupabaseState.configured; },
  get supabase() { return mockSupabaseState.configured ? { rpc: mockRpc } : null; },
  isDemoDataEnabled: true,
}));
jest.mock('@/store/useAuthStore', () => ({ useAuthStore: { getState: () => ({ session: null }) } }));
jest.mock('@/store/useDemoDataStore', () => ({
  useDemoDataStore: {
    getState: () => ({
      bookings: [{ id: 'demo-b1', clientId: 'client-1' }, { id: 'demo-guest', clientId: undefined }],
      profiles: [{ id: 'client-1', email: 'pat@example.com', phone: '4165550123', fullName: 'Pat' }],
    }),
  },
}));

import { getBookingClientContact } from '@/lib/bookings';

beforeEach(() => {
  jest.clearAllMocks();
  mockSupabaseState.configured = true;
});

describe('getBookingClientContact', () => {
  it('reads the ownership-checked RPC for the booking', async () => {
    mockRpc.mockResolvedValue({ data: [{ email: 'pat@example.com', phone: '4165550123' }], error: null });
    await expect(getBookingClientContact('b1')).resolves.toEqual({ email: 'pat@example.com', phone: '4165550123' });
    expect(mockRpc).toHaveBeenCalledWith('booking_client_contact', { p_booking_id: 'b1' });
  });

  it('keeps the email when the client has no phone', async () => {
    mockRpc.mockResolvedValue({ data: [{ email: 'pat@example.com', phone: null }], error: null });
    await expect(getBookingClientContact('b1')).resolves.toEqual({ email: 'pat@example.com', phone: undefined });
  });

  it('returns null when the caller does not own the booking (no rows)', async () => {
    mockRpc.mockResolvedValue({ data: [], error: null });
    await expect(getBookingClientContact('b1')).resolves.toBeNull();
  });

  it('degrades to null if the RPC is not deployed yet', async () => {
    mockRpc.mockResolvedValue({ data: null, error: { code: 'PGRST202', message: 'Could not find the function' } });
    await expect(getBookingClientContact('b1')).resolves.toBeNull();
  });

  it('uses the demo profile in demo mode', async () => {
    mockSupabaseState.configured = false;
    await expect(getBookingClientContact('demo-b1')).resolves.toEqual({ email: 'pat@example.com', phone: '4165550123' });
    await expect(getBookingClientContact('demo-guest')).resolves.toBeNull();
    expect(mockRpc).not.toHaveBeenCalled();
  });
});
