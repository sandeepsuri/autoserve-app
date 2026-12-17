import { useAuthStore } from '@/store/useAuthStore';
import { useDemoDataStore } from '@/store/useDemoDataStore';
import { BookingMode, BookingRecord, BookingServiceSnapshot, Service, VendorSummary, Vehicle } from '@/types/domain';

import { calculateBookingPrice, formatVehicleLabel } from './booking-summary';
import { assertServicesEligible } from './booking-types';
import { fetchProfileNamesByIds } from './profiles';
import { extractEdgeFunctionError } from './edge-functions';
import { isSupabaseConfigured, supabase } from './supabase';
import { getVehicleById } from './vehicles';

// ─── Helpers ─────────────────────────────────────────────────────────────────

function toIsoTimestamp(date: string, time: string): string {
  const [hhmm, period] = time.split(' ');
  let [h, m] = hhmm.split(':').map(Number);
  if (period === 'PM' && h !== 12) h += 12;
  if (period === 'AM' && h === 12) h = 0;
  return `${date}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`;
}

function toNumber(value: unknown, fallback = 0): number {
  if (typeof value === 'number') return value;
  if (typeof value === 'string') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
  }
  return fallback;
}

function createDemoBookingReference(): string {
  const suffix = Math.random().toString(36).slice(2).padEnd(8, '0').slice(0, 8).toUpperCase();
  return `AS-${suffix}`;
}

// ─── Selectors (sync, demo-store only) ───────────────────────────────────────

export function getBookingsForClient(clientId: string): BookingRecord[] {
  return useDemoDataStore.getState().bookings.filter((b) => b.clientId === clientId);
}

export function getBookingsForVendor(vendorId: string): BookingRecord[] {
  return useDemoDataStore.getState().bookings.filter((b) => b.vendorId === vendorId);
}

export function getBookingByIdFromStore(bookingId: string): BookingRecord | null {
  return useDemoDataStore.getState().bookings.find((booking) => booking.id === bookingId) ?? null;
}

function getDemoBookingsForVendorOwner(ownerId: string): BookingRecord[] {
  const { bookings, vendors } = useDemoDataStore.getState();
  const ownedVendorIds = vendors.filter((vendor) => vendor.ownerId === ownerId).map((vendor) => vendor.id);
  return bookings.filter((booking) => ownedVendorIds.includes(booking.vendorId));
}

// ─── DB row mapping ───────────────────────────────────────────────────────────

function rowToRecord(item: Record<string, unknown>): BookingRecord {
  const serviceIds: string[] =
    Array.isArray(item.service_ids) && (item.service_ids as unknown[]).length
      ? (item.service_ids as string[])
      : typeof item.service_id === 'string'
        ? [item.service_id]
        : [];

  const services: BookingServiceSnapshot[] = Array.isArray(item.services_snapshot)
    ? (item.services_snapshot as BookingServiceSnapshot[])
    : [];

  const total = toNumber(item.total);

  return {
    id: item.id as string,
    bookingOrigin: (item.booking_origin as BookingRecord['bookingOrigin'] | undefined) ?? 'client',
    publicReference: (item.public_reference as string | undefined) ?? undefined,
    clientId: (item.client_id as string | null | undefined) ?? undefined,
    clientName: (item.client_name as string | undefined) ?? undefined,
    guestEmail: (item.guest_email as string | undefined) ?? undefined,
    guestPhone: (item.guest_phone as string | undefined) ?? undefined,
    vendorId: item.vendor_id as string,
    vendorName: (item.vendor_name as string | undefined) ?? undefined,
    vehicleId: (item.vehicle_id as string | null | undefined) ?? undefined,
    vehicleLabel: (item.vehicle_label as string | undefined) ?? undefined,
    vehicleMake: (item.vehicle_make as string | undefined) ?? undefined,
    vehicleModel: (item.vehicle_model as string | undefined) ?? undefined,
    vehicleYear: (item.vehicle_year as string | undefined) ?? undefined,
    vehicleTrim: (item.vehicle_trim as string | undefined) ?? undefined,
    vehicleColor: (item.vehicle_color as string | undefined) ?? undefined,
    vehiclePlate: (item.vehicle_plate as string | undefined) ?? undefined,
    serviceIds,
    services,
    bookingMode: item.booking_mode as BookingMode,
    mobileAddress: (item.mobile_address as string | undefined) ?? undefined,
    scheduledAt: item.scheduled_at as string,
    appointmentDate: (item.appointment_date as string | undefined) ?? undefined,
    appointmentTime: (item.appointment_time as string | undefined) ?? undefined,
    status: item.status as BookingRecord['status'],
    notes: (item.notes as string | undefined) ?? undefined,
    photos: Array.isArray(item.photos) ? (item.photos as string[]) : [],
    subtotal: toNumber(item.subtotal),
    serviceFee: toNumber(item.service_fee),
    total,
    totalPrice: total,
    stripePaymentIntentId: (item.stripe_payment_intent_id as string | undefined) ?? undefined,
    paymentStatus: (item.payment_status as BookingRecord['paymentStatus'] | undefined) ?? undefined,
    applicationFeeAmount:
      item.application_fee_amount === null || item.application_fee_amount === undefined
        ? undefined
        : toNumber(item.application_fee_amount),
    createdAt: item.created_at as string,
    updatedAt: (item.updated_at as string | undefined) ?? undefined,
  };
}

// How the client pays for a booking: in-app via Stripe when a payment intent
// exists, otherwise directly at the vendor (vendor wasn't payout-ready when
// the booking was created).
export function bookingPaymentLabel(booking: Pick<BookingRecord, 'paymentStatus'>): string {
  if (booking.paymentStatus === 'captured') return 'Paid online';
  if (booking.paymentStatus === 'requires_capture') return 'Paid online · held';
  return 'Pay at shop';
}

// ─── List ─────────────────────────────────────────────────────────────────────

export async function listBookingsForCurrentUser(): Promise<BookingRecord[]> {
  const { session, guestMode, guestClientId } = useAuthStore.getState();

  if (!session) {
    if (guestMode && guestClientId) {
      return useDemoDataStore.getState().bookings.filter((b) => b.clientId === guestClientId);
    }
    return [];
  }

  const isVendor = useAuthStore.getState().vendorCapability?.hasActiveVendor === true;

  if (!isSupabaseConfigured || !supabase) {
    return isVendor
      ? getDemoBookingsForVendorOwner(session.userId)
      : useDemoDataStore.getState().bookings.filter((booking) => booking.clientId === session.userId);
  }

  let data: Record<string, unknown>[] | null = null;
  let error: unknown = null;

  if (isVendor) {
    const response = await supabase.rpc('bookings_for_current_vendor');
    data = response.data as Record<string, unknown>[] | null;
    error = response.error;
    if (!error && data) {
      const records = data.map(rowToRecord);
      const ids = records.map((r) => r.clientId).filter((id): id is string => Boolean(id));
      const names = await fetchProfileNamesByIds(ids);
      return records.map((r) => ({ ...r, clientName: (r.clientId ? names[r.clientId] : undefined) || r.clientName || 'Guest' }));
    }
  } else {
    const response = await supabase.from('bookings').select('*').eq('client_id', session.userId);
    data = response.data;
    error = response.error;
  }

  if (error || !data) return [];
  return data.map(rowToRecord);
}

export async function listBookingsForVendorOwner(ownerId?: string): Promise<BookingRecord[]> {
  const { session } = useAuthStore.getState();
  const resolvedOwnerId = ownerId ?? session?.userId;

  if (!resolvedOwnerId) return [];

  if (!isSupabaseConfigured || !supabase) {
    return getDemoBookingsForVendorOwner(resolvedOwnerId);
  }

  const { data, error } = await supabase.rpc('bookings_for_current_vendor');
  if (error) {
    throw new Error(error.message ?? 'Failed to load vendor bookings');
  }

  const records = ((data ?? []) as Record<string, unknown>[]).map(rowToRecord);
  const ids = records.map((r) => r.clientId).filter((id): id is string => Boolean(id));
  const names = await fetchProfileNamesByIds(ids);
  return records.map((r) => ({ ...r, clientName: (r.clientId ? names[r.clientId] : undefined) || r.clientName || 'Guest' }));
}

export async function getBookingById(bookingId: string): Promise<BookingRecord | null> {
  if (!isSupabaseConfigured || !supabase) {
    return getBookingByIdFromStore(bookingId);
  }

  const { data, error } = await supabase.from('bookings').select('*').eq('id', bookingId).maybeSingle();
  if (error || !data) return null;
  return rowToRecord(data);
}

export interface BookingClientContact {
  email?: string;
  phone?: string;
}

/**
 * Email/phone of the registered client on a booking, for the vendor that owns
 * it. Backed by the `booking_client_contact` RPC, which enforces ownership
 * server-side. Returns null when there is no client account (guest bookings
 * carry their own contact fields), the caller isn't the owner, or the RPC
 * isn't deployed yet — callers simply hide the rows.
 */
export async function getBookingClientContact(bookingId: string): Promise<BookingClientContact | null> {
  if (!bookingId) return null;
  if (!isSupabaseConfigured || !supabase) {
    const demo = useDemoDataStore.getState();
    const booking = demo.bookings.find((item) => item.id === bookingId);
    const profile = booking?.clientId ? demo.profiles.find((item) => item.id === booking.clientId) : undefined;
    return profile ? { email: profile.email || undefined, phone: profile.phone || undefined } : null;
  }

  const { data, error } = await supabase.rpc('booking_client_contact', { p_booking_id: bookingId });
  if (error) return null;
  const row = (Array.isArray(data) ? data[0] : data) as { email?: string | null; phone?: string | null } | null | undefined;
  if (!row || (!row.email && !row.phone)) return null;
  return { email: row.email ?? undefined, phone: row.phone ?? undefined };
}

// ─── Create (low-level) ───────────────────────────────────────────────────────

export async function createBooking(input: Omit<BookingRecord, 'id' | 'createdAt'>): Promise<BookingRecord> {
  const now = new Date().toISOString();
  const booking: BookingRecord = {
    ...input,
    id: `booking-${Date.now()}`,
    publicReference: input.publicReference ?? createDemoBookingReference(),
    createdAt: now,
    updatedAt: input.updatedAt ?? now,
    totalPrice: input.total,
  };

  if (!isSupabaseConfigured || !supabase) {
    useDemoDataStore.getState().addBooking(booking);
    return booking;
  }

  // Server computes prices, snapshot, and denormalized labels; direct inserts
  // on bookings are blocked by RLS so totals can't be forged client-side.
  const { data, error } = await supabase.rpc('create_booking', {
    p_vendor_id: booking.vendorId,
    p_service_ids: booking.serviceIds,
    p_vehicle_id: booking.vehicleId,
    p_booking_mode: booking.bookingMode,
    p_scheduled_at: booking.scheduledAt,
    p_appointment_date: booking.appointmentDate ?? null,
    p_appointment_time: booking.appointmentTime ?? null,
    p_mobile_address: booking.mobileAddress ?? null,
    p_notes: booking.notes ?? null,
    p_photos: booking.photos ?? [],
  });

  if (error || !data) {
    const isAuthenticated = Boolean(useAuthStore.getState().session);
    if (isAuthenticated) {
      throw new Error(error ? (error as { message?: string }).message ?? String(error) : 'Booking insert returned no data');
    }
    useDemoDataStore.getState().addBooking(booking);
    return booking;
  }

  return rowToRecord(data as Record<string, unknown>);
}

// ─── Create (high-level flow) ─────────────────────────────────────────────────

export interface CreateBookingSelections {
  vendor: Pick<VendorSummary, 'id' | 'name'>;
  vehicle: Pick<Vehicle, 'id'> & Partial<Pick<Vehicle, 'make' | 'model' | 'year' | 'nickname'>>;
  services: Pick<Service, 'id' | 'title' | 'category' | 'price' | 'durationMinutes' | 'bookingEligibility'>[];
  scheduledDate: string;
  scheduledTime: string;
  bookingMode: BookingMode;
  mobileAddress?: string;
  notes?: string;
  photos?: string[];
  clientId: string;
  clientName?: string;
}

export interface CreateGuestBookingSelections {
  vendor: Pick<VendorSummary, 'id' | 'name'>;
  vehicle: {
    make: string;
    model: string;
    year: string;
    trim?: string;
    color?: string;
    plate?: string;
  };
  contact: { name: string; email: string; phone: string };
  services: Pick<Service, 'id' | 'title' | 'category' | 'price' | 'durationMinutes' | 'bookingEligibility'>[];
  scheduledDate: string;
  scheduledTime: string;
  bookingMode: BookingMode;
  mobileAddress?: string;
  notes?: string;
  idempotencyKey: string;
}

export async function createGuestBookingFromSelections(input: CreateGuestBookingSelections): Promise<BookingRecord> {
  assertServicesEligible(input.services, input.bookingMode);
  const snapshot: BookingServiceSnapshot[] = input.services.map((service) => ({
    serviceId: service.id,
    title: service.title,
    category: service.category,
    price: service.price,
    durationMinutes: service.durationMinutes,
  }));
  const { subtotal, serviceFee, total } = calculateBookingPrice(input.services);
  const vehicleLabel = `${input.vehicle.year} ${input.vehicle.make} ${input.vehicle.model}${input.vehicle.trim ? ` ${input.vehicle.trim}` : ''}`;

  if (!isSupabaseConfigured || !supabase) {
    const now = new Date().toISOString();
    const booking: BookingRecord = {
      id: `guest-booking-${Date.now()}`,
      bookingOrigin: 'guest',
      publicReference: createDemoBookingReference(),
      clientName: input.contact.name,
      guestEmail: input.contact.email.toLowerCase(),
      guestPhone: input.contact.phone.replace(/\D/g, ''),
      vendorId: input.vendor.id,
      vendorName: input.vendor.name,
      vehicleLabel,
      vehicleMake: input.vehicle.make,
      vehicleModel: input.vehicle.model,
      vehicleYear: input.vehicle.year,
      vehicleTrim: input.vehicle.trim,
      vehicleColor: input.vehicle.color,
      vehiclePlate: input.vehicle.plate,
      serviceIds: input.services.map((service) => service.id),
      services: snapshot,
      bookingMode: input.bookingMode,
      mobileAddress: input.bookingMode === 'mobile' ? input.mobileAddress : undefined,
      scheduledAt: toIsoTimestamp(input.scheduledDate, input.scheduledTime),
      appointmentDate: input.scheduledDate,
      appointmentTime: input.scheduledTime,
      status: 'pending',
      notes: input.notes,
      subtotal,
      serviceFee,
      total,
      totalPrice: total,
      createdAt: now,
      updatedAt: now,
    };
    useDemoDataStore.getState().addBooking(booking);
    return booking;
  }

  const { data, error } = await supabase.functions.invoke('create-guest-booking', {
    body: {
      vendor_id: input.vendor.id,
      service_ids: input.services.map((service) => service.id),
      booking_mode: input.bookingMode,
      appointment_date: input.scheduledDate,
      appointment_time: input.scheduledTime,
      mobile_address: input.bookingMode === 'mobile' ? input.mobileAddress : null,
      notes: input.notes ?? null,
      guest_name: input.contact.name,
      guest_email: input.contact.email,
      guest_phone: input.contact.phone,
      vehicle_make: input.vehicle.make,
      vehicle_model: input.vehicle.model,
      vehicle_year: input.vehicle.year,
      vehicle_trim: input.vehicle.trim ?? null,
      vehicle_color: input.vehicle.color ?? null,
      vehicle_plate: input.vehicle.plate ?? null,
      idempotency_key: input.idempotencyKey,
    },
  });
  if (error) throw new Error(await extractEdgeFunctionError(error, 'Could not submit the guest booking request. Please try again.'));
  const payload = data as { booking?: Record<string, unknown>; error?: string };
  if (payload.error) throw new Error(payload.error);
  if (!payload.booking) throw new Error('Guest booking did not return a confirmation.');
  return rowToRecord(payload.booking);
}

export async function createBookingFromSelections(input: CreateBookingSelections): Promise<BookingRecord> {
  const { vendor, vehicle, services, scheduledDate, scheduledTime, bookingMode, mobileAddress, notes, photos, clientId, clientName } = input;
  assertServicesEligible(services, bookingMode);

  if (!vehicle.id) {
    throw new Error('A vehicle is required to book a service.');
  }

  const snapshot: BookingServiceSnapshot[] = services.map((s) => ({
    serviceId: s.id,
    title: s.title,
    category: s.category,
    price: s.price,
    durationMinutes: s.durationMinutes,
  }));

  const { subtotal, serviceFee, total } = calculateBookingPrice(services);

  let vehicleLabel: string | undefined;
  if (vehicle.year && vehicle.make && vehicle.model) {
    vehicleLabel = formatVehicleLabel({ year: vehicle.year, make: vehicle.make, model: vehicle.model, nickname: vehicle.nickname });
  } else {
    // id-only path: fetch saved vehicle for the label
    const saved = await getVehicleById(vehicle.id);
    if (saved) vehicleLabel = formatVehicleLabel(saved);
  }

  return createBooking({
    bookingOrigin: 'client',
    clientId,
    clientName,
    vendorId: vendor.id,
    vendorName: vendor.name,
    vehicleId: vehicle.id,
    vehicleLabel,
    serviceIds: services.map((s) => s.id),
    services: snapshot,
    bookingMode,
    mobileAddress,
    scheduledAt: toIsoTimestamp(scheduledDate, scheduledTime),
    appointmentDate: scheduledDate,
    appointmentTime: scheduledTime,
    status: 'pending',
    notes,
    photos,
    subtotal,
    serviceFee,
    total,
    totalPrice: total,
    updatedAt: new Date().toISOString(),
  });
}

// ─── Update status ────────────────────────────────────────────────────────────

export async function updateBookingStatus(bookingId: string, status: BookingRecord['status']): Promise<BookingRecord | null> {
  if (!isSupabaseConfigured || !supabase) {
    useDemoDataStore.getState().updateBookingStatus(bookingId, status);
    return getBookingByIdFromStore(bookingId);
  }

  const isVendor = useAuthStore.getState().vendorCapability?.hasActiveVendor === true;

  if (isVendor) {
    const { data, error } = await supabase.rpc('update_booking_status_as_vendor', {
      p_booking_id: bookingId,
      p_status: status,
    });
    if (error) throw new Error(error.message ?? 'Failed to update booking status');
    if (!data) throw new Error('Booking update did not return a row');
    return rowToRecord(data as Record<string, unknown>);
  }

  // Client path — RLS uses `client_id = auth.uid()` (no subquery), works directly.
  const { data, error } = await supabase
    .from('bookings')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', bookingId)
    .select('*')
    .maybeSingle();
  if (error) throw new Error(error.message ?? 'Failed to update booking status');
  if (!data) throw new Error('Booking update did not affect any rows');
  return rowToRecord(data);
}
