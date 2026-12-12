import { StyleSheet, Text } from 'react-native';

import { BookingSummaryCard } from '@/components/BookingSummaryCard';
import { Screen } from '@/components/Screen';
import { SignOutButton } from '@/components/SignOutButton';
import { typography } from '@/constants/theme';
import { useVendorIdentity } from '@/lib/use-vendor-identity';
import { useAuthStore } from '@/store/useAuthStore';

export default function VendorProfileScreen() {
  const { profile, session } = useAuthStore();
  const { data: shop, isLoading: shopLoading } = useVendorIdentity();

  const shopName = shop?.name ?? (shopLoading ? 'Loading shop…' : 'No active shop');

  return (
    <Screen>
      <Text style={typography.titleLg}>Vendor profile</Text>
      <Text style={styles.shopName}>{shopName}</Text>
      <BookingSummaryCard
        title="Business profile"
        rows={[
          { label: 'Shop', value: shopName },
          { label: 'Contact', value: profile?.fullName ?? 'Vendor' },
          { label: 'Email', value: session?.email ?? 'No email' },
          { label: 'Account type', value: profile?.businessType ?? 'shop' },
        ]}
      />

      <SignOutButton />
    </Screen>
  );
}

const styles = StyleSheet.create({
  shopName: {
    ...typography.titleSm,
    lineHeight: 26,
    paddingBottom: 2,
  },
});
