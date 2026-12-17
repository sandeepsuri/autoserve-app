import { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppCard } from '@/components/AppCard';
import { EmptyState } from '@/components/EmptyState';
import { FilterChip } from '@/components/FilterChip';
import { colors, radius, spacing, typography } from '@/constants/theme';
import { formatPrice } from '@/lib/booking-summary';
import { earningsBreakdown } from '@/lib/earnings';
import { BookingRecord } from '@/types/domain';

export interface EarningsScope {
  key: string;
  label: string;
  /** One-line explanation of which bookings count, shown under the total. */
  description: string;
  bookings: BookingRecord[];
}

interface Props {
  visible: boolean;
  onClose: () => void;
  title: string;
  /** One or more booking sets the vendor can switch between (e.g. This week / All time). */
  scopes: EarningsScope[];
  initialScopeKey?: string;
}

export function EarningsBreakdownSheet({ visible, onClose, title, scopes, initialScopeKey }: Props) {
  const [scopeKey, setScopeKey] = useState(initialScopeKey ?? scopes[0]?.key);

  useEffect(() => {
    if (visible) setScopeKey(initialScopeKey ?? scopes[0]?.key);
    // Reset to the requested scope each time the sheet opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const scope = scopes.find((item) => item.key === scopeKey) ?? scopes[0];
  const breakdown = useMemo(() => earningsBreakdown(scope?.bookings ?? []), [scope]);

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.header}>
          <View style={styles.headerSide} />
          <Text style={styles.title}>{title}</Text>
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close earnings breakdown" style={styles.headerSide} hitSlop={8}>
            <Text style={styles.closeLabel}>Done</Text>
          </Pressable>
        </View>

        <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
          {scopes.length > 1 ? (
            <View style={styles.scopes}>
              {scopes.map((item) => (
                <FilterChip key={item.key} label={item.label} active={item.key === scope?.key} onPress={() => setScopeKey(item.key)} />
              ))}
            </View>
          ) : null}

          <View style={styles.totalCard}>
            <Text style={styles.totalLabel}>Total</Text>
            <Text style={styles.totalValue} testID="earnings-total">{formatPrice(breakdown.total)}</Text>
            <Text style={styles.totalMeta}>
              {`${breakdown.bookingCount} ${breakdown.bookingCount === 1 ? 'booking' : 'bookings'} · ${scope?.description ?? ''}`}
            </Text>
          </View>

          {breakdown.lines.length ? (
            <AppCard style={styles.linesCard}>
              <Text style={styles.sectionTitle}>By service</Text>
              {breakdown.lines.map((line) => (
                <View key={line.key} style={styles.line} accessible accessibilityLabel={`${line.title}, ${formatPrice(line.revenue)}, ${line.bookingCount} ${line.bookingCount === 1 ? 'booking' : 'bookings'}`}>
                  <View style={styles.lineTop}>
                    <View style={styles.lineCopy}>
                      <Text style={styles.lineTitle} numberOfLines={2}>{line.title}</Text>
                      <Text style={styles.lineMeta}>
                        {`${line.bookingCount} ${line.bookingCount === 1 ? 'booking' : 'bookings'} · ${Math.round(line.share * 100)}%`}
                      </Text>
                    </View>
                    <Text style={styles.lineValue}>{formatPrice(line.revenue)}</Text>
                  </View>
                  <View style={styles.bar}>
                    <View style={[styles.barFill, { width: `${Math.max(line.share * 100, 2)}%` }]} />
                  </View>
                </View>
              ))}

              <View style={styles.reconcile}>
                <View style={styles.reconcileRow}>
                  <Text style={styles.reconcileLabel}>Services</Text>
                  <Text style={styles.reconcileValue}>{formatPrice(breakdown.servicesTotal)}</Text>
                </View>
                {breakdown.fees !== 0 ? (
                  <View style={styles.reconcileRow}>
                    <Text style={styles.reconcileLabel}>Booking fees</Text>
                    <Text style={styles.reconcileValue}>{formatPrice(breakdown.fees)}</Text>
                  </View>
                ) : null}
                <View style={styles.reconcileRow}>
                  <Text style={styles.reconcileTotalLabel}>Total</Text>
                  <Text style={styles.reconcileTotalLabel}>{formatPrice(breakdown.total)}</Text>
                </View>
              </View>
            </AppCard>
          ) : (
            <EmptyState title="No earnings yet" body="Revenue from bookings in this period will be broken down by service here." />
          )}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.bgBase,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderDefault,
    backgroundColor: colors.bgElevated,
  },
  headerSide: {
    minWidth: 60,
    alignItems: 'flex-end',
  },
  title: {
    ...typography.labelLg,
    color: colors.textPrimary,
  },
  closeLabel: {
    ...typography.labelMd,
    color: colors.surfaceBrand,
  },
  scroll: { flex: 1 },
  content: {
    padding: spacing.lg,
    gap: spacing.lg,
  },
  scopes: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  totalCard: {
    backgroundColor: colors.bgStrong,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  totalLabel: {
    ...typography.caption,
    color: '#CBD5E1',
  },
  totalValue: {
    ...typography.titleLg,
    color: colors.textInverse,
  },
  totalMeta: {
    ...typography.caption,
    color: '#CBD5E1',
  },
  linesCard: {
    gap: spacing.lg,
  },
  sectionTitle: {
    ...typography.titleSm,
    color: colors.textPrimary,
  },
  line: {
    gap: spacing.sm,
  },
  lineTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  lineCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  lineTitle: {
    ...typography.labelMd,
    color: colors.textPrimary,
  },
  lineMeta: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  lineValue: {
    ...typography.labelMd,
    color: colors.textPrimary,
  },
  bar: {
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.bgBase,
    overflow: 'hidden',
  },
  barFill: {
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.surfaceBrand,
  },
  reconcile: {
    borderTopWidth: 1,
    borderTopColor: colors.borderDefault,
    paddingTop: spacing.md,
    gap: spacing.xs,
  },
  reconcileRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  reconcileLabel: {
    ...typography.bodyMd,
    color: colors.textSecondary,
  },
  reconcileValue: {
    ...typography.bodyMd,
    color: colors.textPrimary,
  },
  reconcileTotalLabel: {
    ...typography.labelMd,
    color: colors.textPrimary,
  },
});
