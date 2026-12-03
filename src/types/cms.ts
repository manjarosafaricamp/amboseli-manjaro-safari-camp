export type SiteContentSectionKey =
  | 'hero'
  | 'welcome'
  | 'whoWeAre'
  | 'whyStay'
  | 'about'
  | 'dining'
  | 'ourCamp'
  | 'location'
  | 'contact'
  | 'navigation'
  | 'footer'
  | 'pageCopy'
  | 'seo';

export interface HeroContent {
  eyebrowLabel?: string;
  headline: string;
  subheadline: string;
  tagline: string;
  videoUrl: string;
  fallbackImageUrl: string;
  secondaryImageUrl: string;
  imageUrls?: string[];
  heroPhotoAltText?: string;
  heroPhotoCaption?: string;
  desktopFocalX?: number;
  desktopFocalY?: number;
  mobileFocalX?: number;
  mobileFocalY?: number;
  heroPhotoLabel?: string;
  primaryCtaLabel: string;
  secondaryCtaLabel: string;
  tertiaryCtaLabel: string;
}

export interface WelcomeContent {
  kicker: string;
  title: string;
  body: string;
  highlightQuote: string;
  ctaLabel?: string;
  imageUrl: string;
  imageAltText?: string;
  imageCaption?: string;
  imageUrls?: string[];
}

export interface WhoWeAreContent {
  kicker: string;
  heading: string;
  body: string;
  supportingLine: string;
  imageUrl?: string;
  imageAltText?: string;
  imageCaption?: string;
  ctaLabel?: string;
  ctaTo?: string;
}

export interface WhyStayAttraction {
  id: string;
  title: string;
  description: string;
  imageUrl?: string;
  imageAltText?: string;
  imageCaption?: string;
}

export interface WhyStayContent {
  kicker: string;
  heading: string;
  intro?: string;
  attractions: WhyStayAttraction[];
  wildlifeKicker: string;
  wildlifeHeading: string;
  wildlifeIntro: string;
  wildlifeCtaLabel?: string;
}

export interface WildlifeItem {
  id: string;
  name: string;
  description: string;
  imageUrl?: string;
  altText?: string;
  caption?: string;
  published: boolean;
  sortOrder: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AboutContent {
  eyebrowLabel?: string;
  storyTitle: string;
  storyBody: string;
  storyConfigured: boolean;
  pillarOneLabel?: string;
  philosophyTitle: string;
  philosophyBody: string;
  pillarTwoLabel?: string;
  wildlifeSectionTitle: string;
  wildlifeSectionBody: string;
  pillarThreeLabel?: string;
  regionTitle: string;
  regionBody: string;
  whyVisitEyebrow?: string;
  whyVisitTitle: string;
  whyVisitPoints: string[];
  heroImageUrl: string;
  heroImageAltText?: string;
  editorialImageUrl: string;
  editorialImageAltText?: string;
  imageUrls?: string[];
}

export interface DiningContent {
  eyebrowLabel?: string;
  headline: string;
  intro: string;
  environmentLabel?: string;
  environmentTitle: string;
  environmentDescription: string;
  mealInformationLabel?: string;
  mealInformationTitle: string;
  mealInformation: string;
  arrangementsLabel?: string;
  arrangementsTitle: string;
  arrangementsNote: string;
  heroImageUrl: string;
  heroImageAltText?: string;
  secondaryImageUrl: string;
  secondaryImageAltText?: string;
  imageUrls?: string[];
}

export interface CampFacilityHighlight {
  id: string;
  iconKey?: 'eye' | 'mountain' | 'mapPin' | 'compass';
  title: string;
  description: string;
}

export interface OurCampContent {
  eyebrowLabel: string;
  headline: string;
  intro: string;
  highlightsEyebrow: string;
  highlightsHeadline: string;
  facilities: CampFacilityHighlight[];
  wildlifeEyebrow: string;
  wildlifeHeadline: string;
  wildlifeIntro: string;
}

export interface LocationContent {
  eyebrowLabel?: string;
  regionName: string;
  regionDescription: string;
  verifiedAddress: string;
  latitude: number | null;
  longitude: number | null;
  coordinatesVerified: boolean;
  mapsUrl?: string;
  directionsText: string;
  nearbyAttractions: string[];
  travelInfo: string;
  homeImageUrl?: string;
  homeImageAltText?: string;
  homeImageCaption?: string;
  conservancyImageUrls?: string[];
  viewpointsImageUrls?: string[];
  facilitiesImageUrls?: string[];
}

export interface ContactContent {
  eyebrowLabel?: string;
  pageHeadline?: string;
  formTitle?: string;
  formSubtitle?: string;
  officialPhone: string;
  whatsappNumber: string;
  officialEmail: string;
  reservationHours: string;
  responseNote: string;
}

export interface NavLinkItem {
  label: string;
  to: string;
}

export interface NavigationContent {
  brandWordmark: string;
  links: NavLinkItem[];
  ctaLabel: string;
  ctaTo: string;
}

export interface FooterContent {
  brandTitle: string;
  brandSubtitle: string;
  secondaryBrand: string;
  exploreHeading: string;
  enquiriesHeading: string;
  exploreLinks: NavLinkItem[];
  bottomLinks: NavLinkItem[];
  copyrightNotice: string;
}

export interface PageCopyContent {
  homeAccommodationEyebrow: string;
  homeAccommodationHeading: string;
  homeAccommodationEmptyTitle: string;
  homeAccommodationEmptyBody: string;
  homeGalleryEyebrow: string;
  homeGalleryHeading: string;
  homeLocationEyebrow: string;
  homeLocationHeading: string;
  homeCtaEyebrow: string;
  homeCtaHeading: string;
  homeCtaBody: string;
  homeCtaButtonLabel: string;
  accommodationEyebrow: string;
  accommodationHeadline: string;
  accommodationIntro: string;
  accommodationEmptyTitle: string;
  accommodationEmptyBody: string;
  galleryEyebrow: string;
  galleryHeadline: string;
  galleryIntro: string;
}

export interface RouteSeoEntry {
  title: string;
  description: string;
}

export interface SeoContent {
  siteTitle: string;
  metaDescription: string;
  ogTitle: string;
  ogDescription: string;
  keywords: string;
  canonicalUrl: string;
  sitePublished: boolean;
  maintenanceMessage: string;
  pageSeo?: Record<string, RouteSeoEntry>;
}

export interface SiteContentDoc<T = Record<string, unknown>> {
  id: SiteContentSectionKey;
  sectionKey: SiteContentSectionKey;
  published: boolean;
  data: T;
  updatedBy?: string;
  updatedAt?: unknown;
}

export interface SiteDraftDoc<T = Record<string, unknown>> {
  id: SiteContentSectionKey;
  sectionKey: SiteContentSectionKey;
  data: T;
  updatedBy?: string;
  updatedAt?: unknown;
}

export type ChargeCalculationType =
  | 'per_stay'
  | 'per_night'
  | 'per_guest'
  | 'per_guest_per_night';

export interface AdditionalChargeConfig {
  id: string;
  label: string;
  amount: number;
  chargeType: ChargeCalculationType;
}

export interface AccommodationItem {
  id: string;
  name: string;
  subtitle?: string;
  description: string;
  capacityAdults: number;
  capacityChildren: number;
  priceDisplay?: string;
  nightlyRate?: number | null;
  currency?: string;
  unitCount?: number;
  additionalCharges?: AdditionalChargeConfig[];
  facilities: string[];
  amenities: string[];
  imageUrls: string[];
  featured: boolean;
  published: boolean;
  sortOrder: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ExperienceItem {
  id: string;
  title: string;
  category: string;
  summary?: string;
  description: string;
  duration?: string;
  bestTime?: string;
  imageUrl?: string;
  verifiedByManagement: boolean;
  published: boolean;
  sortOrder: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export const GALLERY_CATEGORIES = [
  'Wildlife',
  'Accommodation',
  'Camp Environment',
  'Safari Experiences',
  'Dining',
  'Landscapes',
  'General Gallery',
] as const;

export type GalleryCategory = (typeof GALLERY_CATEGORIES)[number];

export type CampMediaFolder =
  | 'hero'
  | 'gallery'
  | 'accommodation'
  | 'experiences'
  | 'dining'
  | 'about'
  | 'content';

export type MediaTargetSection =
  | 'gallery'
  | 'hero-primary'
  | 'hero-secondary'
  | 'hero-video'
  | 'welcome'
  | 'accommodation'
  | 'experiences'
  | 'dining-hero'
  | 'dining-secondary'
  | 'about-hero'
  | 'about-editorial'
  | 'content';

export interface UploadedMediaMetadata {
  url: string;
  mediaType: 'image' | 'video';
  storagePath?: string;
  fileName?: string;
  mimeType?: string;
  fileSize?: number;
}

export interface GalleryItem {
  id: string;
  title: string;
  caption?: string;
  altText?: string;
  targetSection?: MediaTargetSection;
  category: GalleryCategory;
  mediaType: 'image' | 'video';
  url: string;
  storagePath?: string;
  fileName?: string;
  mimeType?: string;
  fileSize?: number;
  aspectRatio: 'landscape' | 'portrait' | 'square';
  floatingFeatured: boolean;
  published: boolean;
  sortOrder: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type EnquiryStatus = 'new' | 'reviewing' | 'responded' | 'archived';

export interface BookingEnquiry {
  id: string;
  guestName: string;
  email: string;
  telephone: string;
  arrivalDate: string;
  departureDate: string;
  adults: number;
  children: number;
  accommodationPreference?: string;
  specialRequests?: string;
  status: EnquiryStatus;
  internalNotes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type StaffRole =
  | 'OWNER'
  | 'WEBSITE_ADMIN'
  | 'BOOKING_MANAGER'
  | 'GALLERY_MANAGER';

export interface StaffPermissions {
  canEditContent: boolean;
  canManageMedia: boolean;
  canManageBookings: boolean;
  canManageSeo: boolean;
  canManageStaff: boolean;
}

export type StaffInviteStatus = 'active' | 'claimed' | 'suspended' | 'revoked';

export interface StaffInvite {
  id: string;
  email: string;
  displayName?: string;
  role: StaffRole;
  permissions: StaffPermissions;
  status: StaffInviteStatus;
  invitedBy?: string;
  claimedByUid?: string;
  claimedAt?: unknown;
  revokedAt?: unknown;
  expiresAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StaffAccount {
  id: string;
  uid: string;
  email: string;
  displayName?: string;
  role: StaffRole;
  permissions: StaffPermissions;
  status: 'active' | 'suspended';
  inviteId?: string;
  authVersion?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StaffClaimsStatus {
  campStatus: 'active' | 'suspended' | 'revoked' | 'unverified';
  campRole: StaffRole | null;
  canEditContent: boolean;
  canManageMedia: boolean;
  canManageBookings: boolean;
  authVersion: number;
  verified: boolean;
  iamBlockedReason: string | null;
  lastSyncedAt: number | null;
}

export const PRIMARY_OWNER_EMAIL = 'manjarowildlife@gmail.com';

export const DEFAULT_PERMISSIONS_BY_ROLE: Record<StaffRole, StaffPermissions> = {
  OWNER: {
    canEditContent: true,
    canManageMedia: true,
    canManageBookings: true,
    canManageSeo: true,
    canManageStaff: true,
  },
  WEBSITE_ADMIN: {
    canEditContent: true,
    canManageMedia: true,
    canManageBookings: false,
    canManageSeo: true,
    canManageStaff: false,
  },
  BOOKING_MANAGER: {
    canEditContent: false,
    canManageMedia: false,
    canManageBookings: true,
    canManageSeo: false,
    canManageStaff: false,
  },
  GALLERY_MANAGER: {
    canEditContent: false,
    canManageMedia: true,
    canManageBookings: false,
    canManageSeo: false,
    canManageStaff: false,
  },
};

export const VALIDATION_LIMITS = {
  NAME_MAX: 120,
  TITLE_MAX: 140,
  EMAIL_MAX: 160,
  PHONE_MAX: 40,
  SUMMARY_MAX: 400,
  DESCRIPTION_MAX: 4000,
  NOTES_MAX: 2000,
  URL_MAX: 2048,
  EMAIL_REGEX: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
  DATE_REGEX: /^\d{4}-\d{2}-\d{2}$/,
} as const;

export const REVIEW_SOURCE_PLATFORMS = [
  'MANJARO_WEBSITE',
  'PREVIOUS_WEBSITE',
  'GOOGLE_BUSINESS_PROFILE',
  'FACEBOOK',
  'TRIPADVISOR',
  'OTHER',
] as const;

export type ReviewSourcePlatform = (typeof REVIEW_SOURCE_PLATFORMS)[number];

export const REVIEW_SOURCE_LABELS: Record<ReviewSourcePlatform, string> = {
  MANJARO_WEBSITE: 'Manjaro Website',
  PREVIOUS_WEBSITE: 'Previous Website',
  GOOGLE_BUSINESS_PROFILE: 'Google Reviews',
  FACEBOOK: 'Facebook',
  TRIPADVISOR: 'TripAdvisor',
  OTHER: 'Other verified source',
};

export type ReviewStatus =
  | 'pending'
  | 'imported'
  | 'published'
  | 'hidden'
  | 'rejected'
  | 'archived';

export interface GuestReview {
  id: string;
  sourcePlatform: ReviewSourcePlatform;
  sourcePlatformLabel: string;
  externalReviewId: string;
  dedupeKey: string;
  reviewerName: string;
  reviewerPhotoUrl?: string;
  rating: number;
  originalReviewText: string;
  reviewText: string;
  visitDate: string;
  originalDate: string;
  originalUrl: string;
  replyText: string;
  replyDate: string;
  status: ReviewStatus;
  moderationNote: string;
  submittedAt?: unknown;
  importedAt?: unknown;
  publishedAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ReviewSyncLog {
  id: string;
  sourcePlatform: ReviewSourcePlatform;
  action: 'csv_import' | 'json_import' | 'manual_import' | 'gbp_sync' | 'moderation';
  summary: string;
  importedCount: number;
  skippedDuplicatesCount: number;
  failedCount: number;
  locationName?: string;
  googleAverageRating?: number | null;
  googleTotalReviewCount?: number | null;
  performedBy: string;
  createdAt?: unknown;
}

export type CommunityPostStatus = 'draft' | 'published' | 'hidden' | 'archived';

export interface CommunityPost {
  id: string;
  title: string;
  description: string;
  imageUrl?: string;
  imageAltText?: string;
  caption?: string;
  publishedDate: string;
  externalLinkUrl?: string;
  externalLinkLabel?: string;
  status: CommunityPostStatus;
  published: boolean;
  sortOrder: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type VacancyStatus = 'draft' | 'open' | 'closed' | 'archived';

export interface JobVacancy {
  id: string;
  title: string;
  department: string;
  location: string;
  employmentType: string;
  shortIntro: string;
  description: string;
  responsibilities: string[];
  requirements: string[];
  applicationDeadline: string;
  privateCvInstructions?: string;
  status: VacancyStatus;
  published: boolean;
  sortOrder: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type ApplicationStatus =
  | 'received'
  | 'under_review'
  | 'shortlisted'
  | 'unsuccessful';

export interface JobApplication {
  id: string;
  vacancyId: string;
  positionTitle: string;
  fullName: string;
  email: string;
  telephone: string;
  coverMessage: string;
  resumeUrl: string;
  status: ApplicationStatus;
  adminNotes: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface GoogleBusinessConnectionStatus {
  configured: boolean;
  connected: boolean;
  connectedEmail: string | null;
  connectedAt: string | null;
  selectedLocationName: string | null;
  selectedLocationTitle: string | null;
  callbackUrl: string;
}

export type PaymentMethodType = 'mpesa' | 'bank_transfer' | 'card' | 'other';

export interface PaymentMethodConfig {
  id: string;
  type: PaymentMethodType;
  label: string;
  enabled: boolean;
  paybillOrTillNumber?: string;
  instructions: string;
  accountDetails: string;
  referenceRules: string;
  requireTransactionRef: boolean;
  gatewayConfigured?: boolean;
}

export interface BookingPdfContactConfig {
  businessName: string;
  secondaryBrand: string;
  email: string;
  phone: string;
  whatsapp: string;
  website: string;
  locationLine: string;
}

export interface ReservationIntegrationStatus {
  email: {
    configured: boolean;
    provider: 'Resend API' | 'SMTP Server' | 'Not Configured';
    missingEnvVars: string[];
  };
  sms: {
    configured: boolean;
    provider: 'Twilio SMS' | 'HTTPS SMS Webhook' | 'Not Configured';
    missingEnvVars: string[];
  };
  otpVerification: {
    configured: boolean;
    note: string;
  };
  pmsWebhook: {
    configured: boolean;
  };
  externalPmsKey: {
    configured: boolean;
  };
}

export interface PaymentSettingsConfig {
  defaultCurrency: string;
  supportedCurrencies: string[];
  paymentHoldMinutes: number;
  verificationDeadlineHours: number;
  globalCharges: AdditionalChargeConfig[];
  methods: PaymentMethodConfig[];
  fullPaymentRequired?: boolean;
  fullPaymentPolicyText?: string;
  checkInTime?: string;
  checkOutTime?: string;
  cancellationInstructions?: string;
  guestConfirmationMessage?: string;
  arrivalInstructions?: string;
  autoSendEmailOnConfirm?: boolean;
  autoSendSmsOnConfirm?: boolean;
  pdfContact?: BookingPdfContactConfig;
  updatedBy?: string;
  updatedAt?: string;
}

export type PaymentStatus =
  | 'Awaiting Payment'
  | 'Payment Submitted'
  | 'Under Verification'
  | 'Payment Verified'
  | 'Payment Rejected';

export type ReservationStatus =
  | 'Awaiting Payment'
  | 'Under Verification'
  | 'Confirmed'
  | 'Booking Expired'
  | 'Cancelled'
  | 'Checked In'
  | 'Checked Out';

export interface QuoteChargeLine {
  id: string;
  label: string;
  chargeType: ChargeCalculationType;
  unitAmount: number;
  computedAmount: number;
}

export interface ReservationQuote {
  accommodationId: string;
  accommodationName: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  adults: number;
  children: number;
  nightlyRate: number;
  currency: string;
  accommodationSubtotal: number;
  additionalCharges: QuoteChargeLine[];
  additionalChargesTotal: number;
  totalAmount: number;
  totalUnits: number;
  occupiedUnits: number;
  availableUnits: number;
  available: boolean;
}

export interface PaymentEvidenceMetadata {
  evidenceId: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  uploadedAt: string;
}

export interface PaymentSubmissionRecord {
  id: string;
  reservationId: string;
  reservationReference: string;
  guestName: string;
  paymentMethodId: string;
  paymentMethodLabel: string;
  amountPaid: number;
  currency: string;
  transactionReference: string;
  confirmationMessage: string;
  evidence?: PaymentEvidenceMetadata | null;
  status: 'submitted' | 'under_verification' | 'verified' | 'rejected';
  rejectionReason?: string;
  submittedAt: string;
}

export type DeliveryChannelStatus = 'not_sent' | 'sent' | 'failed' | 'unconfigured';

export type TrackingDisplayStatus =
  | 'Awaiting Payment'
  | 'Payment Submitted'
  | 'Under Verification'
  | 'Confirmed — Valid Reservation'
  | 'Payment Rejected'
  | 'Booking Expired'
  | 'Cancelled'
  | 'Checked In'
  | 'Checked Out';

export interface PublicTrackedReservation {
  reservationReference: string;
  confirmationReference: string | null;
  maskedGuestName: string;
  accommodationName: string;
  assignedUnitLabel: string | null;
  checkIn: string;
  checkOut: string;
  checkInTime?: string;
  checkOutTime?: string;
  nights: number;
  adults: number;
  children: number;
  currency: string;
  totalAmount: number;
  reportedAmountPaid: number | null;
  paymentStatus: PaymentStatus;
  reservationStatus: ReservationStatus;
  displayStatus: TrackingDisplayStatus;
  isValidForArrival: boolean;
  invalidReason: string | null;
  verifiedAt: string | null;
  confirmationDocumentAvailable: boolean;
  receiptDocumentAvailable: boolean;
  fullPaymentPolicyHeading: string;
  fullPaymentPolicyText: string;
  arrivalInstructions?: string;
  cancellationInstructions?: string;
}

export interface ReservationRecord {
  id: string;
  reservationReference: string;
  confirmationReference: string | null;
  confirmationDocumentNumber: string | null;
  receiptNumber: string | null;
  documentsGeneratedAt: string | null;
  accommodationId: string;
  accommodationName: string;
  assignedUnitLabel: string | null;
  checkIn: string;
  checkOut: string;
  nights: number;
  adults: number;
  children: number;
  nightlyRate: number;
  currency: string;
  accommodationSubtotal: number;
  additionalCharges: QuoteChargeLine[];
  additionalChargesTotal: number;
  totalAmount: number;
  guestName: string;
  guestEmail: string;
  guestTelephone: string;
  specialRequests: string;
  paymentStatus: PaymentStatus;
  reservationStatus: ReservationStatus;
  holdExpiresAt: string;
  verificationDeadlineAt: string;
  paymentMethodId: string | null;
  paymentMethodLabel: string | null;
  reportedAmountPaid: number | null;
  transactionReference: string | null;
  paymentConfirmationMessage: string | null;
  paymentSubmittedAt: string | null;
  evidence: PaymentEvidenceMetadata | null;
  verifiedByUid: string | null;
  verifiedByEmail: string | null;
  verifiedAt: string | null;
  verificationNotes: string;
  rejectionReason: string;
  checkedInAt: string | null;
  checkedOutAt: string | null;
  notificationStatus: string;
  notificationDetail: string;
  emailDeliveryStatus: DeliveryChannelStatus;
  emailDeliveryDetail: string;
  emailDeliveredAt: string | null;
  smsDeliveryStatus: DeliveryChannelStatus;
  smsDeliveryDetail: string;
  smsDeliveredAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ReservationAuditEntry {
  id: string;
  reservationId: string | null;
  reservationReference: string | null;
  action: string;
  actorType: 'guest' | 'staff' | 'system' | 'integration';
  actorIdentifier: string;
  summary: string;
  details: Record<string, unknown>;
  createdAt: string;
}

export interface CampingRateItem {
  id: string;
  name: string;
  included: string;
  rateDisplay?: string;
  nightlyRate?: number | null;
  currency?: string;
  notes?: string;
  published: boolean;
  sortOrder: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SafariPackageItem {
  id: string;
  name: string;
  duration: string;
  inclusions: string;
  rateDisplay?: string;
  packageRate?: number | null;
  currency?: string;
  notes?: string;
  published: boolean;
  sortOrder: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TravelPartnerItem {
  id: string;
  companyName: string;
  websiteUrl: string;
  logoUrl?: string;
  previewImageUrl?: string;
  fetchStatus?: 'fetched' | 'fallback' | 'manual';
  published: boolean;
  sortOrder: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}
