export type SiteContentSectionKey =
  | 'hero'
  | 'welcome'
  | 'about'
  | 'dining'
  | 'location'
  | 'contact'
  | 'seo';

export interface HeroContent {
  headline: string;
  subheadline: string;
  tagline: string;
  videoUrl: string;
  fallbackImageUrl: string;
  secondaryImageUrl: string;
  imageUrls?: string[];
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
  imageUrl: string;
  imageUrls?: string[];
}

export interface AboutContent {
  storyTitle: string;
  storyBody: string;
  storyConfigured: boolean;
  philosophyTitle: string;
  philosophyBody: string;
  wildlifeSectionTitle: string;
  wildlifeSectionBody: string;
  regionTitle: string;
  regionBody: string;
  whyVisitTitle: string;
  whyVisitPoints: string[];
  heroImageUrl: string;
  editorialImageUrl: string;
  imageUrls?: string[];
}

export interface DiningContent {
  headline: string;
  intro: string;
  environmentTitle: string;
  environmentDescription: string;
  mealInformationTitle: string;
  mealInformation: string;
  arrangementsTitle: string;
  arrangementsNote: string;
  heroImageUrl: string;
  secondaryImageUrl: string;
  imageUrls?: string[];
}

export interface LocationContent {
  regionName: string;
  regionDescription: string;
  verifiedAddress: string;
  latitude: number | null;
  longitude: number | null;
  coordinatesVerified: boolean;
  directionsText: string;
  nearbyAttractions: string[];
  travelInfo: string;
  conservancyImageUrls?: string[];
  viewpointsImageUrls?: string[];
  facilitiesImageUrls?: string[];
}

export interface ContactContent {
  officialPhone: string;
  whatsappNumber: string;
  officialEmail: string;
  reservationHours: string;
  responseNote: string;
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
}

export interface SiteContentDoc<T = Record<string, unknown>> {
  id: SiteContentSectionKey;
  sectionKey: SiteContentSectionKey;
  published: boolean;
  data: T;
  updatedBy?: string;
  updatedAt?: unknown;
}

export interface AccommodationItem {
  id: string;
  name: string;
  subtitle?: string;
  description: string;
  capacityAdults: number;
  capacityChildren: number;
  priceDisplay?: string;
  currency?: string;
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
