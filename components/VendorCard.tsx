import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { VendorSummary } from '@/types/domain';
import { colors, radius, spacing, typography } from '@/constants/theme';

import { AppButton } from './AppButton';
import { AppCard } from './AppCard';

interface Props {
  vendor: VendorSummary;
  /** Real distance from the client; omitted from the card when unknown. */
  distanceMiles?: number | null;
  onPress?: () => void;
  onBook?: () => void;
  /** Visually marks the card as the vendor picked on the map. */
  highlighted?: boolean;
}

export function VendorCard({ vendor, distanceMiles, onPress, onBook, highlighted }: Props) {
  return (
    <Pressable onPress={onPress}>
      <AppCard style={[styles.card, highlighted && styles.cardHighlighted]}>
        <Image source={vendor.heroImage} style={styles.image} contentFit="cover" />
        <View style={styles.content}>
          {highlighted ? <Text style={styles.selectedLabel}>Selected on map</Text> : null}
          {vendor.bookingModes?.length ? (
            <View style={styles.badges}>
              {vendor.bookingModes.includes('shop') ? (
                <View style={[styles.badge, styles.badgeShop]}>
                  <Text style={[styles.badgeText, styles.badgeShopText]}>Shop Location</Text>
                </View>
              ) : null}
              {vendor.bookingModes.includes('mobile') ? (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>Mobile Service Available</Text>
                </View>
              ) : null}
            </View>
          ) : null}
          <Text style={typography.titleSm}>{vendor.name}</Text>
          <Text style={styles.meta}>
            ⭐ {vendor.rating.toFixed(1)}
            {distanceMiles != null ? ` · ${distanceMiles.toFixed(1)} mi away` : ''}
          </Text>
          <Text style={styles.description}>{vendor.description}</Text>
          <AppButton label={vendor.bookingModes?.length ? "Book Service" : "Bookings unavailable"} disabled={!vendor.bookingModes?.length} variant="primary" onPress={onBook} />
        </View>
      </AppCard>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    overflow: 'hidden',
    padding: 0,
  },
  cardHighlighted: {
    borderWidth: 2,
    borderColor: colors.surfaceAccent,
  },
  selectedLabel: {
    ...typography.caption,
    color: colors.surfaceAccent,
    fontWeight: '700',
  },
  image: {
    width: '100%',
    height: 180,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
  },
  content: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  badges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  badgeShop: {
    backgroundColor: colors.bgBase,
    borderWidth: 1,
    borderColor: colors.borderDefault,
  },
  badgeShopText: {
    color: colors.textPrimary,
  },
  badge: {
    alignSelf: 'flex-start',
    backgroundColor: colors.surfaceSubtleOrange,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.full,
  },
  badgeText: {
    ...typography.caption,
    color: colors.surfaceAccent,
  },
  meta: {
    ...typography.bodyMd,
    color: colors.textSecondary,
  },
  description: {
    ...typography.bodyMd,
    color: colors.textSecondary,
  },
});
