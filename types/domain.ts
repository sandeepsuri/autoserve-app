// Re-export availability types so domain consumers don't need to import from the store
export type {
  VendorAvailability,
  DayRule,
  DayOfWeek,
  BlockedPeriod,
  QuickControls,
  ServiceModeRules,
  SlotLengthMinutes,
  TimeString,
  TimeBlock,
} from '@/store/useVendorAvailabilityStore';
import type { VendorAvailability } from '@/store/useVendorAvailabilityStore';

export type UserRole = 'client' | 'vendor';
export type BusinessType = 'shop' | 'solo';
export type BookingStatus = 'pending' | 'confirmed' | 'completed' | 'cancelled';
export type PaymentStatus = 'unpaid' | 'requires_capture' | 'captured' | 'canceled' | 'failed';
export type BookingMode = 'shop' | 'mobile';
export type BookingOrigin = 'client' | 'guest';
export type ServiceCategory =
  | 'tire'
  | 'oil'
  | 'brakes'
  | 'diagnostics'
  | 'repairs'
  | 'bodywork'
  | 'detailing'
  | 'tint';
export type VendorLocationMode = 'fixed' | 'mobile' | 'hybrid';
export type VendorStripeTransfersStatus = 'inactive' | 'pending' | 'active';
export type VendorApplicationStatus =
  | 'draft'
  | 'submitted'
  | 'under_review'
  | 'approved'
  | 'rejected'
  | 'needs_more_info'
  | 'suspended';

export interface AppSession {
  userId: string;
  email: string;
}

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  phone?: string;
  avatarUrl?: string;
  role?: UserRole;
  businessType?: BusinessType;
}

export interface Coordinates {
  latitude: number;
  longitude: number;
}

export interface VendorSummary {
  id: string;
  ownerId: string;
  businessType: BusinessType;
  name: string;
  description: string;
  address: string;
  distanceMiles: number;
  rating: number;
  reviewCount: number;
  locationMode?: VendorLocationMode;
  bookingModes?: BookingMode[];
  mobileServiceEnabled: boolean;
  serviceRadiusMiles: number;
  nextAvailable: string;
  heroImage: string;
  serviceCategories: ServiceCategory[];
  coordinates: Coordinates;
  stripeAccountId?: string;
  stripeTransfersStatus?: VendorStripeTransfersStatus;
  stripeAccountUpdatedAt?: string;
}

/** Which booking types a service can be booked under. */
export type ServiceEligibility = BookingMode | 'both';

export interface Service {
  id: string;
  vendorId: string;
  title: string;
  category: ServiceCategory;
  durationMinutes: number;
  price: number;
  active: boolean;
  bookingEligibility: ServiceEligibility;
  description?: string;
  image?: string;
}

export interface VendorOnboardingProfileDraft {
  businessName?: string;
  description?: string;
  contactName?: string;
  contactEmail?: string;
  contactPhone?: string;
  website?: string;
  socialHandle?: string;
}

export interface VendorOnboardingLocationDraft {
  mode?: VendorLocationMode;
  address?: string;
  coordinates?: Partial<Coordinates>;
  serviceRadiusMiles?: number;
}

export interface VendorOnboardingServiceDraft {
  id?: string;
  title?: string;
  category?: ServiceCategory;
  description?: string;
  durationMinutes?: number;
  price?: number;
  active?: boolean;
}

export interface VendorOnboardingDraft {
  ownerId: string;
  applicationId?: string;
  applicationStatus?: VendorApplicationStatus;
  businessType?: BusinessType;
  profile: VendorOnboardingProfileDraft;
  location: VendorOnboardingLocationDraft;
  services: VendorOnboardingServiceDraft[];
  /** Availability is captured in the onboarding availability step */
  availabilityConfigured?: boolean;
  /** The configured weekly availability, persisted on submit and materialized on approval */
  availability?: VendorAvailability;
  completed: boolean;
  submittedAt?: string;
  reviewerNotes?: string;
  updatedAt?: string;
}

export interface VendorApplication {
  id: string;
  ownerId: string;
  status: VendorApplicationStatus;
  businessType?: BusinessType;
  profile: VendorOnboardingProfileDraft;
  location: VendorOnboardingLocationDraft;
  services: VendorOnboardingServiceDraft[];
  submittedAt?: string;
  reviewerNotes?: string;
  updatedAt?: string;
}

export type VerificationDocumentType = 'license' | 'insurance' | 'id' | 'proof_of_address' | 'other';
export type VerificationDocumentReviewStatus = 'pending' | 'accepted' | 'rejected';

export interface VerificationDocument {
  id: string;
  applicationId: string;
  ownerId: string;
  documentType: VerificationDocumentType;
  storagePath: string;
  reviewStatus: VerificationDocumentReviewStatus;
  reviewerNotes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface VendorOnboardingDraftPatch {
  businessType?: BusinessType;
  profile?: Partial<VendorOnboardingProfileDraft>;
  location?: {
    mode?: VendorLocationMode;
    address?: string;
    coordinates?: Partial<Coordinates>;
    serviceRadiusMiles?: number;
  };
  services?: VendorOnboardingServiceDraft[];
  availabilityConfigured?: boolean;
  completed?: boolean;
  submittedAt?: string;
}

export interface BookingServiceSnapshot {
  serviceId: string;
  title: string;
  category: ServiceCategory;
  price: number;
  durationMinutes: number;
}

export interface Review {
  id: string;
  bookingId: string;
  vendorId: string;
  clientId: string;
  author: string;
  rating: number;
  text: string;
  createdAt: string;
}

export interface Vehicle {
  id: string;
  ownerId: string;
  make: string;
  model: string;
  year: string;
  trim?: string;
  plate?: string;
  color?: string;
  photoUrl?: string;
  nickname?: string;
  isDefault?: boolean;
}

export interface BookingDraft {
  vendorId?: string;
  serviceId?: string;
  serviceIds?: string[];
  /** Explains services removed because they can no longer be booked. */
  serviceRemovalNotice?: string;
  vehicleId?: string;
  vehicleMake?: string;
  vehicleModel?: string;
  vehicleYear?: string;
  vehicleTrim?: string;
  vehicleColor?: string;
  vehiclePlate?: string;
  guestName?: string;
  guestEmail?: string;
  guestPhone?: string;
  guestContactConsent?: boolean;
  bookingMode?: BookingMode;
  paymentMethod?: 'online' | 'shop';
  scheduledDate?: string;
  scheduledTime?: string;
  mobileAddress?: string;
  notes?: string;
  photos?: string[];
}

export interface BookingRecord {
  id: string;
  bookingOrigin?: BookingOrigin;
  publicReference?: string;
  clientId?: string;
  clientName?: string;
  guestEmail?: string;
  guestPhone?: string;
  vendorId: string;
  vendorName?: string;
  vehicleId?: string;
  vehicleLabel?: string;
  vehicleMake?: string;
  vehicleModel?: string;
  vehicleYear?: string;
  vehicleTrim?: string;
  vehicleColor?: string;
  vehiclePlate?: string;
  serviceIds: string[];
  services: BookingServiceSnapshot[];
  bookingMode: BookingMode;
  mobileAddress?: string;
  scheduledAt: string;
  appointmentDate?: string;
  appointmentTime?: string;
  status: BookingStatus;
  notes?: string;
  photos?: string[];
  subtotal: number;
  serviceFee: number;
  total: number;
  totalPrice: number;
  stripePaymentIntentId?: string;
  paymentStatus?: PaymentStatus;
  applicationFeeAmount?: number;
  createdAt: string;
  updatedAt?: string;
}

export interface DiscoveryFilters {
  query: string;
  mobileOnly: boolean;
  /** Only vendors that currently take Shop Visits at a physical location. */
  shopOnly: boolean;
  minimumRating: number;
  category: 'all' | ServiceCategory;
}
