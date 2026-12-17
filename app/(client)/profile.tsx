import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { AppButton } from '@/components/AppButton';
import { AppCard } from '@/components/AppCard';
import { AppTextField } from '@/components/AppTextField';
import { BookingSummaryCard } from '@/components/BookingSummaryCard';
import { Screen } from '@/components/Screen';
import { SignOutButton } from '@/components/SignOutButton';
import { colors, spacing, typography } from '@/constants/theme';
import { formatPhoneNumber } from '@/lib/format';
import { ProfileEditErrors, updateOwnProfile, validateProfileEdit } from '@/lib/profiles';
import { useAuthStore } from '@/store/useAuthStore';

export default function ClientProfileScreen() {
  const { profile, session, guestMode } = useAuthStore();
  const [editing, setEditing] = useState(false);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [errors, setErrors] = useState<ProfileEditErrors>({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  const startEditing = () => {
    setFullName(profile?.fullName ?? '');
    setPhone(profile?.phone ? formatPhoneNumber(profile.phone) : '');
    setErrors({});
    setSaveError(null);
    setSavedNotice(false);
    setEditing(true);
  };

  const cancelEditing = () => {
    setEditing(false);
    setErrors({});
    setSaveError(null);
  };

  const save = async () => {
    const result = validateProfileEdit({ fullName, phone });
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    setErrors({});
    setSaving(true);
    setSaveError(null);
    try {
      await updateOwnProfile({ fullName, phone });
      setEditing(false);
      setSavedNotice(true);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Could not save your profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen>
      <Text style={typography.titleLg}>Profile</Text>

      {editing ? (
        <AppCard style={styles.form}>
          <Text style={styles.formTitle}>Edit profile</Text>
          <AppTextField
            label="Full name"
            value={fullName}
            onChangeText={setFullName}
            required
            autoCapitalize="words"
            autoComplete="name"
            maxLength={60}
            errorText={errors.fullName}
          />
          <AppTextField
            label="Phone"
            value={phone}
            onChangeText={setPhone}
            placeholder="(416) 555-0123"
            keyboardType="phone-pad"
            autoComplete="tel"
            maxLength={20}
            helperText="Shared with shops you book so they can reach you."
            errorText={errors.phone}
          />
          <View style={styles.readOnly}>
            <Text style={styles.readOnlyLabel}>Email</Text>
            <Text style={styles.readOnlyValue}>{session?.email}</Text>
            <Text style={styles.readOnlyHint}>Email is tied to your sign-in and can&apos;t be changed here.</Text>
          </View>
          {saveError ? <Text style={styles.error} accessibilityLiveRegion="polite">{saveError}</Text> : null}
          <View style={styles.actions}>
            <AppButton label="Cancel" variant="secondary" onPress={cancelEditing} disabled={saving} style={styles.action} />
            <AppButton label={saving ? 'Saving…' : 'Save'} onPress={() => { void save(); }} disabled={saving} style={styles.action} />
          </View>
        </AppCard>
      ) : (
        <>
          <BookingSummaryCard
            title="Account"
            rows={[
              { label: 'Name', value: profile?.fullName ?? 'Guest user' },
              { label: 'Email', value: session?.email ?? (guestMode ? 'Guest browsing enabled' : 'No active session') },
              ...(session ? [{ label: 'Phone', value: profile?.phone ? formatPhoneNumber(profile.phone) : 'Not added' }] : []),
              { label: 'Role', value: profile?.role ?? 'guest' },
            ]}
          />
          {savedNotice ? <Text style={styles.saved} accessibilityLiveRegion="polite">Profile updated</Text> : null}
          {session ? <AppButton label="Edit profile" variant="secondary" onPress={startEditing} /> : null}
        </>
      )}

      {session && !editing ? <SignOutButton /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  form: {
    gap: spacing.lg,
  },
  formTitle: {
    ...typography.titleSm,
    color: colors.textPrimary,
  },
  readOnly: {
    gap: spacing.xs,
  },
  readOnlyLabel: {
    ...typography.labelMd,
    color: colors.textPrimary,
  },
  readOnlyValue: {
    ...typography.bodyMd,
    color: colors.textSecondary,
  },
  readOnlyHint: {
    ...typography.caption,
    color: colors.textTertiary,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  action: {
    flex: 1,
  },
  error: {
    ...typography.caption,
    color: colors.danger,
  },
  saved: {
    ...typography.caption,
    color: colors.surfaceSuccess,
  },
});
