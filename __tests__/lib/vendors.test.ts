jest.mock('@/lib/supabase', () => ({
  isSupabaseConfigured: true,
  supabase: { from: jest.fn() },
}));

jest.mock('@/store/useDemoDataStore', () => ({
  useDemoDataStore: { getState: jest.fn(() => ({ vendors: [] })) },
  demoReviewsState: [],
}));

jest.mock('@/constants/mock-data', () => ({}));

import { VendorSummary } from '@/types/domain';
import { listVendors, getVendorDetail } from '@/lib/vendors';
import { supabase } from '@/lib/supabase';

const mockFrom = supabase!.from as jest.Mock;

const makeVendor = (overrides: Partial<VendorSummary> = {}): VendorSummary => ({
  id: 'v1',
  ownerId: 'o1',
  businessType: 'shop',
  name: 'Test Shop',
  description: 'Great service',
  address: '123 Main St',
  distanceMiles: 2,
  rating: 4.5,
  reviewCount: 10,
  mobileServiceEnabled: true,
  serviceRadiusMiles: 20,
  nextAvailable: 'Tomorrow',
  heroImage: '',
  serviceCategories: ['oil', 'tire'],
  coordinates: { latitude: 34.05, longitude: -118.24 },
  ...overrides,
});

const toDbRow = (v: VendorSummary) => ({
  id: v.id,
  owner_id: v.ownerId,
  business_type: v.businessType,
  name: v.name,
  description: v.description,
  address: v.address,
  distance_miles: v.distanceMiles,
  rating: v.rating,
  review_count: v.reviewCount,
  mobile_service_enabled: v.mobileServiceEnabled,
  location_mode: v.locationMode,
  booking_modes: v.bookingModes ?? (v.mobileServiceEnabled ? ['shop', 'mobile'] : ['shop']),
  service_radius_miles: v.serviceRadiusMiles,
  next_available: v.nextAvailable,
  hero_image: v.heroImage ?? null,
  service_categories: v.serviceCategories,
  latitude: v.coordinates.latitude,
  longitude: v.coordinates.longitude,
  business_hours: [],
});

const mockSupabaseRows = (vendors: VendorSummary[]) => {
  mockFrom.mockReturnValue({
    select: jest.fn().mockReturnValue({
      eq: jest.fn().mockResolvedValue({ data: vendors.map(toDbRow), error: null }),
    }),
  });
};

beforeEach(() => jest.clearAllMocks());

// ─── filtering ───────────────────────────────────────────────────────────────

describe('listVendors — filtering', () => {
  it('returns all vendors when no filters are active', async () => {
    mockSupabaseRows([makeVendor({ id: 'v1' }), makeVendor({ id: 'v2' })]);
    expect(await listVendors()).toHaveLength(2);
  });

  it('mobileOnly: true excludes vendors without mobile service', async () => {
    mockSupabaseRows([
      makeVendor({ id: 'v1', mobileServiceEnabled: true }),
      makeVendor({ id: 'v2', mobileServiceEnabled: false }),
    ]);
    const result = await listVendors({ mobileOnly: true });
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe('v1');
  });

  it('mobile discovery uses current booking modes rather than the historical profile flag', async () => {
    mockSupabaseRows([
      makeVendor({ id: 'disabled-mobile', mobileServiceEnabled: true, bookingModes: ['shop'] }),
      makeVendor({ id: 'mobile-only', mobileServiceEnabled: false, bookingModes: ['mobile'] }),
      makeVendor({ id: 'neither', bookingModes: [] }),
    ]);
    expect((await listVendors({ mobileOnly: true })).map((v) => v.id)).toEqual(['mobile-only']);
  });

  it('mobileOnly: false includes all vendors regardless of mobile flag', async () => {
    mockSupabaseRows([
      makeVendor({ id: 'v1', mobileServiceEnabled: true }),
      makeVendor({ id: 'v2', mobileServiceEnabled: false }),
    ]);
    expect(await listVendors({ mobileOnly: false })).toHaveLength(2);
  });

  it('shopOnly keeps only vendors currently taking Shop Visits', async () => {
    mockSupabaseRows([
      makeVendor({ id: 'shop', bookingModes: ['shop'] }),
      makeVendor({ id: 'both', bookingModes: ['shop', 'mobile'] }),
      makeVendor({ id: 'mobile-only', bookingModes: ['mobile'] }),
      makeVendor({ id: 'neither', bookingModes: [] }),
    ]);
    expect((await listVendors({ shopOnly: true })).map((v) => v.id)).toEqual(['shop', 'both']);
  });

  it('shopOnly and mobileOnly together require both booking modes', async () => {
    mockSupabaseRows([
      makeVendor({ id: 'shop', bookingModes: ['shop'] }),
      makeVendor({ id: 'both', bookingModes: ['shop', 'mobile'] }),
      makeVendor({ id: 'mobile-only', bookingModes: ['mobile'] }),
    ]);
    expect((await listVendors({ shopOnly: true, mobileOnly: true })).map((v) => v.id)).toEqual(['both']);
  });

  it('minimumRating filters out vendors below the threshold', async () => {
    mockSupabaseRows([
      makeVendor({ id: 'v1', rating: 4.8 }),
      makeVendor({ id: 'v2', rating: 3.9 }),
    ]);
    const result = await listVendors({ minimumRating: 4.5 });
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe('v1');
  });

  it('query filters by vendor name (case-insensitive)', async () => {
    mockSupabaseRows([
      makeVendor({ id: 'v1', name: 'Riverside Auto Elite' }),
      makeVendor({ id: 'v2', name: 'Precision Care' }),
    ]);
    const result = await listVendors({ query: 'riverside' });
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe('v1');
  });

  it('query filters by description when name does not match', async () => {
    mockSupabaseRows([makeVendor({ name: 'Shop A', description: 'European specialist' })]);
    expect(await listVendors({ query: 'european' })).toHaveLength(1);
  });

  it('does not filter on the stored distance_miles, which ignores where the client is', async () => {
    mockSupabaseRows([
      makeVendor({ id: 'v1', distanceMiles: 5 }),
      makeVendor({ id: 'v2', distanceMiles: 3500 }),
    ]);
    expect(await listVendors()).toHaveLength(2);
  });

  it('combined filters apply intersection logic', async () => {
    mockSupabaseRows([
      makeVendor({ id: 'v1', mobileServiceEnabled: true, rating: 4.9, distanceMiles: 1 }),
      makeVendor({ id: 'v2', mobileServiceEnabled: true, rating: 3.5, distanceMiles: 1 }),
      makeVendor({ id: 'v3', mobileServiceEnabled: false, rating: 4.9, distanceMiles: 1 }),
    ]);
    const result = await listVendors({ mobileOnly: true, minimumRating: 4.5 });
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe('v1');
  });

  it('returns empty array when no vendors match filters', async () => {
    mockSupabaseRows([makeVendor({ rating: 3.0 })]);
    expect(await listVendors({ minimumRating: 5.0 })).toHaveLength(0);
  });

  it('returns empty array when Supabase returns no rows', async () => {
    mockFrom.mockReturnValue({
      select: jest.fn().mockReturnValue({
        eq: jest.fn().mockResolvedValue({ data: [], error: null }),
      }),
    });
    expect(await listVendors()).toHaveLength(0);
  });
});

// ─── DB field mapping ─────────────────────────────────────────────────────────

describe('listVendors — snake_case to camelCase mapping', () => {
  it('maps DB row fields to VendorSummary correctly', async () => {
    mockSupabaseRows([makeVendor({ distanceMiles: 1.4, rating: 4.8, reviewCount: 124 })]);
    const [v] = await listVendors();
    expect(v.distanceMiles).toBe(1.4);
    expect(v.rating).toBe(4.8);
    expect(v.reviewCount).toBe(124);
    expect(v.mobileServiceEnabled).toBe(true);
    expect(v.coordinates).toEqual({ latitude: 34.05, longitude: -118.24 });
  });
});

// ─── Sensitive-column exposure guard (F1) ──────────────────────────────────────

describe('listVendors — does not expose vendor Stripe/PII columns to clients', () => {
  it('never maps stripe_account_id into the client VendorSummary', async () => {
    // Even if a row somehow carries the sensitive column, the client mapping
    // must drop it (the query also excludes it via VENDOR_PUBLIC_COLUMNS).
    mockFrom.mockReturnValue({
      select: jest.fn().mockReturnValue({
        eq: jest.fn().mockResolvedValue({
          data: [{ ...toDbRow(makeVendor()), stripe_account_id: 'acct_LEAK', contact_email: 'x@y.z' }],
          error: null,
        }),
      }),
    });
    const [v] = await listVendors();
    expect((v as unknown as Record<string, unknown>).stripeAccountId).toBeUndefined();
  });

  it('selects an explicit column list that omits stripe_account_id and contact PII', async () => {
    const select = jest.fn().mockReturnValue({
      eq: jest.fn().mockResolvedValue({ data: [], error: null }),
    });
    mockFrom.mockReturnValue({ select });
    await listVendors();
    const selectedColumns = select.mock.calls[0][0] as string;
    expect(selectedColumns).not.toContain('stripe_account_id');
    expect(selectedColumns).not.toContain('contact_email');
    expect(selectedColumns).not.toContain('contact_phone');
    // sanity: still selects the fields the UI needs
    expect(selectedColumns).toContain('name');
    expect(selectedColumns).toContain('stripe_transfers_status');
  });
});

// ─── getVendorDetail ──────────────────────────────────────────────────────────

const makeChain = (overrides: Record<string, unknown> = {}) => {
  const chain = {
    select: jest.fn().mockReturnThis(),
    eq: jest.fn().mockReturnThis(),
    order: jest.fn().mockReturnThis(),
    maybeSingle: jest.fn().mockResolvedValue({ data: null, error: null }),
    ...overrides,
  };
  return chain;
};

// ─── ticket 06: discovery only exposes active vendors ──────────────────────────

describe('active-vendor gating (ticket 06)', () => {
  it('listVendors reads the non-sensitive vendors_public view, active only', async () => {
    const eq = jest.fn().mockResolvedValue({ data: [], error: null });
    mockFrom.mockReturnValue({ select: jest.fn().mockReturnValue({ eq }) });
    await listVendors();
    // Discovery must go through the curated view, never the base `vendors` table
    // (which carries stripe_account_id + contact PII).
    expect(mockFrom).toHaveBeenCalledWith('vendors_public');
    expect(eq).toHaveBeenCalledWith('is_active', true);
  });

  it('getVendorDetail only fetches an active vendor by id (is_active = true)', async () => {
    const eqIsActive = jest.fn().mockReturnValue({
      maybeSingle: jest.fn().mockResolvedValue({ data: null }),
    });
    const eqId = jest.fn().mockReturnValue({ eq: eqIsActive });

    let call = 0;
    mockFrom.mockImplementation(() => {
      call++;
      if (call === 1) return { select: jest.fn().mockReturnValue({ eq: eqId }) };
      if (call === 2) {
        return makeChain({ eq: jest.fn().mockReturnValue({ eq: jest.fn().mockReturnValue(makeChain({ data: [] })) }) });
      }
      return makeChain({ eq: jest.fn().mockReturnValue({ order: jest.fn().mockResolvedValue({ data: [] }) }) });
    });

    await getVendorDetail('v1');
    expect(eqId).toHaveBeenCalledWith('id', 'v1');
    expect(eqIsActive).toHaveBeenCalledWith('is_active', true);
  });
});

describe('getVendorDetail', () => {
  it('returns vendor null when supabase row not found', async () => {
    mockFrom.mockImplementation(() =>
      makeChain({
        eq: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            ...makeChain({ data: [] }),
            maybeSingle: jest.fn().mockResolvedValue({ data: null }),
          }),
          order: jest.fn().mockResolvedValue({ data: [], error: null }),
        }),
      }),
    );
    const result = await getVendorDetail('nonexistent-id');
    expect(result.vendor).toBeNull();
    expect(result.services).toEqual([]);
    expect(result.reviews).toEqual([]);
  });

  it('returns mapped vendor, services, reviews, and businessHours from supabase', async () => {
    const vendorRow = {
      ...toDbRow(makeVendor({ id: 'v1', name: 'Test Shop' })),
      business_hours: [{ day: 'Mon', hours: '9-5' }],
    };
    const serviceRow = {
      id: 's1', vendor_id: 'v1', title: 'Oil Change', category: 'oil',
      duration_minutes: 30, price: 80, active: true, description: null, image: null,
    };
    const reviewRow = {
      id: 'r1', booking_id: 'b1', vendor_id: 'v1', client_id: 'c1',
      author: 'Alice', rating: 5, text: 'Great!', created_at: '2025-01-01',
    };

    let callCount = 0;
    mockFrom.mockImplementation(() => {
      callCount++;
      if (callCount === 1) {
        return makeChain({
          eq: jest.fn().mockReturnValue({
            eq: jest.fn().mockReturnValue({
              maybeSingle: jest.fn().mockResolvedValue({ data: vendorRow }),
            }),
          }),
        });
      }
      if (callCount === 2) {
        return makeChain({ eq: jest.fn().mockReturnValue({ eq: jest.fn().mockReturnValue(makeChain({ data: [serviceRow] })) }) });
      }
      return makeChain({ eq: jest.fn().mockReturnValue({ order: jest.fn().mockResolvedValue({ data: [reviewRow] }) }) });
    });

    const result = await getVendorDetail('v1');
    expect(result.vendor?.id).toBe('v1');
    expect(result.vendor?.name).toBe('Test Shop');
    expect(result.services).toHaveLength(1);
    expect(result.services[0].title).toBe('Oil Change');
    expect(result.reviews).toHaveLength(1);
    expect(result.reviews[0].author).toBe('Alice');
    expect(result.businessHours).toEqual([{ day: 'Mon', hours: '9-5' }]);
  });
});
