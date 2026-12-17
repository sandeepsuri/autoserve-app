import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AppCard } from './AppCard';
import { colors, typography } from '@/constants/theme';

interface Props {
  label: string;
  value: string;
  helper?: string;
  /** When provided the card becomes a button and shows a chevron affordance. */
  onPress?: () => void;
  accessibilityHint?: string;
}

export function StatCard({ label, value, helper, onPress, accessibilityHint }: Props) {
  const body = (
    <AppCard style={styles.card}>
      <View style={styles.labelRow}>
        <Text style={styles.label}>{label}</Text>
        {onPress ? <Text style={styles.chevron}>›</Text> : null}
      </View>
      <Text style={typography.titleLg}>{value}</Text>
      {helper ? <Text style={styles.helper}>{helper}</Text> : null}
    </AppCard>
  );

  if (!onPress) return body;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value}`}
      accessibilityHint={accessibilityHint}
      onPress={onPress}
      style={({ pressed }) => [styles.pressable, pressed && styles.pressed]}
    >
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    minWidth: 0,
  },
  pressable: {
    flex: 1,
    minWidth: 0,
  },
  pressed: {
    opacity: 0.85,
    transform: [{ scale: 0.98 }],
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 6,
    marginBottom: 8,
  },
  label: {
    ...typography.caption,
    color: colors.textSecondary,
    flexShrink: 1,
  },
  chevron: {
    ...typography.labelMd,
    color: colors.textTertiary,
    lineHeight: 16,
  },
  helper: {
    ...typography.caption,
    color: colors.surfaceSuccess,
    marginTop: 6,
  },
});
