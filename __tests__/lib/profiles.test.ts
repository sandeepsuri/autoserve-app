const mockSetSessionData = jest.fn();
const mockAuthState = {
  session: { userId: 'user-1', email: 'pat@example.com' } as { userId: string; email: string } | null,
  profile: { id: 'user-1', email: 'pat@example.com', fullName: 'Pat', role: 'client' as const },
  setSessionData: mockSetSessionData,
};
jest.mock('@/store/useAuthStore', () => ({
  useAuthStore: { getState: () => mockAuthState },
}));

const mockAddOrUpdateProfile = jest.fn();
jest.mock('@/store/useDemoDataStore', () => ({
  useDemoDataStore: { getState: () => ({ addOrUpdateProfile: mockAddOrUpdateProfile }) },
}));

const mockSelect = jest.fn();
const mockEq = jest.fn(() => ({ select: mockSelect }));
const mockUpdate = jest.fn(() => ({ eq: mockEq }));
const mockFrom = jest.fn(() => ({ update: mockUpdate }));
const mockSupabase = { isSupabaseConfigured: true, supabase: { from: mockFrom } as unknown };
jest.mock('@/lib/supabase', () => ({
  get isSupabaseConfigured() { return mockSupabase.isSupabaseConfigured; },
  get supabase() { return mockSupabase.supabase; },
}));

import { updateOwnProfile, validateProfileEdit } from '@/lib/profiles';

beforeEach(() => {
  jest.clearAllMocks();
  mockSupabase.isSupabaseConfigured = true;
  mockSupabase.supabase = { from: mockFrom };
  mockAuthState.session = { userId: 'user-1', email: 'pat@example.com' };
  mockSelect.mockResolvedValue({ data: [{ id: 'user-1' }], error: null });
});

describe('validateProfileEdit', () => {
  it('normalises the phone to digits and allows it to be blank', () => {
    expect(validateProfileEdit({ fullName: '  Pat Lee ', phone: '(416) 555-0123' }))
      .toEqual({ ok: true, value: { fullName: 'Pat Lee', phone: '4165550123' } });
    expect(validateProfileEdit({ fullName: 'Pat Lee', phone: '  ' }))
      .toEqual({ ok: true, value: { fullName: 'Pat Lee', phone: null } });
  });

  it('rejects a short name and a malformed phone', () => {
    const result = validateProfileEdit({ fullName: 'P', phone: '555' });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.fullName).toMatch(/at least/);
      expect(result.errors.phone).toMatch(/10-digit/);
    }
  });
});

describe('updateOwnProfile', () => {
  it('writes only full_name and phone for the signed-in user and refreshes the session profile', async () => {
    const next = await updateOwnProfile({ fullName: 'Pat Lee', phone: '416-555-0123' });

    expect(mockFrom).toHaveBeenCalledWith('profiles');
    expect(mockUpdate).toHaveBeenCalledWith({ full_name: 'Pat Lee', phone: '4165550123' });
    expect(mockEq).toHaveBeenCalledWith('id', 'user-1');
    expect(next).toMatchObject({ id: 'user-1', fullName: 'Pat Lee', phone: '4165550123', role: 'client' });
    expect(mockSetSessionData).toHaveBeenCalledWith(mockAuthState.session, next);
    expect(mockAddOrUpdateProfile).not.toHaveBeenCalled();
  });

  it('surfaces a Supabase error and leaves the stored profile alone', async () => {
    mockSelect.mockResolvedValue({ data: null, error: { message: 'permission denied' } });
    await expect(updateOwnProfile({ fullName: 'Pat Lee', phone: '' })).rejects.toThrow('permission denied');
    expect(mockSetSessionData).not.toHaveBeenCalled();
  });

  it('does not report success when no row was updated', async () => {
    mockSelect.mockResolvedValue({ data: [], error: null });
    await expect(updateOwnProfile({ fullName: 'Pat Lee', phone: '' })).rejects.toThrow(/Could not save/);
    expect(mockSetSessionData).not.toHaveBeenCalled();
  });

  it('saves to the demo store when Supabase is not configured', async () => {
    mockSupabase.isSupabaseConfigured = false;
    mockSupabase.supabase = null;
    const next = await updateOwnProfile({ fullName: 'Pat Lee', phone: '' });
    expect(mockAddOrUpdateProfile).toHaveBeenCalledWith(next);
    expect(next.phone).toBeUndefined();
    expect(mockSetSessionData).toHaveBeenCalled();
  });

  it('refuses without a session', async () => {
    mockAuthState.session = null;
    await expect(updateOwnProfile({ fullName: 'Pat Lee', phone: '' })).rejects.toThrow(/Sign in/);
    expect(mockFrom).not.toHaveBeenCalled();
  });
});
