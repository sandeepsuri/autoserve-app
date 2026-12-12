import { useAuthStore } from '@/store/useAuthStore';
import { useDemoDataStore } from '@/store/useDemoDataStore';
import { UserProfile } from '@/types/domain';

import { isSupabaseConfigured, supabase } from './supabase';
import { nameSchema, phoneSchema } from './validation';

export async function fetchProfileNamesByIds(ids: string[]): Promise<Record<string, string>> {
  if (!ids.length || !isSupabaseConfigured || !supabase) return {};
  const unique = Array.from(new Set(ids));
  const { data } = await supabase.from('profiles').select('id, full_name').in('id', unique);
  return Object.fromEntries(
    (data ?? []).map((r: { id: string; full_name: string | null }) => [r.id, r.full_name ?? '']),
  );
}

export interface ProfileEditInput {
  fullName: string;
  /** Optional; blank clears it. Otherwise must be a 10-digit number. */
  phone: string;
}

export type ProfileEditErrors = Partial<Record<keyof ProfileEditInput, string>>;

const fullNameSchema = nameSchema('Name');

/** Validates and normalises editable profile fields. */
export function validateProfileEdit(input: ProfileEditInput):
  | { ok: true; value: { fullName: string; phone: string | null } }
  | { ok: false; errors: ProfileEditErrors } {
  const errors: ProfileEditErrors = {};
  const name = fullNameSchema.safeParse(input.fullName);
  if (!name.success) errors.fullName = name.error.issues[0]?.message ?? 'Enter your name';

  let phone: string | null = null;
  if (input.phone.trim()) {
    const parsed = phoneSchema.safeParse(input.phone);
    if (parsed.success) phone = parsed.data;
    else errors.phone = parsed.error.issues[0]?.message ?? 'Enter a valid phone number';
  }

  if (!name.success || errors.phone) return { ok: false, errors };
  return { ok: true, value: { fullName: name.data, phone } };
}

/**
 * Updates the signed-in user's own name and phone. Only these columns are
 * written: role/business_type are guarded by a DB trigger and email belongs to
 * the auth account.
 */
export async function updateOwnProfile(input: ProfileEditInput): Promise<UserProfile> {
  const { session, profile } = useAuthStore.getState();
  if (!session) throw new Error('Sign in to edit your profile.');

  const result = validateProfileEdit(input);
  if (!result.ok) throw new Error(result.errors.fullName ?? result.errors.phone ?? 'Check your details.');
  const { fullName, phone } = result.value;

  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('profiles')
      .update({ full_name: fullName, phone })
      .eq('id', session.userId)
      .select('id');
    if (error) throw new Error(error.message ?? 'Could not save your profile.');
    // RLS can silently filter the update to zero rows; don't report success then.
    if (!data?.length) throw new Error('Could not save your profile. Please try again.');
  }

  const nextProfile: UserProfile = {
    ...(profile ?? { id: session.userId, email: session.email }),
    id: session.userId,
    email: profile?.email ?? session.email,
    fullName,
    phone: phone ?? undefined,
  };

  if (!isSupabaseConfigured || !supabase) {
    useDemoDataStore.getState().addOrUpdateProfile(nextProfile);
  }

  useAuthStore.getState().setSessionData(session, nextProfile);
  return nextProfile;
}
