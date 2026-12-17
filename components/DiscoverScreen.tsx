import { Ionicons } from '@expo/vector-icons';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useFocusEffect, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { EmptyState } from '@/components/EmptyState';
import { FilterChip } from '@/components/FilterChip';
import { LocationStatusBanner } from '@/components/LocationStatusBanner';
import { MapPreview } from '@/components/MapPreview';
import { Screen } from '@/components/Screen';
import { SectionHeader } from '@/components/SectionHeader';
import { VendorCard } from '@/components/VendorCard';
import { colors, spacing, typography } from '@/constants/theme';
import { BOOKING_TYPE_LABELS } from '@/lib/booking-types';
import { DEFAULT_NEARBY_RADIUS_MILES, prioritizeVendor, rankVendorsForClient } from '@/lib/discovery-location';
import { useDebouncedValue } from '@/lib/use-debounced-value';
import { sanitizeText } from '@/lib/validation';
import { listVendors } from '@/lib/vendors';
import { useAuthStore } from '@/store/useAuthStore';
import { startClientLocationTracking, useClientLocationStore } from '@/store/useClientLocationStore';

interface Props {
  shopRoute?: string;
}

export function DiscoverScreen({ shopRoute = '/(public)/shop' }: Props) {
  const router = useRouter();
  const { session, guestMode, setPostAuthPath } = useAuthStore();
  const [view, setView] = useState<'map' | 'list'>('map');
  const [query, setQuery] = useState('');
  const [mobileOnly, setMobileOnly] = useState(false);
  const [shopOnly, setShopOnly] = useState(false);
  const [minimumRating, setMinimumRating] = useState(0);
  const [withinRadius, setWithinRadius] = useState(true);
  const [selectedVendorId, setSelectedVendorId] = useState<string | null>(null);
  const clientCoords = useClientLocationStore((state) => state.coordinates);

  useFocusEffect(startClientLocationTracking);

  const debouncedQuery = useDebouncedValue(query.trim(), 250);

  const { data: matchingVendors = [], error, isLoading, isPlaceholderData } = useQuery({
    queryKey: ['vendors', debouncedQuery, mobileOnly, shopOnly, minimumRating],
    // Keep showing the last results while a new search loads, instead of
    // flashing an empty "no shops" state on every keystroke.
    placeholderData: keepPreviousData,
    queryFn: () =>
      listVendors({
        query: debouncedQuery,
        mobileOnly,
        shopOnly,
        minimumRating,
        category: 'all',
      }),
  });

  const { vendors, outsideRadiusCount } = useMemo(
    () => rankVendorsForClient(matchingVendors, clientCoords, withinRadius ? DEFAULT_NEARBY_RADIUS_MILES : null),
    [matchingVendors, clientCoords, withinRadius],
  );
  // A pin tap pulls that vendor to the top of the results; the map keeps the
  // ranked list so reordering never re-frames it.
  const resultVendors = useMemo(() => prioritizeVendor(vendors, selectedVendorId), [vendors, selectedVendorId]);
  const selectedVisible = Boolean(selectedVendorId) && resultVendors[0]?.id === selectedVendorId;
  const featuredVendor = resultVendors[0];

  // Typing is pending until the debounce settles; placeholder data means the
  // new search is in flight (background refetches don't count).
  const searching = query.trim() !== debouncedQuery || isPlaceholderData;
  const activeFilterLabels = [
    query.trim() ? `"${query.trim()}"` : null,
    shopOnly ? BOOKING_TYPE_LABELS.shop : null,
    mobileOnly ? BOOKING_TYPE_LABELS.mobile : null,
    minimumRating ? `Rating ${minimumRating}+` : null,
  ].filter((label): label is string => Boolean(label));
  const clearFilters = () => {
    setQuery('');
    setMobileOnly(false);
    setShopOnly(false);
    setMinimumRating(0);
  };

  // A new search or filter set starts from the nearest-first ordering again.
  useEffect(() => {
    setSelectedVendorId(null);
  }, [debouncedQuery, mobileOnly, shopOnly, minimumRating, withinRadius]);

  return (
    <Screen>
      <View style={styles.header}>
        <View style={styles.headerRow}>
          <Text style={typography.titleLg}>Nearby service providers</Text>
          {session ? (
            <Pressable onPress={() => router.push('/(client)/profile')} hitSlop={12}>
              <Ionicons name="person-circle-outline" size={28} color={colors.textPrimary} />
            </Pressable>
          ) : null}
        </View>
        <Text style={styles.subtitle}>Search tires, oil changes, diagnostics, and mobile mechanics around you.</Text>
        {guestMode && !session ? (
          <View style={styles.guestTabs}>
            <View style={[styles.guestTab, styles.guestTabActive]}>
              <Text style={[styles.guestTabText, styles.guestTabTextActive]}>Guest</Text>
            </View>
            <Pressable
              onPress={() => {
                setPostAuthPath('/(client)');
                router.push('/(auth)');
              }}
              hitSlop={8}
              style={styles.guestTab}
            >
              <Text style={styles.guestTabText}>Log In</Text>
            </Pressable>
          </View>
        ) : null}
      </View>

      <LocationStatusBanner />

      <View style={styles.searchBox}>
        <Ionicons name="search" size={18} color={colors.textTertiary} />
        <TextInput
          value={query}
          onChangeText={(text) => setQuery(sanitizeText(text, 80))}
          placeholder="Search shops, services, or mobile mechanics"
          placeholderTextColor={colors.textTertiary}
          style={styles.searchInput}
          maxLength={80}
          returnKeyType="search"
          accessibilityLabel="Search vendors"
        />
        {searching ? (
          <ActivityIndicator
            size="small"
            color={colors.surfaceAccent}
            accessibilityLabel="Searching"
            testID="discover-searching"
          />
        ) : null}
        {query ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={10} onPress={() => setQuery('')}>
            <Ionicons name="close-circle" size={18} color={colors.textTertiary} />
          </Pressable>
        ) : null}
      </View>

      <View style={styles.inline}>
        <FilterChip label="Map View" active={view === 'map'} onPress={() => setView('map')} />
        <FilterChip label="List View" active={view === 'list'} onPress={() => setView('list')} />
      </View>

      <View style={styles.inline}>
        <FilterChip label={BOOKING_TYPE_LABELS.shop} active={shopOnly} onPress={() => setShopOnly((value) => !value)} />
        <FilterChip label={BOOKING_TYPE_LABELS.mobile} active={mobileOnly} onPress={() => setMobileOnly((value) => !value)} />
        <FilterChip label="Rating 4.5+" active={minimumRating === 4.5} onPress={() => setMinimumRating((value) => (value === 4.5 ? 0 : 4.5))} />
        {clientCoords ? (
          <FilterChip
            label={`Within ${DEFAULT_NEARBY_RADIUS_MILES} mi`}
            active={withinRadius}
            onPress={() => setWithinRadius((value) => !value)}
          />
        ) : null}
      </View>

      {activeFilterLabels.length ? (
        <View style={styles.activeFilters} accessibilityLiveRegion="polite">
          <Text style={styles.activeFiltersText} numberOfLines={2}>
            {`${activeFilterLabels.length} ${activeFilterLabels.length === 1 ? 'filter' : 'filters'} active · ${activeFilterLabels.join(', ')}`}
          </Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Clear all filters" hitSlop={8} onPress={clearFilters}>
            <Text style={styles.activeFiltersClear}>Clear</Text>
          </Pressable>
        </View>
      ) : null}

      {view === 'map' ? (
        <MapPreview
          vendors={vendors}
          clientCoords={clientCoords}
          selectedVendorId={selectedVendorId}
          onSelectVendor={setSelectedVendorId}
        />
      ) : null}

      {featuredVendor && view === 'map' ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Open ${featuredVendor.name}`}
          onPress={() => router.push(`${shopRoute}/${featuredVendor.id}` as never)}
        >
          <View style={[styles.previewCard, selectedVisible && styles.previewCardSelected]}>
            {selectedVisible ? <Text style={styles.previewEyebrow}>Selected on map</Text> : null}
            <Text style={styles.previewTitle}>{featuredVendor.name}</Text>
            <Text style={styles.previewMeta}>⭐ {featuredVendor.rating} · {featuredVendor.nextAvailable}</Text>
          </View>
        </Pressable>
      ) : null}

      <SectionHeader
        title="Available now"
        actionLabel={isLoading ? 'Loading...' : error ? 'Error' : searching ? 'Searching...' : `${vendors.length} results`}
      />

      {isLoading ? (
        <View style={styles.loadingRow} accessibilityRole="progressbar" accessibilityLabel="Loading shops">
          <ActivityIndicator color={colors.surfaceAccent} />
          <Text style={styles.loadingText}>Finding shops near you…</Text>
        </View>
      ) : error ? (
        <EmptyState
          title="Could not load shops"
          body={error instanceof Error ? error.message : 'Supabase did not return vendor data for this build.'}
        />
      ) : resultVendors.length ? (
        resultVendors.map((vendor) => (
          <VendorCard
            key={vendor.id}
            vendor={vendor}
            highlighted={selectedVisible && vendor.id === selectedVendorId}
            distanceMiles={vendor.distanceFromClientMiles}
            onPress={() => router.push(`${shopRoute}/${vendor.id}` as never)}
            onBook={() => router.push(`${shopRoute}/${vendor.id}` as never)}
          />
        ))
      ) : outsideRadiusCount > 0 ? (
        <EmptyState
          title={`No shops within ${DEFAULT_NEARBY_RADIUS_MILES} mi`}
          body="There are shops further away. Show them all, sorted by distance."
          actionLabel="Show all shops"
          onAction={() => setWithinRadius(false)}
        />
      ) : (
        <EmptyState
          title="No shops match these filters"
          body="Try changing your search or turning off a filter to see more options."
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    gap: spacing.sm,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  guestTabs: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.borderDefault,
    backgroundColor: colors.bgElevated,
    padding: 3,
  },
  guestTab: {
    minHeight: 32,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  guestTabActive: {
    backgroundColor: colors.bgStrong,
  },
  guestTabText: {
    ...typography.labelMd,
    color: colors.surfaceBrand,
  },
  guestTabTextActive: {
    color: colors.textInverse,
  },
  subtitle: {
    ...typography.bodyMd,
    color: colors.textSecondary,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.bgElevated,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.borderDefault,
    paddingHorizontal: spacing.lg,
  },
  searchInput: {
    flex: 1,
    paddingVertical: spacing.lg,
    fontFamily: 'PlusJakartaSans_500Medium',
    color: colors.textPrimary,
  },
  activeFilters: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    backgroundColor: colors.surfaceSubtleOrange,
    borderRadius: 14,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  activeFiltersText: {
    ...typography.caption,
    color: colors.textPrimary,
    flex: 1,
  },
  activeFiltersClear: {
    ...typography.labelMd,
    color: colors.surfaceAccent,
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.lg,
  },
  loadingText: {
    ...typography.bodyMd,
    color: colors.textSecondary,
  },
  inline: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  previewCard: {
    backgroundColor: colors.bgStrong,
    borderRadius: 20,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  previewCardSelected: {
    borderWidth: 2,
    borderColor: colors.surfaceAccent,
  },
  previewEyebrow: {
    ...typography.caption,
    color: colors.surfaceAccent,
    fontWeight: '700',
  },
  previewTitle: {
    ...typography.titleSm,
    color: colors.textInverse,
  },
  previewMeta: {
    ...typography.bodyMd,
    color: '#DBEAFE',
  },
});
