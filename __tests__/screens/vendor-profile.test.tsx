import { render, screen } from '@testing-library/react-native';
import React from 'react';

import VendorProfileScreen from '@/app/(vendor)/profile';

jest.mock('expo-router', () => ({ useRouter: () => ({ replace: jest.fn() }) }));
jest.mock('@/components/SignOutButton', () => {
  const { Text } = jest.requireActual('react-native');
  const R = jest.requireActual('react');
  return { SignOutButton: () => R.createElement(Text, null, 'Sign out') };
});
jest.mock('@/lib/use-vendor-identity', () => ({ useVendorIdentity: () => ({ data: { name: 'Test Garage' }, isLoading: false }) }));
jest.mock('@/store/useAuthStore', () => ({
  useAuthStore: () => ({
    session: { userId: 'owner-1', email: 'owner@example.com' },
    profile: { id: 'owner-1', email: 'owner@example.com', fullName: 'Sam Owner', businessType: 'solo' },
  }),
}));
jest.mock('@/lib/vendor-payouts', () => ({
  getCurrentVendorPayoutStatus: jest.fn(),
  startVendorPayoutOnboarding: jest.fn(),
}));

it('shows the vendor identity and sign out without a payments setup prompt', () => {
  render(<VendorProfileScreen />);
  expect(screen.getAllByText('Test Garage').length).toBeGreaterThan(0);
  expect(screen.getByText('Sam Owner')).toBeTruthy();
  expect(screen.getByText('solo')).toBeTruthy();
  expect(screen.getByText('Sign out')).toBeTruthy();
  expect(screen.queryByText(/Set up payouts|Payouts|Stripe/)).toBeNull();
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const payouts = require('@/lib/vendor-payouts');
  expect(payouts.startVendorPayoutOnboarding).not.toHaveBeenCalled();
});
