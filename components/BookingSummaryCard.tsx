import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, spacing, typography } from '@/constants/theme';

import { AppCard } from './AppCard';

interface Props {
  title: string;
  rows: SummaryRow[];
}

export interface SummaryRow {
  label: string;
  value: string;
  /** Makes the value a link (e.g. call/email). */
  onPress?: () => void;
  accessibilityLabel?: string;
}

export function BookingSummaryCard({ title, rows }: Props) {
  return (
    <AppCard style={styles.card}>
      <Text style={typography.titleSm}>{title}</Text>
      {rows.map((row) => (
        <View style={styles.row} key={row.label}>
          <Text style={styles.label}>{row.label}</Text>
          {row.onPress ? (
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={row.accessibilityLabel ?? `${row.label}: ${row.value}`}
              onPress={row.onPress}
              hitSlop={6}
              style={styles.valueLink}
            >
              <Text style={[styles.value, styles.valueLinkText]}>{row.value}</Text>
            </Pressable>
          ) : (
            <Text style={styles.value}>{row.value}</Text>
          )}
        </View>
      ))}
    </AppCard>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.md,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.lg,
  },
  label: {
    ...typography.bodyMd,
    color: colors.textSecondary,
  },
  value: {
    ...typography.labelMd,
    color: colors.textPrimary,
    flexShrink: 1,
    textAlign: 'right',
  },
  valueLink: {
    flexShrink: 1,
  },
  valueLinkText: {
    color: colors.surfaceBrand,
    textDecorationLine: 'underline',
  },
});
