import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';

import { DiscoverScreen } from '@/components/DiscoverScreen';
import { listVendors } from '@/lib/vendors';
import { VendorSummary } from '@/types/domain';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush }),
  useFocusEffect: jest.fn(),
}));
jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Icon' }));
jest.mock('expo-image', () => ({ Image: 'Image' }));
jest.mock('@/components/LocationStatusBanner', () => ({ LocationStatusBanner: () => null }));
jest.mock('@/store/useClientLocationStore', () => ({
  startClientLocationTracking: jest.fn(),
  useClientLocationStore: (selector: (state: { coordinates: null }) => unknown) => selector({ coordinates: null }),
}));
// Renders one pressable per pin so taps can be simulated without native maps.
jest.mock('@/components/MapPreview', () => {
  const { Pressable: P, Text: T, View: V } = jest.requireActual('react-native');
  const R = jest.requireActual('react');
  return {
    MapPreview: ({ vendors, onSelectVendor, selectedVendorId }: {
      vendors: { id: string; name: string }[];
      onSelectVendor?: (id: string) => void;
      selectedVendorId?: string | null;
    }) => R.createElement(V, { testID: 'map' }, vendors.map((vendor) => R.createElement(
      P,
      { key: vendor.id, testID: `pin-${vendor.id}`, onPress: () => onSelectVendor?.(vendor.id) },
      R.createElement(T, null, `${vendor.id === selectedVendorId ? '[x] ' : ''}pin ${vendor.name}`),
    ))),
  };
});
jest.mock('@/lib/vendors', () => ({ listVendors: jest.fn() }));

const vendor = (id: string, name: string, extra: Partial<VendorSummary> = {}): VendorSummary => ({
  id,
  ownerId: `owner-${id}`,
  businessType: 'shop',
  name,
  description: `${name} description`,
  address: '1 Main St',
  distanceMiles: 1,
  rating: 4.8,
  reviewCount: 3,
  mobileServiceEnabled: false,
  serviceRadiusMiles: 0,
  nextAvailable: 'Today',
  heroImage: 'hero',
  serviceCategories: [],
  coordinates: { latitude: 43.6, longitude: -79.4 },
  bookingModes: ['shop'],
  ...extra,
});

const VENDORS = [vendor('v1', 'Alpha Auto'), vendor('v2', 'Bravo Garage'), vendor('v3', 'Charlie Tires')];

function renderDiscover() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(
    <QueryClientProvider client={client}>
      <DiscoverScreen shopRoute="/(client)/shop" />
    </QueryClientProvider>,
  );
}

const cardOrder = () =>
  screen.getAllByText(/^(Alpha Auto|Bravo Garage|Charlie Tires)$/).map((node) => node.props.children);

beforeEach(() => {
  jest.useFakeTimers();
  mockPush.mockClear();
  (listVendors as jest.Mock).mockReset().mockResolvedValue(VENDORS);
});

afterEach(() => {
  jest.useRealTimers();
});

describe('map pin selection', () => {
  it('moves the tapped vendor to the top of the results and highlights it', async () => {
    renderDiscover();
    await screen.findByTestId('pin-v3');
    // Preview card + list: Alpha first by default.
    expect(cardOrder()[0]).toBe('Alpha Auto');

    fireEvent.press(screen.getByTestId('pin-v3'));

    const order = cardOrder();
    // Preview card then the list both lead with the selected vendor.
    expect(order[0]).toBe('Charlie Tires');
    expect(order[1]).toBe('Charlie Tires');
    expect(order.slice(2)).toEqual(['Alpha Auto', 'Bravo Garage']);
    expect(screen.getAllByText('Selected on map').length).toBeGreaterThan(0);
    expect(screen.getByText('[x] pin Charlie Tires')).toBeTruthy();
  });

  it('keeps the map pins in ranked order so reordering never re-frames the map', async () => {
    renderDiscover();
    await screen.findByTestId('pin-v3');
    fireEvent.press(screen.getByTestId('pin-v2'));
    const pins = screen.getAllByText(/pin /).map((node) => node.props.children);
    expect(pins).toEqual(['pin Alpha Auto', '[x] pin Bravo Garage', 'pin Charlie Tires']);
  });

  it('opens the selected vendor from the preview card', async () => {
    renderDiscover();
    await screen.findByTestId('pin-v2');
    fireEvent.press(screen.getByTestId('pin-v2'));
    fireEvent.press(screen.getByLabelText('Open Bravo Garage'));
    expect(mockPush).toHaveBeenCalledWith('/(client)/shop/v2');
  });
});
