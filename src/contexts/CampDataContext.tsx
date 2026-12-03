import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  OperationType,
  auth,
  db,
  generateSafeDocId,
  googleProvider,
  handleFirestoreError,
  testFirestoreConnection,
} from '../lib/firebase';
import {
  validateMediaUrl,
  validateOptionalMediaUrl,
} from '../lib/mediaUrls';
import {
  DEFAULT_GALLERY_ITEMS,
  DEFAULT_SPECIAL_WILDLIFE,
} from '../lib/defaults';
import {
  ALL_SITE_SECTION_KEYS,
  SiteContentStateMap,
  createDefaultPublishedMap,
  createDefaultSiteStateMap,
  normalizeSectionData,
  sanitizeSectionPayloadForWrite,
} from '../lib/cmsNormalization';
import {
  computeReviewDedupeKey,
  type ReviewImportCandidate,
  sanitizeHttpsLink,
  validateResumeHttpsUrl,
} from '../lib/reviewsImport';
import {
  removeAccommodationTariffFromServer,
  syncAccommodationTariffsToServer,
} from '../lib/reservationClient';
import {
  AboutContent,
  AccommodationItem,
  AdditionalChargeConfig,
  ApplicationStatus,
  BookingEnquiry,
  CampingRateItem,
  ChargeCalculationType,
  CommunityPost,
  ContactContent,
  DEFAULT_PERMISSIONS_BY_ROLE,
  DiningContent,
  EnquiryStatus,
  ExperienceItem,
  FooterContent,
  GalleryItem,
  GuestReview,
  HeroContent,
  JobApplication,
  JobVacancy,
  LocationContent,
  NavigationContent,
  OurCampContent,
  PRIMARY_OWNER_EMAIL,
  PageCopyContent,
  REVIEW_SOURCE_LABELS,
  ReviewSourcePlatform,
  ReviewStatus,
  ReviewSyncLog,
  SafariPackageItem,
  SeoContent,
  SiteContentSectionKey,
  StaffAccount,
  StaffClaimsStatus,
  StaffInvite,
  StaffInviteStatus,
  StaffPermissions,
  StaffRole,
  TravelPartnerItem,
  VALIDATION_LIMITS,
  WelcomeContent,
  WhoWeAreContent,
  WhyStayContent,
  WildlifeItem,
} from '../types/cms';

const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function normalizeClientPermissions(
  role: StaffRole,
  permissions?: Partial<StaffPermissions>
): StaffPermissions {
  const fallback = DEFAULT_PERMISSIONS_BY_ROLE[role];
  if (role === 'OWNER') {
    return {
      canEditContent: true,
      canManageMedia: true,
      canManageBookings: true,
      canManageSeo: true,
      canManageStaff: true,
    };
  }
  if (role === 'GALLERY_MANAGER') {
    return {
      canEditContent: false,
      canManageMedia: permissions?.canManageMedia ?? fallback.canManageMedia,
      canManageBookings: false,
      canManageSeo: false,
      canManageStaff: false,
    };
  }
  return {
    canEditContent: permissions?.canEditContent ?? fallback.canEditContent,
    canManageMedia: permissions?.canManageMedia ?? fallback.canManageMedia,
    canManageBookings: permissions?.canManageBookings ?? fallback.canManageBookings,
    canManageSeo: permissions?.canManageSeo ?? fallback.canManageSeo,
    canManageStaff: false,
  };
}

function getInviteExpiresAtMs(expiresAt: unknown): number | null {
  if (!expiresAt) return null;
  if (typeof (expiresAt as { toMillis?: () => number }).toMillis === 'function') {
    const ms = (expiresAt as { toMillis: () => number }).toMillis();
    return Number.isFinite(ms) ? ms : null;
  }
  if (expiresAt instanceof Date) {
    const ms = expiresAt.getTime();
    return Number.isFinite(ms) ? ms : null;
  }
  return null;
}

const DEFAULT_CLAIMS_STATUS: StaffClaimsStatus = {
  campStatus: 'unverified',
  campRole: null,
  canEditContent: false,
  canManageMedia: false,
  canManageBookings: false,
  authVersion: 0,
  verified: false,
  iamBlockedReason: null,
  lastSyncedAt: null,
};

export class StaffApiError extends Error {
  status: number;
  code: string;
  payload?: Record<string, unknown>;

  constructor(status: number, code: string, message: string, payload?: Record<string, unknown>) {
    super(message);
    this.name = 'StaffApiError';
    this.status = status;
    this.code = code;
    this.payload = payload;
  }
}

function extractClaimsStatus(
  tokenClaims: Record<string, unknown> | undefined,
  iamBlockedReason: string | null = null
): StaffClaimsStatus {
  const rawStatus = tokenClaims?.campStatus;
  const campStatus: StaffClaimsStatus['campStatus'] =
    rawStatus === 'active' || rawStatus === 'suspended' || rawStatus === 'revoked'
      ? rawStatus
      : 'unverified';
  const rawRole = tokenClaims?.campRole;
  const campRole: StaffRole | null =
    rawRole === 'OWNER' ||
    rawRole === 'WEBSITE_ADMIN' ||
    rawRole === 'BOOKING_MANAGER' ||
    rawRole === 'GALLERY_MANAGER'
      ? rawRole
      : null;
  const authVersion =
    typeof tokenClaims?.authVersion === 'number' && Number.isInteger(tokenClaims.authVersion)
      ? tokenClaims.authVersion
      : 0;
  const verified = campStatus === 'active' && campRole !== null && authVersion >= 1;

  return {
    campStatus,
    campRole,
    canEditContent: Boolean(tokenClaims?.canEditContent),
    canManageMedia: Boolean(tokenClaims?.canManageMedia),
    canManageBookings: Boolean(tokenClaims?.canManageBookings),
    authVersion,
    verified,
    iamBlockedReason,
    lastSyncedAt: Date.now(),
  };
}

interface CampDataContextValue {
  // Auth & Role State
  user: User | null;
  authReady: boolean;
  authLoading: boolean;
  authError: string | null;
  staffAccount: StaffAccount | null;
  claimsStatus: StaffClaimsStatus;
  isPrimaryOwner: boolean;
  isOwner: boolean;
  isActiveStaff: boolean;
  canManageContent: boolean;
  canManageMedia: boolean;
  canManageBookings: boolean;
  canManageSeo: boolean;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  refreshSessionClaims: () => Promise<StaffClaimsStatus>;

  // Effective Public & Preview CMS Content
  hero: HeroContent;
  welcome: WelcomeContent;
  whoWeAre: WhoWeAreContent;
  whyStay: WhyStayContent;
  about: AboutContent;
  dining: DiningContent;
  ourCamp: OurCampContent;
  location: LocationContent;
  contact: ContactContent;
  navigation: NavigationContent;
  footer: FooterContent;
  pageCopy: PageCopyContent;
  seo: SeoContent;
  liveSections: SiteContentStateMap;
  draftSections: Partial<SiteContentStateMap>;
  draftSectionKeys: SiteContentSectionKey[];
  previewMode: boolean;
  setPreviewMode: (enabled: boolean) => void;
  siteSectionsPublished: Record<SiteContentSectionKey, boolean>;
  wildlife: WildlifeItem[];
  hasDbWildlife: boolean;
  accommodations: AccommodationItem[];
  campingRates: CampingRateItem[];
  safariPackages: SafariPackageItem[];
  travelPartners: TravelPartnerItem[];
  experiences: ExperienceItem[];
  gallery: GalleryItem[];
  enquiries: BookingEnquiry[];
  reviews: GuestReview[];
  reviewSyncLogs: ReviewSyncLog[];
  communityPosts: CommunityPost[];
  communityPostsLoaded: boolean;
  communityPostsError: string | null;
  jobVacancies: JobVacancy[];
  jobVacanciesLoaded: boolean;
  jobVacanciesError: string | null;
  retryJobVacancies: () => void;
  jobApplications: JobApplication[];
  staffInvites: StaffInvite[];
  staffAccounts: StaffAccount[];
  dataLoaded: boolean;

  // Mutations
  saveSiteSection: <T extends Record<string, unknown>>(
    sectionKey: SiteContentSectionKey,
    data: T,
    published?: boolean
  ) => Promise<void>;
  saveSiteDraft: <T extends Record<string, unknown>>(
    sectionKey: SiteContentSectionKey,
    data: T
  ) => Promise<void>;
  discardSiteDraft: (sectionKey: SiteContentSectionKey) => Promise<void>;
  publishSiteDraft: <T extends Record<string, unknown>>(
    sectionKey: SiteContentSectionKey,
    data?: T
  ) => Promise<void>;
  publishAllDrafts: () => Promise<number>;
  saveWildlifeItem: (
    item: Omit<WildlifeItem, 'id' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => Promise<string>;
  deleteWildlifeItem: (id: string) => Promise<void>;
  saveAccommodation: (
    item: Omit<AccommodationItem, 'id' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => Promise<string>;
  deleteAccommodation: (id: string) => Promise<void>;
  saveCampingRate: (
    item: Omit<CampingRateItem, 'id' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => Promise<string>;
  deleteCampingRate: (id: string) => Promise<void>;
  saveSafariPackage: (
    item: Omit<SafariPackageItem, 'id' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => Promise<string>;
  deleteSafariPackage: (id: string) => Promise<void>;
  fetchPartnerWebsiteMetadata: (websiteUrl: string) => Promise<{
    websiteUrl: string;
    companyName: string;
    logoUrl: string;
    previewImageUrl: string;
    fetchStatus: 'fetched' | 'fallback';
    warning?: string;
  }>;
  saveTravelPartner: (
    item: Omit<TravelPartnerItem, 'id' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => Promise<string>;
  deleteTravelPartner: (id: string) => Promise<void>;
  saveExperience: (
    item: Omit<ExperienceItem, 'id' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => Promise<string>;
  deleteExperience: (id: string) => Promise<void>;
  saveGalleryItem: (
    item: Omit<GalleryItem, 'id' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => Promise<string>;
  deleteGalleryItem: (id: string) => Promise<void>;
  isMediaUrlReferenced: (url: string, excludeGalleryId?: string) => boolean;
  submitEnquiry: (
    payload: Omit<BookingEnquiry, 'id' | 'status' | 'internalNotes' | 'createdAt' | 'updatedAt'>
  ) => Promise<string>;
  updateEnquiry: (id: string, status: EnquiryStatus, internalNotes: string) => Promise<void>;
  deleteEnquiry: (id: string) => Promise<void>;
  submitGuestReview: (payload: {
    reviewerName: string;
    rating: number;
    reviewText: string;
    visitDate?: string;
  }) => Promise<string>;
  importReviewsBatch: (payload: {
    candidates: ReviewImportCandidate[];
    sourcePlatform: ReviewSourcePlatform;
    action: ReviewSyncLog['action'];
    summary?: string;
    locationName?: string;
    googleAverageRating?: number | null;
    googleTotalReviewCount?: number | null;
  }) => Promise<{
    importedCount: number;
    skippedDuplicatesCount: number;
    failedCount: number;
  }>;
  moderateReview: (
    id: string,
    updates: {
      status: ReviewStatus;
      reviewText?: string;
      moderationNote?: string;
      replyText?: string;
      replyDate?: string;
      originalUrl?: string;
      sourcePlatformLabel?: string;
    }
  ) => Promise<void>;
  deleteReview: (id: string) => Promise<void>;
  saveCommunityPost: (
    post: Omit<CommunityPost, 'id' | 'published' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => Promise<string>;
  deleteCommunityPost: (id: string) => Promise<void>;
  saveJobVacancy: (
    vacancy: Omit<JobVacancy, 'id' | 'published' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => Promise<string>;
  deleteJobVacancy: (id: string) => Promise<void>;
  submitJobApplication: (payload: {
    vacancyId: string;
    fullName: string;
    email: string;
    telephone: string;
    coverMessage: string;
    resumeUrl: string;
  }) => Promise<string>;
  updateJobApplicationStatus: (
    id: string,
    status: ApplicationStatus,
    adminNotes: string
  ) => Promise<void>;
  deleteJobApplication: (id: string) => Promise<void>;
  inviteStaffMember: (payload: {
    email: string;
    displayName: string;
    role: StaffRole;
    permissions: StaffPermissions;
  }) => Promise<void>;
  updateStaffInvite: (
    inviteId: string,
    updates: {
      displayName: string;
      role: StaffRole;
      permissions: StaffPermissions;
      status: Extract<StaffInviteStatus, 'active' | 'suspended' | 'revoked'>;
    }
  ) => Promise<void>;
  deleteStaffInvite: (inviteId: string) => Promise<void>;
  updateStaffAccount: (
    uid: string,
    updates: {
      displayName: string;
      role: StaffRole;
      permissions: StaffPermissions;
      status: 'active' | 'suspended';
    }
  ) => Promise<void>;
  deleteStaffAccount: (uid: string) => Promise<void>;
  syncStaffClaims: (uid: string) => Promise<void>;
}

const PREVIEW_STORAGE_KEY = 'manjaro_cms_preview_mode';

const CampDataContext = createContext<CampDataContextValue | null>(null);

export const CampDataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [staffAccount, setStaffAccount] = useState<StaffAccount | null>(null);
  const [claimsStatus, setClaimsStatus] = useState<StaffClaimsStatus>(DEFAULT_CLAIMS_STATUS);

  const [liveSections, setLiveSections] = useState<SiteContentStateMap>(
    createDefaultSiteStateMap
  );
  const [draftSections, setDraftSections] = useState<Partial<SiteContentStateMap>>({});
  const [previewModeState, setPreviewModeState] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.sessionStorage.getItem(PREVIEW_STORAGE_KEY) === '1';
  });
  const [siteSectionsPublished, setSiteSectionsPublished] = useState<
    Record<SiteContentSectionKey, boolean>
  >(createDefaultPublishedMap);

  const [wildlifeFromDb, setWildlifeFromDb] = useState<WildlifeItem[]>([]);
  const [hasDbWildlife, setHasDbWildlife] = useState(false);
  const [accommodations, setAccommodations] = useState<AccommodationItem[]>([]);
  const [campingRates, setCampingRates] = useState<CampingRateItem[]>([]);
  const [safariPackages, setSafariPackages] = useState<SafariPackageItem[]>([]);
  const [travelPartners, setTravelPartners] = useState<TravelPartnerItem[]>([]);
  const [experiences, setExperiences] = useState<ExperienceItem[]>([]);
  const [galleryFromDb, setGalleryFromDb] = useState<GalleryItem[]>([]);
  const [hasDbGallery, setHasDbGallery] = useState(false);
  const [enquiries, setEnquiries] = useState<BookingEnquiry[]>([]);
  const [reviews, setReviews] = useState<GuestReview[]>([]);
  const [reviewSyncLogs, setReviewSyncLogs] = useState<ReviewSyncLog[]>([]);
  const [communityPosts, setCommunityPosts] = useState<CommunityPost[]>([]);
  const [communityPostsLoaded, setCommunityPostsLoaded] = useState(false);
  const [communityPostsError, setCommunityPostsError] = useState<string | null>(null);
  const [jobVacancies, setJobVacancies] = useState<JobVacancy[]>([]);
  const [jobVacanciesLoaded, setJobVacanciesLoaded] = useState(false);
  const [jobVacanciesError, setJobVacanciesError] = useState<string | null>(null);
  const [vacancyRetryCounter, setVacancyRetryCounter] = useState(0);
  const [jobApplications, setJobApplications] = useState<JobApplication[]>([]);
  const [staffInvites, setStaffInvites] = useState<StaffInvite[]>([]);
  const [staffAccounts, setStaffAccounts] = useState<StaffAccount[]>([]);
  const [dataLoaded, setDataLoaded] = useState(false);

  const retryJobVacancies = useCallback(() => {
    setVacancyRetryCounter((n) => n + 1);
  }, []);

  const callStaffApi = useCallback(
    async <T = Record<string, unknown>>(
      firebaseUser: User,
      path: string,
      body: Record<string, unknown> = {},
      forceTokenRefresh = false
    ): Promise<T> => {
      const token = await firebaseUser.getIdToken(forceTokenRefresh);
      const res = await fetch(path, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(body),
      });

      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (res.status === 401 && data.code === 'TOKEN_EXPIRED' && !forceTokenRefresh) {
        return callStaffApi<T>(firebaseUser, path, body, true);
      }

      if (!res.ok) {
        throw new StaffApiError(
          res.status,
          typeof data.code === 'string' ? data.code : 'STAFF_API_ERROR',
          typeof data.error === 'string'
            ? data.error
            : `Staff authorization request failed (${res.status}).`,
          data
        );
      }

      return data as T;
    },
    []
  );

  // Initial Firestore connectivity verification
  useEffect(() => {
    void testFirestoreConnection();
  }, []);

  // Auth listener, trusted claim verification & reactive staff profile listener
  useEffect(() => {
    let cancelled = false;
    let unsubStaffDoc: (() => void) | null = null;

    const unsubAuth = onAuthStateChanged(auth, async (firebaseUser) => {
      if (unsubStaffDoc) {
        unsubStaffDoc();
        unsubStaffDoc = null;
      }

      setUser(firebaseUser);
      setAuthError(null);

      if (!firebaseUser) {
        setStaffAccount(null);
        setClaimsStatus(DEFAULT_CLAIMS_STATUS);
        setAuthReady(true);
        return;
      }

      const verifiedEmail = firebaseUser.emailVerified
        ? firebaseUser.email?.toLowerCase() ?? ''
        : '';

      let iamBlockedReason: string | null = null;

      // Verify caller identity and sync authoritative Firestore staff claims via trusted server
      try {
        const sessionRes = await callStaffApi<{
          authorized: boolean;
          code?: string;
          error?: string;
          refreshRequired?: boolean;
        }>(firebaseUser, '/api/staff/verify-session', {});
        if (sessionRes.code === 'ADMIN_IAM_REQUIRED') {
          iamBlockedReason =
            sessionRes.error ||
            'Firestore Security Rules RBAC active (Starter Tier).';
        } else if (sessionRes.refreshRequired) {
          await firebaseUser.getIdToken(true);
        }
      } catch (err) {
        if (err instanceof StaffApiError) {
          if (err.code === 'TOKEN_REVOKED') {
            setAuthError(err.message);
            setStaffAccount(null);
            setClaimsStatus(DEFAULT_CLAIMS_STATUS);
            setAuthReady(true);
            await signOut(auth).catch(() => undefined);
            return;
          }
          if (err.code === 'ADMIN_IAM_REQUIRED') {
            iamBlockedReason = err.message;
          } else if (err.status === 403) {
            if (err.payload?.refreshRequired) {
              await firebaseUser.getIdToken(true).catch(() => undefined);
            }
          } else {
            iamBlockedReason = err.message;
          }
        } else {
          iamBlockedReason =
            err instanceof Error
              ? err.message
              : 'Unable to reach staff verification service.';
        }
      }

      if (cancelled) return;

      const staffDocRef = doc(db, 'staff', firebaseUser.uid);

      // If Admin SDK IAM is unavailable on Spark plan, fall back to Firestore Rules RBAC
      if (iamBlockedReason && verifiedEmail === PRIMARY_OWNER_EMAIL) {
        try {
          const snap = await getDoc(staffDocRef);
          if (!snap.exists()) {
            await setDoc(staffDocRef, {
              uid: firebaseUser.uid,
              email: verifiedEmail,
              displayName: firebaseUser.displayName || 'Camp Owner',
              role: 'OWNER',
              permissions: DEFAULT_PERMISSIONS_BY_ROLE.OWNER,
              status: 'active',
              authVersion: 1,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        } catch (err) {
          console.error('Owner profile bootstrap check failed:', err);
        }
      } else if (iamBlockedReason && verifiedEmail) {
        try {
          const snap = await getDoc(staffDocRef);
          if (!snap.exists()) {
            const invitesSnap = await getDocs(
              query(
                collection(db, 'staffInvites'),
                where('email', '==', verifiedEmail),
                where('status', '==', 'active')
              )
            );
            const nowMs = Date.now();
            const activeInvite = invitesSnap.docs.find((invDoc) => {
              const data = invDoc.data();
              if (data.status !== 'active' || data.claimedByUid) return false;
              const expMs = getInviteExpiresAtMs(data.expiresAt);
              return expMs !== null && nowMs < expMs;
            });
            if (activeInvite) {
              await runTransaction(db, async (tx) => {
                const txStaff = await tx.get(staffDocRef);
                const txInvite = await tx.get(activeInvite.ref);
                if (txStaff.exists() || !txInvite.exists()) return;
                const invData = txInvite.data() as Omit<StaffInvite, 'id'>;
                if (invData.status !== 'active' || invData.claimedByUid) return;
                const expMs = getInviteExpiresAtMs(invData.expiresAt);
                if (expMs === null || Date.now() >= expMs) return;

                tx.set(staffDocRef, {
                  uid: firebaseUser.uid,
                  email: verifiedEmail,
                  displayName: invData.displayName || firebaseUser.displayName || verifiedEmail,
                  role: invData.role,
                  permissions: normalizeClientPermissions(invData.role, invData.permissions),
                  status: 'active',
                  inviteId: txInvite.id,
                  authVersion: 1,
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
                tx.update(activeInvite.ref, {
                  status: 'claimed',
                  claimedByUid: firebaseUser.uid,
                  claimedAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
              });
            }
          }
        } catch (err) {
          console.error('Firestore staff invite claim fallback failed:', err);
        }
      }

      try {
        const initialTokenResult = await firebaseUser.getIdTokenResult(false);
        if (!cancelled) {
          setClaimsStatus(
            extractClaimsStatus(
              initialTokenResult.claims as Record<string, unknown>,
              iamBlockedReason
            )
          );
        }
      } catch {
        if (!cancelled) {
          setClaimsStatus({ ...DEFAULT_CLAIMS_STATUS, iamBlockedReason });
        }
      }

      unsubStaffDoc = onSnapshot(
        staffDocRef,
        async (docSnap) => {
          if (cancelled) return;

          if (!docSnap.exists()) {
            setStaffAccount(null);
            try {
              const currentResult = await firebaseUser.getIdTokenResult(false);
              if (currentResult.claims.campStatus === 'active') {
                await firebaseUser.getIdToken(true);
              }
              const refreshedResult = await firebaseUser.getIdTokenResult(false);
              if (!cancelled) {
                setClaimsStatus(
                  extractClaimsStatus(
                    refreshedResult.claims as Record<string, unknown>,
                    iamBlockedReason
                  )
                );
              }
            } catch {
              if (!cancelled) {
                setStaffAccount(null);
                setClaimsStatus(DEFAULT_CLAIMS_STATUS);
                setAuthError('Your staff authorization was revoked. Please sign in again.');
                await signOut(auth).catch(() => undefined);
              }
            }
            setAuthReady(true);
            return;
          }

          const accountData: StaffAccount = {
            id: docSnap.id,
            ...(docSnap.data() as Omit<StaffAccount, 'id'>),
          };
          setStaffAccount(accountData);

          try {
            let tokenResult = await firebaseUser.getIdTokenResult(false);
            const claims = tokenResult.claims as Record<string, unknown>;

            const expectedStatus = accountData.status === 'active' ? 'active' : 'suspended';
            const versionMismatch =
              typeof accountData.authVersion === 'number' &&
              claims.authVersion !== accountData.authVersion;
            const roleMismatch = claims.campRole !== accountData.role;
            const statusMismatch = claims.campStatus !== expectedStatus;

            if (statusMismatch || versionMismatch || roleMismatch) {
              try {
                await firebaseUser.getIdToken(true);
                tokenResult = await firebaseUser.getIdTokenResult(false);
                const refreshedClaims = tokenResult.claims as Record<string, unknown>;
                if (
                  !iamBlockedReason &&
                  accountData.status === 'active' &&
                  (refreshedClaims.campStatus !== 'active' ||
                    refreshedClaims.campRole !== accountData.role ||
                    (typeof accountData.authVersion === 'number' &&
                      refreshedClaims.authVersion !== accountData.authVersion))
                ) {
                  const resync = await callStaffApi<{ refreshRequired?: boolean }>(
                    firebaseUser,
                    '/api/staff/verify-session',
                    {}
                  ).catch(() => null);
                  if (resync?.refreshRequired) {
                    await firebaseUser.getIdToken(true);
                    tokenResult = await firebaseUser.getIdTokenResult(false);
                  }
                }
              } catch {
                // Refresh token was likely revoked server-side after suspension/deletion
                if (!cancelled) {
                  setClaimsStatus(DEFAULT_CLAIMS_STATUS);
                  setAuthError(
                    accountData.status === 'suspended'
                      ? 'Your staff account has been suspended.'
                      : 'Your session was revoked. Please sign in again.'
                  );
                  await signOut(auth).catch(() => undefined);
                }
                setAuthReady(true);
                return;
              }
            }

            if (!cancelled) {
              setClaimsStatus(
                extractClaimsStatus(
                  tokenResult.claims as Record<string, unknown>,
                  iamBlockedReason
                )
              );
            }
          } catch {
            if (!cancelled) {
              setClaimsStatus({ ...DEFAULT_CLAIMS_STATUS, iamBlockedReason });
            }
          }

          setAuthReady(true);
        },
        (error) => {
          console.error('Staff doc listener error:', error);
          setStaffAccount(null);
          setAuthReady(true);
        }
      );
    });

    return () => {
      cancelled = true;
      unsubAuth();
      if (unsubStaffDoc) unsubStaffDoc();
    };
  }, [callStaffApi]);

  const isPrimaryOwner = Boolean(
    user?.emailVerified && user.email?.toLowerCase() === PRIMARY_OWNER_EMAIL
  );

  const isActiveStaff = Boolean(
    isPrimaryOwner || (staffAccount && staffAccount.status === 'active')
  );

  const isOwner = Boolean(
    isPrimaryOwner || (isActiveStaff && staffAccount?.role === 'OWNER')
  );

  const canManageContent = Boolean(
    isOwner ||
      (isActiveStaff &&
        staffAccount?.role !== 'GALLERY_MANAGER' &&
        staffAccount?.permissions?.canEditContent === true)
  );

  const canManageMedia = Boolean(
    isOwner ||
      (isActiveStaff && staffAccount?.permissions?.canManageMedia === true)
  );

  const canManageBookings = Boolean(
    isOwner ||
      (isActiveStaff &&
        staffAccount?.role !== 'GALLERY_MANAGER' &&
        staffAccount?.permissions?.canManageBookings === true)
  );

  const canManageSeo = Boolean(
    isOwner ||
      (isActiveStaff &&
        staffAccount?.role !== 'GALLERY_MANAGER' &&
        staffAccount?.permissions?.canManageSeo === true)
  );

  // Public & Staff Firestore Listeners
  useEffect(() => {
    if (!authReady) return;

    const siteQuery = isActiveStaff
      ? collection(db, 'siteContent')
      : query(collection(db, 'siteContent'), where('published', '==', true));

    const unsubSite = onSnapshot(
      siteQuery,
      (snapshot) => {
        const nextMap = createDefaultSiteStateMap();
        const pubMap = createDefaultPublishedMap();

        snapshot.forEach((docSnap) => {
          const val = docSnap.data() as {
            sectionKey: SiteContentSectionKey;
            published: boolean;
            data: Record<string, unknown>;
          };
          if (!ALL_SITE_SECTION_KEYS.includes(val.sectionKey)) return;
          pubMap[val.sectionKey] = val.published;
          (nextMap as unknown as Record<string, unknown>)[val.sectionKey] = normalizeSectionData(
            val.sectionKey,
            val.data || {}
          );
        });

        setLiveSections(nextMap);
        setSiteSectionsPublished(pubMap);
        setDataLoaded(true);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'siteContent');
      }
    );

    const wildQuery = isActiveStaff
      ? collection(db, 'wildlife')
      : query(collection(db, 'wildlife'), where('published', '==', true));

    const unsubWild = onSnapshot(
      wildQuery,
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<WildlifeItem, 'id'>),
        }));
        list.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
        setHasDbWildlife(snapshot.docs.length > 0);
        setWildlifeFromDb(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'wildlife');
      }
    );

    const accQuery = isActiveStaff
      ? collection(db, 'accommodations')
      : query(collection(db, 'accommodations'), where('published', '==', true));

    const unsubAcc = onSnapshot(
      accQuery,
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<AccommodationItem, 'id'>),
        }));
        list.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
        setAccommodations(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'accommodations');
      }
    );

    const expQuery = isActiveStaff
      ? collection(db, 'experiences')
      : query(collection(db, 'experiences'), where('published', '==', true));

    const unsubExp = onSnapshot(
      expQuery,
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ExperienceItem, 'id'>),
        }));
        list.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
        setExperiences(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'experiences');
      }
    );

    const galQuery = isActiveStaff
      ? collection(db, 'gallery')
      : query(collection(db, 'gallery'), where('published', '==', true));

    const unsubGal = onSnapshot(
      galQuery,
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<GalleryItem, 'id'>),
        }));
        list.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
        setHasDbGallery(snapshot.docs.length > 0);
        setGalleryFromDb(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'gallery');
      }
    );

    const reviewsQuery = isActiveStaff
      ? collection(db, 'reviews')
      : query(collection(db, 'reviews'), where('status', '==', 'published'));

    const unsubReviews = onSnapshot(
      reviewsQuery,
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<GuestReview, 'id'>),
        }));
        list.sort((a, b) => {
          const dateA = a.originalDate || a.visitDate || '';
          const dateB = b.originalDate || b.visitDate || '';
          if (dateA && dateB && dateA !== dateB) return dateB.localeCompare(dateA);
          const tA = (a.createdAt as { toMillis?: () => number })?.toMillis?.() ?? 0;
          const tB = (b.createdAt as { toMillis?: () => number })?.toMillis?.() ?? 0;
          return tB - tA;
        });
        setReviews(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'reviews');
      }
    );

    const communityQuery = isActiveStaff
      ? collection(db, 'communityPosts')
      : query(
          collection(db, 'communityPosts'),
          where('published', '==', true),
          where('status', '==', 'published')
        );

    const unsubCommunity = onSnapshot(
      communityQuery,
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<CommunityPost, 'id'>),
        }));
        list.sort((a, b) => {
          const ordDiff = (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
          if (ordDiff !== 0) return ordDiff;
          return (b.publishedDate || '').localeCompare(a.publishedDate || '');
        });
        setCommunityPosts(list);
        setCommunityPostsError(null);
        setCommunityPostsLoaded(true);
      },
      (error) => {
        setCommunityPostsError('Unable to load community updates right now.');
        setCommunityPostsLoaded(true);
        handleFirestoreError(error, OperationType.LIST, 'communityPosts');
      }
    );

    const campingRatesQuery = isActiveStaff
      ? collection(db, 'campingRates')
      : query(collection(db, 'campingRates'), where('published', '==', true));

    const unsubCampingRates = onSnapshot(
      campingRatesQuery,
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<CampingRateItem, 'id'>),
        }));
        list.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
        setCampingRates(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'campingRates');
      }
    );

    const safariPackagesQuery = isActiveStaff
      ? collection(db, 'safariPackages')
      : query(collection(db, 'safariPackages'), where('published', '==', true));

    const unsubSafariPackages = onSnapshot(
      safariPackagesQuery,
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<SafariPackageItem, 'id'>),
        }));
        list.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
        setSafariPackages(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'safariPackages');
      }
    );

    const travelPartnersQuery = isActiveStaff
      ? collection(db, 'travelPartners')
      : query(collection(db, 'travelPartners'), where('published', '==', true));

    const unsubTravelPartners = onSnapshot(
      travelPartnersQuery,
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<TravelPartnerItem, 'id'>),
        }));
        list.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
        setTravelPartners(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'travelPartners');
      }
    );

    return () => {
      unsubSite();
      unsubWild();
      unsubAcc();
      unsubExp();
      unsubGal();
      unsubReviews();
      unsubCommunity();
      unsubCampingRates();
      unsubSafariPackages();
      unsubTravelPartners();
    };
  }, [authReady, isActiveStaff]);

  // Dedicated public & staff job vacancies listener with explicit loading, error, and retry state
  useEffect(() => {
    if (!authReady) return;

    setJobVacanciesLoaded(false);
    setJobVacanciesError(null);

    const vacancyQuery = isActiveStaff
      ? collection(db, 'jobVacancies')
      : query(
          collection(db, 'jobVacancies'),
          where('published', '==', true),
          where('status', 'in', ['open', 'closed'])
        );

    const unsubVacancies = onSnapshot(
      vacancyQuery,
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<JobVacancy, 'id'>),
        }));
        list.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
        setJobVacancies(list);
        setJobVacanciesError(null);
        setJobVacanciesLoaded(true);
      },
      (error) => {
        setJobVacanciesError(
          'Unable to load current career opportunities right now. Please try again in a moment.'
        );
        setJobVacanciesLoaded(true);
        handleFirestoreError(error, OperationType.LIST, 'jobVacancies');
      }
    );

    return () => unsubVacancies();
  }, [authReady, isActiveStaff, vacancyRetryCounter]);

  // Staff-only persistent CMS drafts listener (never exposed publicly)
  useEffect(() => {
    if (!authReady || !isActiveStaff) {
      setDraftSections({});
      return;
    }

    const unsubDrafts = onSnapshot(
      collection(db, 'siteDrafts'),
      (snapshot) => {
        const nextDrafts: Partial<SiteContentStateMap> = {};
        snapshot.forEach((docSnap) => {
          const val = docSnap.data() as {
            sectionKey?: SiteContentSectionKey;
            data?: Record<string, unknown>;
          };
          const key = val.sectionKey || (docSnap.id as SiteContentSectionKey);
          if (!ALL_SITE_SECTION_KEYS.includes(key)) return;
          (nextDrafts as unknown as Record<string, unknown>)[key] = normalizeSectionData(
            key,
            val.data || {}
          );
        });
        setDraftSections(nextDrafts);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'siteDrafts');
      }
    );

    return () => unsubDrafts();
  }, [authReady, isActiveStaff]);

  // Booking enquiries listener (strictly authorized staff only)
  useEffect(() => {
    if (!authReady || !canManageBookings) {
      setEnquiries([]);
      return;
    }

    const unsub = onSnapshot(
      collection(db, 'enquiries'),
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<BookingEnquiry, 'id'>),
        }));
        list.sort((a, b) => {
          const tA = (a.createdAt as { toMillis?: () => number })?.toMillis?.() ?? 0;
          const tB = (b.createdAt as { toMillis?: () => number })?.toMillis?.() ?? 0;
          return tB - tA;
        });
        setEnquiries(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'enquiries');
      }
    );

    return () => unsub();
  }, [authReady, canManageBookings]);

  // Review sync logs listener (active staff only)
  useEffect(() => {
    if (!authReady || !isActiveStaff) {
      setReviewSyncLogs([]);
      return;
    }

    const unsub = onSnapshot(
      collection(db, 'reviewSyncLogs'),
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ReviewSyncLog, 'id'>),
        }));
        list.sort((a, b) => {
          const tA = (a.createdAt as { toMillis?: () => number })?.toMillis?.() ?? 0;
          const tB = (b.createdAt as { toMillis?: () => number })?.toMillis?.() ?? 0;
          return tB - tA;
        });
        setReviewSyncLogs(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'reviewSyncLogs');
      }
    );

    return () => unsub();
  }, [authReady, isActiveStaff]);

  // Confidential job applications listener (authorized content admins & owner only)
  useEffect(() => {
    if (!authReady || !canManageContent) {
      setJobApplications([]);
      return;
    }

    const unsub = onSnapshot(
      collection(db, 'jobApplications'),
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<JobApplication, 'id'>),
        }));
        list.sort((a, b) => {
          const tA = (a.createdAt as { toMillis?: () => number })?.toMillis?.() ?? 0;
          const tB = (b.createdAt as { toMillis?: () => number })?.toMillis?.() ?? 0;
          return tB - tA;
        });
        setJobApplications(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'jobApplications');
      }
    );

    return () => unsub();
  }, [authReady, canManageContent]);

  // Staff accounts & invites listeners (Primary Owner only)
  useEffect(() => {
    if (!authReady || !isPrimaryOwner) {
      setStaffInvites([]);
      setStaffAccounts([]);
      return;
    }

    const unsubInv = onSnapshot(
      collection(db, 'staffInvites'),
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<StaffInvite, 'id'>),
        }));
        setStaffInvites(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'staffInvites');
      }
    );

    const unsubStaff = onSnapshot(
      collection(db, 'staff'),
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<StaffAccount, 'id'>),
        }));
        setStaffAccounts(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'staff');
      }
    );

    return () => {
      unsubInv();
      unsubStaff();
    };
  }, [authReady, isPrimaryOwner]);

  // Keep server SQLite suite tariffs synchronized whenever authorized staff loads accommodations
  useEffect(() => {
    if (!authReady || !user || (!canManageContent && !canManageBookings) || accommodations.length === 0) {
      return;
    }
    void syncAccommodationTariffsToServer(user, accommodations).catch(() => undefined);
  }, [authReady, user, canManageContent, canManageBookings, accommodations]);

  // Head metadata and structured data are synchronized per route by <SeoHeadManager />.

  const signInWithGoogle = useCallback(async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to complete Google sign-in.';
      setAuthError(msg);
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    await signOut(auth);
    setStaffAccount(null);
    setClaimsStatus(DEFAULT_CLAIMS_STATUS);
  }, []);

  const refreshSessionClaims = useCallback(async (): Promise<StaffClaimsStatus> => {
    if (!user) {
      setClaimsStatus(DEFAULT_CLAIMS_STATUS);
      return DEFAULT_CLAIMS_STATUS;
    }
    let iamReason: string | null = null;
    try {
      const res = await callStaffApi<{
        code?: string;
        error?: string;
        refreshRequired?: boolean;
      }>(user, '/api/staff/verify-session', {});
      if (res.code === 'ADMIN_IAM_REQUIRED') {
        iamReason =
          res.error ||
          'Firestore Security Rules RBAC active (Starter Tier).';
      } else {
        await user.getIdToken(true);
      }
    } catch (err) {
      if (err instanceof StaffApiError) {
        iamReason = err.message;
      } else {
        iamReason = err instanceof Error ? err.message : 'Claim verification failed.';
      }
      await user.getIdToken(true).catch(() => undefined);
    }

    const tokenResult = await user.getIdTokenResult(false);
    const nextStatus = extractClaimsStatus(
      tokenResult.claims as Record<string, unknown>,
      iamReason
    );
    setClaimsStatus(nextStatus);
    return nextStatus;
  }, [user, callStaffApi]);

  const setPreviewMode = useCallback((enabled: boolean) => {
    setPreviewModeState(enabled);
    if (typeof window !== 'undefined') {
      if (enabled) {
        window.sessionStorage.setItem(PREVIEW_STORAGE_KEY, '1');
      } else {
        window.sessionStorage.removeItem(PREVIEW_STORAGE_KEY);
      }
    }
  }, []);

  const previewMode = Boolean(previewModeState && isActiveStaff);

  const effectiveSections = useMemo<SiteContentStateMap>(() => {
    if (!previewMode) return liveSections;
    return {
      hero: draftSections.hero ?? liveSections.hero,
      welcome: draftSections.welcome ?? liveSections.welcome,
      whoWeAre: draftSections.whoWeAre ?? liveSections.whoWeAre,
      whyStay: draftSections.whyStay ?? liveSections.whyStay,
      about: draftSections.about ?? liveSections.about,
      dining: draftSections.dining ?? liveSections.dining,
      ourCamp: draftSections.ourCamp ?? liveSections.ourCamp,
      location: draftSections.location ?? liveSections.location,
      contact: draftSections.contact ?? liveSections.contact,
      navigation: draftSections.navigation ?? liveSections.navigation,
      footer: draftSections.footer ?? liveSections.footer,
      pageCopy: draftSections.pageCopy ?? liveSections.pageCopy,
      seo: draftSections.seo ?? liveSections.seo,
    };
  }, [previewMode, liveSections, draftSections]);

  const {
    hero,
    welcome,
    whoWeAre,
    whyStay,
    about,
    dining,
    ourCamp,
    location,
    contact,
    navigation,
    footer,
    pageCopy,
    seo,
  } = effectiveSections;

  const draftSectionKeys = useMemo(
    () =>
      ALL_SITE_SECTION_KEYS.filter((key) =>
        Boolean(draftSections[key as keyof SiteContentStateMap])
      ),
    [draftSections]
  );

  const saveSiteDraft = useCallback(
    async <T extends Record<string, unknown>>(sectionKey: SiteContentSectionKey, data: T) => {
      const sanitizedData = sanitizeSectionPayloadForWrite(sectionKey, data);
      const path = `siteDrafts/${sectionKey}`;
      try {
        await setDoc(doc(db, 'siteDrafts', sectionKey), {
          sectionKey,
          data: sanitizedData,
          updatedBy: user?.email || user?.uid || 'management',
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, path);
      }
    },
    [user]
  );

  const discardSiteDraft = useCallback(async (sectionKey: SiteContentSectionKey) => {
    const path = `siteDrafts/${sectionKey}`;
    try {
      await deleteDoc(doc(db, 'siteDrafts', sectionKey));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  }, []);

  const saveSiteSection = useCallback(
    async <T extends Record<string, unknown>>(
      sectionKey: SiteContentSectionKey,
      data: T,
      published = true
    ) => {
      const sanitizedData = sanitizeSectionPayloadForWrite(sectionKey, data);
      const path = `siteContent/${sectionKey}`;
      try {
        await setDoc(
          doc(db, 'siteContent', sectionKey),
          {
            sectionKey,
            published,
            data: sanitizedData,
            updatedBy: user?.email || user?.uid || 'management',
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
        if (published && draftSections[sectionKey as keyof SiteContentStateMap]) {
          await deleteDoc(doc(db, 'siteDrafts', sectionKey)).catch(() => undefined);
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, path);
      }
    },
    [user, draftSections]
  );

  const publishSiteDraft = useCallback(
    async <T extends Record<string, unknown>>(sectionKey: SiteContentSectionKey, data?: T) => {
      const payload =
        data ??
        (draftSections[sectionKey as keyof SiteContentStateMap] as unknown as Record<
          string,
          unknown
        >) ??
        (liveSections[sectionKey as keyof SiteContentStateMap] as unknown as Record<
          string,
          unknown
        >);
      await saveSiteSection(sectionKey, payload, true);
    },
    [draftSections, liveSections, saveSiteSection]
  );

  const publishAllDrafts = useCallback(async (): Promise<number> => {
    const keys = ALL_SITE_SECTION_KEYS.filter((k) =>
      Boolean(draftSections[k as keyof SiteContentStateMap])
    );
    if (keys.length === 0) return 0;

    const batch = writeBatch(db);
    for (const key of keys) {
      const draftData = draftSections[key as keyof SiteContentStateMap] as unknown as Record<
        string,
        unknown
      >;
      const sanitized = sanitizeSectionPayloadForWrite(key, draftData);
      batch.set(
        doc(db, 'siteContent', key),
        {
          sectionKey: key,
          published: true,
          data: sanitized,
          updatedBy: user?.email || user?.uid || 'management',
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      batch.delete(doc(db, 'siteDrafts', key));
    }

    try {
      await batch.commit();
      return keys.length;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'siteContent');
    }
  }, [draftSections, user]);

  const saveWildlifeItem = useCallback(
    async (
      item: Omit<WildlifeItem, 'id' | 'createdAt' | 'updatedAt'>,
      existingId?: string
    ): Promise<string> => {
      const imgCheck = validateOptionalMediaUrl(item.imageUrl || '', 'image');
      if (!imgCheck.valid) {
        throw new Error(imgCheck.error || 'Wildlife photograph must be a valid HTTPS image URL.');
      }

      const payload = {
        name: item.name.trim().slice(0, 140),
        description: (item.description || '').trim().slice(0, 2000),
        imageUrl: imgCheck.normalizedUrl,
        altText: (item.altText || '').trim().slice(0, 240),
        caption: (item.caption || '').trim().slice(0, 300),
        published: Boolean(item.published),
        sortOrder: Math.max(0, Math.min(1000, Math.floor(item.sortOrder || 0))),
      };

      const isStarterEdit = Boolean(existingId && existingId.startsWith('starter-') && !hasDbWildlife);
      if (isStarterEdit && existingId) {
        const batch = writeBatch(db);
        for (const starter of DEFAULT_SPECIAL_WILDLIFE) {
          const isTarget = starter.id === existingId;
          const docRef = doc(db, 'wildlife', starter.id);
          const itemData = isTarget
            ? payload
            : {
                name: starter.name,
                description: starter.description,
                imageUrl: starter.imageUrl || '',
                altText: starter.altText || '',
                caption: starter.caption || '',
                published: starter.published,
                sortOrder: starter.sortOrder,
              };
          batch.set(docRef, {
            ...itemData,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        try {
          await batch.commit();
          return existingId;
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, 'wildlife');
        }
      }

      const docId = existingId || generateSafeDocId('wildlife');
      const path = `wildlife/${docId}`;
      try {
        if (existingId && (hasDbWildlife || !existingId.startsWith('starter-'))) {
          await updateDoc(doc(db, 'wildlife', docId), {
            ...payload,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(doc(db, 'wildlife', docId), {
            ...payload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        return docId;
      } catch (err) {
        handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
      }
    },
    [hasDbWildlife]
  );

  const deleteWildlifeItem = useCallback(
    async (id: string) => {
      if (id.startsWith('starter-') && !hasDbWildlife) {
        const batch = writeBatch(db);
        const remaining = DEFAULT_SPECIAL_WILDLIFE.filter((s) => s.id !== id);
        if (remaining.length === 0) {
          throw new Error('Add another wildlife entry before removing the final starter animal.');
        }
        for (const starter of remaining) {
          batch.set(doc(db, 'wildlife', starter.id), {
            name: starter.name,
            description: starter.description,
            imageUrl: starter.imageUrl || '',
            altText: starter.altText || '',
            caption: starter.caption || '',
            published: starter.published,
            sortOrder: starter.sortOrder,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        try {
          await batch.commit();
          return;
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `wildlife/${id}`);
        }
      }

      const path = `wildlife/${id}`;
      try {
        await deleteDoc(doc(db, 'wildlife', id));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [hasDbWildlife]
  );

  const saveAccommodation = useCallback(
    async (
      item: Omit<AccommodationItem, 'id' | 'createdAt' | 'updatedAt'>,
      existingId?: string
    ): Promise<string> => {
      const docId = existingId || generateSafeDocId('suite');
      const path = `accommodations/${docId}`;
      const normalizedImageUrls = item.imageUrls.slice(0, 12).map((rawUrl) => {
        const check = validateMediaUrl(rawUrl, 'image');
        if (!check.valid) {
          throw new Error(check.error || 'Every suite photograph must be a valid HTTPS image URL.');
        }
        return check.normalizedUrl;
      });

      const validChargeTypes: ChargeCalculationType[] = [
        'per_stay',
        'per_night',
        'per_guest',
        'per_guest_per_night',
      ];
      const sanitizedCharges: AdditionalChargeConfig[] = (Array.isArray(item.additionalCharges)
        ? item.additionalCharges
        : []
      )
        .slice(0, 10)
        .map((ch, idx) => ({
          id: (ch.id || `chg_${idx + 1}`).trim().slice(0, 64),
          label: (ch.label || '').trim().slice(0, 120),
          amount:
            typeof ch.amount === 'number' && Number.isFinite(ch.amount) && ch.amount >= 0
              ? Math.min(10000000, Math.round(ch.amount * 100) / 100)
              : 0,
          chargeType: validChargeTypes.includes(ch.chargeType) ? ch.chargeType : 'per_stay',
        }))
        .filter((ch) => ch.id.length > 0 && ch.label.length > 0);

      const sanitizedNightlyRate =
        typeof item.nightlyRate === 'number' && Number.isFinite(item.nightlyRate) && item.nightlyRate >= 0
          ? Math.min(10000000, Math.round(item.nightlyRate * 100) / 100)
          : null;

      const sanitizedUnitCount =
        typeof item.unitCount === 'number' && Number.isFinite(item.unitCount)
          ? Math.max(1, Math.min(200, Math.floor(item.unitCount)))
          : 1;

      const payload = {
        name: item.name.trim().slice(0, 140),
        subtitle: (item.subtitle || '').trim().slice(0, 200),
        description: item.description.trim().slice(0, 4000),
        capacityAdults: Math.max(1, Math.min(20, Math.floor(item.capacityAdults))),
        capacityChildren: Math.max(0, Math.min(20, Math.floor(item.capacityChildren))),
        priceDisplay: (item.priceDisplay || '').trim().slice(0, 120),
        nightlyRate: sanitizedNightlyRate,
        currency: (item.currency || 'USD').trim().slice(0, 12) || 'USD',
        unitCount: sanitizedUnitCount,
        additionalCharges: sanitizedCharges,
        facilities: item.facilities.slice(0, 30),
        amenities: item.amenities.slice(0, 30),
        imageUrls: normalizedImageUrls,
        featured: Boolean(item.featured),
        published: Boolean(item.published),
        sortOrder: Math.max(0, Math.min(1000, Math.floor(item.sortOrder || 0))),
      };

      try {
        if (existingId) {
          await updateDoc(doc(db, 'accommodations', docId), {
            ...payload,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(doc(db, 'accommodations', docId), {
            ...payload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        if (user) {
          void syncAccommodationTariffsToServer(user, [
            {
              id: docId,
              ...payload,
            },
          ]).catch(() => undefined);
        }
        return docId;
      } catch (err) {
        handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
      }
    },
    [user]
  );

  const deleteAccommodation = useCallback(
    async (id: string) => {
      const path = `accommodations/${id}`;
      try {
        await deleteDoc(doc(db, 'accommodations', id));
        if (user) {
          void removeAccommodationTariffFromServer(user, id).catch(() => undefined);
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [user]
  );

  const saveExperience = useCallback(
    async (
      item: Omit<ExperienceItem, 'id' | 'createdAt' | 'updatedAt'>,
      existingId?: string
    ): Promise<string> => {
      const docId = existingId || generateSafeDocId('exp');
      const path = `experiences/${docId}`;
      const imageCheck = validateOptionalMediaUrl(item.imageUrl || '', 'image');
      if (!imageCheck.valid) {
        throw new Error(imageCheck.error || 'Experience photograph must be a valid HTTPS image URL.');
      }
      try {
        const payload = {
          title: item.title.trim().slice(0, 140),
          category: item.category.trim().slice(0, 80),
          summary: (item.summary || '').trim().slice(0, 400),
          description: item.description.trim().slice(0, 3000),
          duration: (item.duration || '').trim().slice(0, 80),
          bestTime: (item.bestTime || '').trim().slice(0, 80),
          imageUrl: imageCheck.normalizedUrl,
          verifiedByManagement: Boolean(item.verifiedByManagement),
          published: Boolean(item.published),
          sortOrder: Math.max(0, Math.min(1000, Math.floor(item.sortOrder || 0))),
        };
        if (existingId) {
          await updateDoc(doc(db, 'experiences', docId), {
            ...payload,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(doc(db, 'experiences', docId), {
            ...payload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        return docId;
      } catch (err) {
        handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
      }
    },
    []
  );

  const deleteExperience = useCallback(async (id: string) => {
    const path = `experiences/${id}`;
    try {
      await deleteDoc(doc(db, 'experiences', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  }, []);

  const saveGalleryItem = useCallback(
    async (
      item: Omit<GalleryItem, 'id' | 'createdAt' | 'updatedAt'>,
      existingId?: string
    ): Promise<string> => {
      const docId = existingId || generateSafeDocId('media');
      const path = `gallery/${docId}`;
      const urlCheck = validateMediaUrl(item.url, item.mediaType);
      if (!urlCheck.valid) {
        throw new Error(urlCheck.error || 'Media item requires a valid HTTPS URL.');
      }
      try {
        const payload: Record<string, unknown> = {
          title: item.title.trim().slice(0, 140),
          caption: (item.caption || '').trim().slice(0, 500),
          altText: (item.altText || '').trim().slice(0, 240),
          targetSection: item.targetSection || 'gallery',
          category: item.category,
          mediaType: item.mediaType,
          url: urlCheck.normalizedUrl,
          aspectRatio: item.aspectRatio,
          floatingFeatured: Boolean(item.floatingFeatured),
          published: Boolean(item.published),
          sortOrder: Math.max(0, Math.min(1000, Math.floor(item.sortOrder || 0))),
        };
        if (item.storagePath) {
          payload.storagePath = item.storagePath.trim().slice(0, 512);
        }
        if (item.fileName) {
          payload.fileName = item.fileName.trim().slice(0, 255);
        }
        if (item.mimeType) {
          payload.mimeType = item.mimeType.trim().slice(0, 100);
        }
        if (typeof item.fileSize === 'number' && Number.isFinite(item.fileSize) && item.fileSize >= 0) {
          payload.fileSize = Math.min(104857600, Math.floor(item.fileSize));
        }
        if (existingId) {
          await updateDoc(doc(db, 'gallery', docId), {
            ...payload,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(doc(db, 'gallery', docId), {
            ...payload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        return docId;
      } catch (err) {
        handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
      }
    },
    []
  );

  const isMediaUrlReferenced = useCallback(
    (targetUrl: string, excludeGalleryId?: string): boolean => {
      const clean = targetUrl.trim();
      if (!clean) return false;

      if (
        hero.videoUrl === clean ||
        hero.fallbackImageUrl === clean ||
        hero.secondaryImageUrl === clean ||
        hero.imageUrls?.includes(clean) ||
        welcome.imageUrl === clean ||
        welcome.imageUrls?.includes(clean) ||
        whoWeAre.imageUrl === clean ||
        whyStay.attractions?.some((a) => a.imageUrl === clean) ||
        about.heroImageUrl === clean ||
        about.editorialImageUrl === clean ||
        about.imageUrls?.includes(clean) ||
        dining.heroImageUrl === clean ||
        dining.secondaryImageUrl === clean ||
        dining.imageUrls?.includes(clean) ||
        location.homeImageUrl === clean ||
        location.conservancyImageUrls?.includes(clean) ||
        location.viewpointsImageUrls?.includes(clean) ||
        location.facilitiesImageUrls?.includes(clean)
      ) {
        return true;
      }

      if (wildlifeFromDb.some((w) => w.imageUrl === clean)) {
        return true;
      }

      if (accommodations.some((a) => a.imageUrls?.includes(clean))) {
        return true;
      }

      if (experiences.some((e) => e.imageUrl === clean)) {
        return true;
      }

      if (
        galleryFromDb.some((g) => g.id !== excludeGalleryId && g.url === clean)
      ) {
        return true;
      }

      if (communityPosts.some((p) => p.imageUrl === clean)) {
        return true;
      }

      return false;
    },
    [
      hero,
      welcome,
      whoWeAre,
      whyStay,
      about,
      dining,
      location,
      wildlifeFromDb,
      accommodations,
      experiences,
      galleryFromDb,
      communityPosts,
    ]
  );

  const deleteGalleryItem = useCallback(
    async (id: string) => {
      const path = `gallery/${id}`;
      try {
        await deleteDoc(doc(db, 'gallery', id));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    []
  );

  const submitEnquiry = useCallback(
    async (
      payload: Omit<BookingEnquiry, 'id' | 'status' | 'internalNotes' | 'createdAt' | 'updatedAt'>
    ): Promise<string> => {
      const docId = generateSafeDocId('enq');
      const path = `enquiries/${docId}`;
      try {
        await setDoc(doc(db, 'enquiries', docId), {
          guestName: payload.guestName.trim().slice(0, 120),
          email: payload.email.trim().toLowerCase().slice(0, 160),
          telephone: payload.telephone.trim().slice(0, 40),
          arrivalDate: payload.arrivalDate,
          departureDate: payload.departureDate,
          adults: Math.max(1, Math.min(30, Math.floor(payload.adults))),
          children: Math.max(0, Math.min(30, Math.floor(payload.children))),
          accommodationPreference: (payload.accommodationPreference || '').trim().slice(0, 160),
          specialRequests: (payload.specialRequests || '').trim().slice(0, 2000),
          status: 'new',
          internalNotes: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return docId;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    []
  );

  const updateEnquiry = useCallback(
    async (id: string, status: EnquiryStatus, internalNotes: string) => {
      const path = `enquiries/${id}`;
      try {
        await updateDoc(doc(db, 'enquiries', id), {
          status,
          internalNotes: internalNotes.trim().slice(0, 2000),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    []
  );

  const deleteEnquiry = useCallback(async (id: string) => {
    const path = `enquiries/${id}`;
    try {
      await deleteDoc(doc(db, 'enquiries', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  }, []);

  const submitGuestReview = useCallback(
    async (payload: {
      reviewerName: string;
      rating: number;
      reviewText: string;
      visitDate?: string;
    }): Promise<string> => {
      const reviewerName = payload.reviewerName.trim().slice(0, 120);
      const originalReviewText = payload.reviewText.trim().slice(0, 3000);
      const rating = Math.round(payload.rating);
      const visitDate = (payload.visitDate || '').trim();

      if (reviewerName.length < 2) {
        throw new Error('Please enter your name (at least 2 characters).');
      }
      if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
        throw new Error('Please choose a rating between 1 and 5 stars.');
      }
      if (originalReviewText.length < 10) {
        throw new Error('Please share at least a few words about your stay (10+ characters).');
      }
      if (visitDate && !VALIDATION_LIMITS.DATE_REGEX.test(visitDate)) {
        throw new Error('Visit date must use YYYY-MM-DD format.');
      }

      const docId = generateSafeDocId('rev');
      const path = `reviews/${docId}`;
      const originalDate = visitDate || new Date().toISOString().slice(0, 10);
      const dedupeKey = computeReviewDedupeKey({
        sourcePlatform: 'MANJARO_WEBSITE',
        reviewerName,
        originalDate,
        originalReviewText,
      });

      try {
        await setDoc(doc(db, 'reviews', docId), {
          sourcePlatform: 'MANJARO_WEBSITE',
          sourcePlatformLabel: REVIEW_SOURCE_LABELS.MANJARO_WEBSITE,
          externalReviewId: '',
          dedupeKey,
          reviewerName,
          rating,
          originalReviewText,
          reviewText: originalReviewText,
          visitDate,
          originalDate,
          originalUrl: '',
          replyText: '',
          replyDate: '',
          status: 'pending',
          moderationNote: '',
          submittedAt: serverTimestamp(),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return docId;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    []
  );

  const importReviewsBatch = useCallback(
    async (payload: {
      candidates: ReviewImportCandidate[];
      sourcePlatform: ReviewSourcePlatform;
      action: ReviewSyncLog['action'];
      summary?: string;
      locationName?: string;
      googleAverageRating?: number | null;
      googleTotalReviewCount?: number | null;
    }) => {
      const existingDedupeKeys = new Set(reviews.map((r) => r.dedupeKey).filter(Boolean));
      const existingExtKeys = new Set(
        reviews
          .filter((r) => r.externalReviewId)
          .map((r) => `${r.sourcePlatform}::${r.externalReviewId.trim().toLowerCase()}`)
      );

      let importedCount = 0;
      let skippedDuplicatesCount = 0;
      let failedCount = 0;
      const toWrite: ReviewImportCandidate[] = [];

      for (const cand of payload.candidates) {
        const extLookup = cand.externalReviewId
          ? `${cand.sourcePlatform}::${cand.externalReviewId.trim().toLowerCase()}`
          : '';
        if (
          existingDedupeKeys.has(cand.dedupeKey) ||
          (extLookup && existingExtKeys.has(extLookup))
        ) {
          skippedDuplicatesCount += 1;
          continue;
        }
        existingDedupeKeys.add(cand.dedupeKey);
        if (extLookup) existingExtKeys.add(extLookup);
        toWrite.push(cand);
      }

      const CHUNK_SIZE = 350;
      for (let i = 0; i < toWrite.length; i += CHUNK_SIZE) {
        const chunk = toWrite.slice(i, i + CHUNK_SIZE);
        const batch = writeBatch(db);
        for (const item of chunk) {
          const docId = generateSafeDocId('rev');
          batch.set(doc(db, 'reviews', docId), {
            sourcePlatform: item.sourcePlatform,
            sourcePlatformLabel: item.sourcePlatformLabel.slice(0, 60),
            externalReviewId: item.externalReviewId.slice(0, 160),
            dedupeKey: item.dedupeKey.slice(0, 180),
            reviewerName: item.reviewerName.slice(0, 120),
            rating: Math.max(1, Math.min(5, Math.round(item.rating))),
            originalReviewText: item.originalReviewText.slice(0, 3000),
            reviewText: item.originalReviewText.slice(0, 3000),
            visitDate: item.originalDate || '',
            originalDate: item.originalDate || '',
            originalUrl: sanitizeHttpsLink(item.originalUrl),
            replyText: (item.replyText || '').slice(0, 2000),
            replyDate: item.replyDate || '',
            status: 'imported',
            moderationNote: '',
            importedAt: serverTimestamp(),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        try {
          await batch.commit();
          importedCount += chunk.length;
        } catch (err) {
          failedCount += chunk.length;
          handleFirestoreError(err, OperationType.WRITE, 'reviews');
        }
      }

      const logId = generateSafeDocId('revlog');
      const summaryText = (
        payload.summary ||
        `${REVIEW_SOURCE_LABELS[payload.sourcePlatform]}: ${importedCount} imported, ${skippedDuplicatesCount} duplicate(s) skipped.`
      ).slice(0, 500);

      try {
        await setDoc(doc(db, 'reviewSyncLogs', logId), {
          sourcePlatform: payload.sourcePlatform,
          action: payload.action,
          summary: summaryText,
          importedCount,
          skippedDuplicatesCount,
          failedCount,
          ...(payload.locationName ? { locationName: payload.locationName.slice(0, 200) } : {}),
          ...(payload.googleAverageRating !== undefined
            ? { googleAverageRating: payload.googleAverageRating }
            : {}),
          ...(payload.googleTotalReviewCount !== undefined
            ? { googleTotalReviewCount: payload.googleTotalReviewCount }
            : {}),
          performedBy: (user?.email || user?.uid || 'management').slice(0, 160),
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        console.error('Review sync log write error:', err);
      }

      return { importedCount, skippedDuplicatesCount, failedCount };
    },
    [reviews, user]
  );

  const moderateReview = useCallback(
    async (
      id: string,
      updates: {
        status: ReviewStatus;
        reviewText?: string;
        moderationNote?: string;
        replyText?: string;
        replyDate?: string;
        originalUrl?: string;
        sourcePlatformLabel?: string;
      }
    ) => {
      const path = `reviews/${id}`;
      const payload: Record<string, unknown> = {
        status: updates.status,
        updatedAt: serverTimestamp(),
      };
      if (typeof updates.reviewText === 'string') {
        const trimmed = updates.reviewText.trim().slice(0, 3000);
        if (trimmed.length < 10) {
          throw new Error('Published review text must be at least 10 characters.');
        }
        payload.reviewText = trimmed;
      }
      if (typeof updates.moderationNote === 'string') {
        payload.moderationNote = updates.moderationNote.trim().slice(0, 1000);
      }
      if (typeof updates.replyText === 'string') {
        payload.replyText = updates.replyText.trim().slice(0, 2000);
      }
      if (typeof updates.replyDate === 'string') {
        const cleanReplyDate = updates.replyDate.trim();
        if (cleanReplyDate && !VALIDATION_LIMITS.DATE_REGEX.test(cleanReplyDate)) {
          throw new Error('Reply date must use YYYY-MM-DD format.');
        }
        payload.replyDate = cleanReplyDate;
      }
      if (typeof updates.originalUrl === 'string') {
        const cleanUrl = updates.originalUrl.trim();
        if (cleanUrl && !sanitizeHttpsLink(cleanUrl)) {
          throw new Error('Original review URL must be a valid https:// address.');
        }
        payload.originalUrl = cleanUrl ? sanitizeHttpsLink(cleanUrl) : '';
      }
      if (typeof updates.sourcePlatformLabel === 'string' && updates.sourcePlatformLabel.trim().length >= 2) {
        payload.sourcePlatformLabel = updates.sourcePlatformLabel.trim().slice(0, 60);
      }
      if (updates.status === 'published') {
        payload.publishedAt = serverTimestamp();
      }

      try {
        await updateDoc(doc(db, 'reviews', id), payload);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    []
  );

  const deleteReview = useCallback(async (id: string) => {
    const path = `reviews/${id}`;
    try {
      await deleteDoc(doc(db, 'reviews', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  }, []);

  const saveCommunityPost = useCallback(
    async (
      post: Omit<CommunityPost, 'id' | 'published' | 'createdAt' | 'updatedAt'>,
      existingId?: string
    ): Promise<string> => {
      const docId = existingId || generateSafeDocId('comm');
      const path = `communityPosts/${docId}`;
      const imageCheck = validateOptionalMediaUrl(post.imageUrl || '', 'image');
      if (!imageCheck.valid) {
        throw new Error(imageCheck.error || 'Community post photograph must be a valid HTTPS image URL.');
      }
      const rawExternal = (post.externalLinkUrl || '').trim();
      const safeExternal = sanitizeHttpsLink(rawExternal);
      if (rawExternal && !safeExternal) {
        throw new Error('External link URL must start with https://.');
      }
      const publishedDate = (post.publishedDate || '').trim();
      if (publishedDate && !VALIDATION_LIMITS.DATE_REGEX.test(publishedDate)) {
        throw new Error('Publication date must use YYYY-MM-DD format.');
      }
      const status = post.status;
      const published = status === 'published';

      const payload = {
        title: post.title.trim().slice(0, 160),
        description: post.description.trim().slice(0, 5000),
        imageUrl: imageCheck.normalizedUrl,
        imageAltText: (post.imageAltText || '').trim().slice(0, 240),
        caption: (post.caption || '').trim().slice(0, 400),
        publishedDate: publishedDate || new Date().toISOString().slice(0, 10),
        externalLinkUrl: safeExternal,
        externalLinkLabel: (post.externalLinkLabel || '').trim().slice(0, 80),
        status,
        published,
        sortOrder: Math.max(0, Math.min(1000, Math.floor(post.sortOrder || 0))),
      };

      try {
        if (existingId) {
          await updateDoc(doc(db, 'communityPosts', docId), {
            ...payload,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(doc(db, 'communityPosts', docId), {
            ...payload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        return docId;
      } catch (err) {
        handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
      }
    },
    []
  );

  const deleteCommunityPost = useCallback(async (id: string) => {
    const path = `communityPosts/${id}`;
    try {
      await deleteDoc(doc(db, 'communityPosts', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  }, []);

  const saveJobVacancy = useCallback(
    async (
      vacancy: Omit<JobVacancy, 'id' | 'published' | 'createdAt' | 'updatedAt'>,
      existingId?: string
    ): Promise<string> => {
      const docId = existingId || generateSafeDocId('job');
      const path = `jobVacancies/${docId}`;
      const deadline = (vacancy.applicationDeadline || '').trim();
      if (deadline && !VALIDATION_LIMITS.DATE_REGEX.test(deadline)) {
        throw new Error('Application deadline must use YYYY-MM-DD format.');
      }
      const published = vacancy.status === 'open' || vacancy.status === 'closed';
      const payload = {
        title: vacancy.title.trim().slice(0, 140),
        department: vacancy.department.trim().slice(0, 100),
        location: vacancy.location.trim().slice(0, 140),
        employmentType: vacancy.employmentType.trim().slice(0, 80),
        shortIntro: (vacancy.shortIntro || '').trim().slice(0, 500),
        description: vacancy.description.trim().slice(0, 5000),
        responsibilities: vacancy.responsibilities
          .map((item) => item.trim().slice(0, 300))
          .filter(Boolean)
          .slice(0, 30),
        requirements: vacancy.requirements
          .map((item) => item.trim().slice(0, 300))
          .filter(Boolean)
          .slice(0, 30),
        applicationDeadline: deadline,
        privateCvInstructions: (vacancy.privateCvInstructions || '').trim().slice(0, 500),
        status: vacancy.status,
        published,
        sortOrder: Math.max(0, Math.min(1000, Math.floor(vacancy.sortOrder || 0))),
      };

      try {
        if (existingId) {
          await updateDoc(doc(db, 'jobVacancies', docId), {
            ...payload,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(doc(db, 'jobVacancies', docId), {
            ...payload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        return docId;
      } catch (err) {
        handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
      }
    },
    []
  );

  const deleteJobVacancy = useCallback(async (id: string) => {
    const path = `jobVacancies/${id}`;
    try {
      await deleteDoc(doc(db, 'jobVacancies', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  }, []);

  const submitJobApplication = useCallback(
    async (payload: {
      vacancyId: string;
      fullName: string;
      email: string;
      telephone: string;
      coverMessage: string;
      resumeUrl: string;
    }): Promise<string> => {
      const targetVacancy = jobVacancies.find((v) => v.id === payload.vacancyId);
      if (!targetVacancy || !targetVacancy.published || targetVacancy.status !== 'open') {
        throw new Error('This position is no longer accepting applications.');
      }
      const todayIso = new Date().toISOString().slice(0, 10);
      if (targetVacancy.applicationDeadline && targetVacancy.applicationDeadline < todayIso) {
        throw new Error('The application deadline for this position has passed.');
      }

      const fullName = payload.fullName.trim().slice(0, 120);
      const email = payload.email.trim().toLowerCase().slice(0, 160);
      const telephone = payload.telephone.trim().slice(0, 40);
      const coverMessage = payload.coverMessage.trim().slice(0, 2500);

      if (fullName.length < 2) {
        throw new Error('Please enter your full name.');
      }
      if (!VALIDATION_LIMITS.EMAIL_REGEX.test(email)) {
        throw new Error('Please provide a valid email address.');
      }
      if (telephone.length < 5) {
        throw new Error('Please provide a valid telephone number.');
      }
      const resumeCheck = validateResumeHttpsUrl(payload.resumeUrl);
      if (!resumeCheck.valid) {
        throw new Error(resumeCheck.error || 'Please provide a valid HTTPS CV / resume link.');
      }

      const docId = generateSafeDocId('app');
      const path = `jobApplications/${docId}`;
      try {
        await setDoc(doc(db, 'jobApplications', docId), {
          vacancyId: targetVacancy.id,
          positionTitle: targetVacancy.title.trim().slice(0, 140),
          fullName,
          email,
          telephone,
          coverMessage,
          resumeUrl: resumeCheck.normalizedUrl,
          status: 'received',
          adminNotes: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return docId;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [jobVacancies]
  );

  const updateJobApplicationStatus = useCallback(
    async (id: string, status: ApplicationStatus, adminNotes: string) => {
      const path = `jobApplications/${id}`;
      try {
        await updateDoc(doc(db, 'jobApplications', id), {
          status,
          adminNotes: adminNotes.trim().slice(0, 2000),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    []
  );

  const deleteJobApplication = useCallback(async (id: string) => {
    const path = `jobApplications/${id}`;
    try {
      await deleteDoc(doc(db, 'jobApplications', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  }, []);

  const inviteStaffMember = useCallback(
    async (payload: {
      email: string;
      displayName: string;
      role: StaffRole;
      permissions: StaffPermissions;
    }) => {
      if (!user) {
        throw new Error('Authentication required.');
      }
      const normalizedEmail = payload.email.trim().toLowerCase().slice(0, 160);
      const displayName = payload.displayName.trim().slice(0, 120);
      const cleanPermissions = normalizeClientPermissions(payload.role, payload.permissions);

      const inviteViaFirestore = async () => {
        const existingSnap = await getDocs(
          query(
            collection(db, 'staffInvites'),
            where('email', '==', normalizedEmail),
            where('status', '==', 'active')
          )
        );
        const batch = writeBatch(db);
        for (const invDoc of existingSnap.docs) {
          batch.update(invDoc.ref, {
            status: 'revoked',
            revokedAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        const inviteId = generateSafeDocId('inv');
        const expiresAt = Timestamp.fromMillis(Date.now() + INVITE_TTL_MS);
        batch.set(doc(db, 'staffInvites', inviteId), {
          email: normalizedEmail,
          displayName,
          role: payload.role,
          permissions: cleanPermissions,
          status: 'active',
          invitedBy: user.email || user.uid,
          expiresAt,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
      };

      if (claimsStatus.iamBlockedReason && isPrimaryOwner) {
        await inviteViaFirestore();
        return;
      }

      try {
        await callStaffApi(user, '/api/staff/invite', {
          email: normalizedEmail,
          displayName,
          role: payload.role,
          permissions: cleanPermissions,
        });
      } catch (err) {
        if (
          err instanceof StaffApiError &&
          (err.status === 503 || err.code === 'ADMIN_IAM_REQUIRED') &&
          isPrimaryOwner
        ) {
          await inviteViaFirestore();
          return;
        }
        throw err;
      }
    },
    [user, callStaffApi, isPrimaryOwner, claimsStatus.iamBlockedReason]
  );

  const updateStaffInvite = useCallback(
    async (
      inviteId: string,
      updates: {
        displayName: string;
        role: StaffRole;
        permissions: StaffPermissions;
        status: Extract<StaffInviteStatus, 'active' | 'suspended' | 'revoked'>;
      }
    ) => {
      if (!user) {
        throw new Error('Authentication required.');
      }
      const displayName = updates.displayName.trim().slice(0, 120);
      const cleanPermissions = normalizeClientPermissions(updates.role, updates.permissions);

      const updateInviteViaFirestore = async () => {
        await updateDoc(doc(db, 'staffInvites', inviteId), {
          displayName,
          role: updates.role,
          permissions: cleanPermissions,
          status: updates.status,
          ...(updates.status === 'revoked' ? { revokedAt: serverTimestamp() } : {}),
          updatedAt: serverTimestamp(),
        });
      };

      if (claimsStatus.iamBlockedReason && isPrimaryOwner) {
        await updateInviteViaFirestore();
        return;
      }

      try {
        await callStaffApi(user, '/api/staff/invite/update', {
          inviteId,
          displayName,
          role: updates.role,
          permissions: cleanPermissions,
          status: updates.status,
        });
      } catch (err) {
        if (
          err instanceof StaffApiError &&
          (err.status === 503 || err.code === 'ADMIN_IAM_REQUIRED') &&
          isPrimaryOwner
        ) {
          await updateInviteViaFirestore();
          return;
        }
        throw err;
      }
    },
    [user, callStaffApi, isPrimaryOwner, claimsStatus.iamBlockedReason]
  );

  const deleteStaffInvite = useCallback(
    async (inviteId: string) => {
      if (!user) {
        throw new Error('Authentication required.');
      }
      if (claimsStatus.iamBlockedReason && isPrimaryOwner) {
        await deleteDoc(doc(db, 'staffInvites', inviteId));
        return;
      }
      try {
        await callStaffApi(user, '/api/staff/invite/delete', { inviteId });
      } catch (err) {
        if (
          err instanceof StaffApiError &&
          (err.status === 503 || err.code === 'ADMIN_IAM_REQUIRED') &&
          isPrimaryOwner
        ) {
          await deleteDoc(doc(db, 'staffInvites', inviteId));
          return;
        }
        throw err;
      }
    },
    [user, callStaffApi, isPrimaryOwner, claimsStatus.iamBlockedReason]
  );

  const updateStaffAccount = useCallback(
    async (
      uid: string,
      updates: {
        displayName: string;
        role: StaffRole;
        permissions: StaffPermissions;
        status: 'active' | 'suspended';
      }
    ) => {
      if (!user) {
        throw new Error('Authentication required.');
      }
      const displayName = updates.displayName.trim().slice(0, 120);
      const cleanPermissions = normalizeClientPermissions(updates.role, updates.permissions);

      const updateStaffViaFirestore = async () => {
        const staffRef = doc(db, 'staff', uid);
        const snap = await getDoc(staffRef);
        const currentVersion =
          snap.exists() && typeof snap.data()?.authVersion === 'number'
            ? snap.data()!.authVersion
            : 1;
        await updateDoc(staffRef, {
          displayName,
          role: updates.role,
          permissions: cleanPermissions,
          status: updates.status,
          authVersion: currentVersion + 1,
          updatedAt: serverTimestamp(),
        });
      };

      if (claimsStatus.iamBlockedReason && isPrimaryOwner) {
        await updateStaffViaFirestore();
        return;
      }

      try {
        await callStaffApi(user, '/api/staff/update', {
          uid,
          displayName,
          role: updates.role,
          permissions: cleanPermissions,
          status: updates.status,
        });
        if (uid === user.uid) {
          await user.getIdToken(true);
        }
      } catch (err) {
        if (
          err instanceof StaffApiError &&
          (err.status === 503 || err.code === 'ADMIN_IAM_REQUIRED') &&
          isPrimaryOwner
        ) {
          await updateStaffViaFirestore();
          return;
        }
        throw err;
      }
    },
    [user, callStaffApi, isPrimaryOwner, claimsStatus.iamBlockedReason]
  );

  const deleteStaffAccount = useCallback(
    async (uid: string) => {
      if (!user) {
        throw new Error('Authentication required.');
      }

      const deleteStaffViaFirestore = async () => {
        const staffRef = doc(db, 'staff', uid);
        const snap = await getDoc(staffRef);
        const staffData = snap.exists() ? (snap.data() as Partial<StaffAccount>) : undefined;
        const staffEmail =
          typeof staffData?.email === 'string' ? staffData.email.toLowerCase() : '';
        if (staffEmail === PRIMARY_OWNER_EMAIL) {
          throw new Error('The primary camp owner account cannot be deleted.');
        }

        const batch = writeBatch(db);
        const revokedIds = new Set<string>();

        if (staffData?.inviteId && typeof staffData.inviteId === 'string') {
          const linkedInvRef = doc(db, 'staffInvites', staffData.inviteId);
          const linkedInvSnap = await getDoc(linkedInvRef);
          if (linkedInvSnap.exists()) {
            const st = linkedInvSnap.data()?.status;
            if (st === 'active' || st === 'claimed' || st === 'suspended') {
              batch.update(linkedInvRef, {
                status: 'revoked',
                revokedAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
              revokedIds.add(linkedInvSnap.id);
            }
          }
        }

        if (staffEmail) {
          const invitesSnap = await getDocs(
            query(collection(db, 'staffInvites'), where('email', '==', staffEmail))
          );
          for (const invDoc of invitesSnap.docs) {
            if (revokedIds.has(invDoc.id)) continue;
            const st = invDoc.data()?.status;
            if (st === 'active' || st === 'claimed' || st === 'suspended') {
              batch.update(invDoc.ref, {
                status: 'revoked',
                revokedAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
              revokedIds.add(invDoc.id);
            }
          }
        }

        batch.delete(staffRef);
        await batch.commit();
      };

      if (claimsStatus.iamBlockedReason && isPrimaryOwner) {
        await deleteStaffViaFirestore();
        return;
      }

      try {
        await callStaffApi(user, '/api/staff/delete', { uid });
      } catch (err) {
        if (
          err instanceof StaffApiError &&
          (err.status === 503 || err.code === 'ADMIN_IAM_REQUIRED') &&
          isPrimaryOwner
        ) {
          await deleteStaffViaFirestore();
          return;
        }
        throw err;
      }
    },
    [user, callStaffApi, isPrimaryOwner, claimsStatus.iamBlockedReason]
  );

  const syncStaffClaims = useCallback(
    async (uid: string) => {
      if (!user) {
        throw new Error('Authentication required.');
      }
      try {
        await callStaffApi(user, '/api/staff/sync-claims', { uid });
        if (uid === user.uid) {
          await user.getIdToken(true);
          const tokenResult = await user.getIdTokenResult(false);
          setClaimsStatus(
            extractClaimsStatus(tokenResult.claims as Record<string, unknown>, null)
          );
        }
      } catch (err) {
        if (
          err instanceof StaffApiError &&
          (err.status === 503 || err.code === 'ADMIN_IAM_REQUIRED')
        ) {
          throw new Error(
            'Firestore security rules are actively enforcing this staff member’s role without Blaze IAM custom claims.'
          );
        }
        throw err;
      }
    },
    [user, callStaffApi]
  );

  const saveCampingRate = useCallback(
    async (
      item: Omit<CampingRateItem, 'id' | 'createdAt' | 'updatedAt'>,
      existingId?: string
    ): Promise<string> => {
      const docId = existingId || generateSafeDocId('camp');
      const path = `campingRates/${docId}`;
      const cleanName = item.name.trim().slice(0, 140);
      if (cleanName.length < 2) {
        throw new Error('Camping option name must be at least 2 characters.');
      }
      const sanitizedRate =
        typeof item.nightlyRate === 'number' &&
        Number.isFinite(item.nightlyRate) &&
        item.nightlyRate >= 0
          ? Math.min(10000000, Math.round(item.nightlyRate * 100) / 100)
          : null;
      const payload = {
        name: cleanName,
        included: (item.included || '').trim().slice(0, 1000),
        rateDisplay: (item.rateDisplay || '').trim().slice(0, 120),
        nightlyRate: sanitizedRate,
        currency: (item.currency || 'USD').trim().slice(0, 12) || 'USD',
        notes: (item.notes || '').trim().slice(0, 500),
        published: Boolean(item.published),
        sortOrder: Math.max(0, Math.min(1000, Math.floor(item.sortOrder || 0))),
      };
      try {
        if (existingId) {
          await updateDoc(doc(db, 'campingRates', docId), {
            ...payload,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(doc(db, 'campingRates', docId), {
            ...payload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        return docId;
      } catch (err) {
        handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
      }
    },
    []
  );

  const deleteCampingRate = useCallback(async (id: string) => {
    const path = `campingRates/${id}`;
    try {
      await deleteDoc(doc(db, 'campingRates', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  }, []);

  const saveSafariPackage = useCallback(
    async (
      item: Omit<SafariPackageItem, 'id' | 'createdAt' | 'updatedAt'>,
      existingId?: string
    ): Promise<string> => {
      const docId = existingId || generateSafeDocId('pkg');
      const path = `safariPackages/${docId}`;
      const cleanName = item.name.trim().slice(0, 140);
      const cleanDuration = item.duration.trim().slice(0, 80);
      if (cleanName.length < 2) {
        throw new Error('Safari package name must be at least 2 characters.');
      }
      if (!cleanDuration) {
        throw new Error('Safari package duration is required.');
      }
      const sanitizedRate =
        typeof item.packageRate === 'number' &&
        Number.isFinite(item.packageRate) &&
        item.packageRate >= 0
          ? Math.min(10000000, Math.round(item.packageRate * 100) / 100)
          : null;
      const payload = {
        name: cleanName,
        duration: cleanDuration,
        inclusions: (item.inclusions || '').trim().slice(0, 1500),
        rateDisplay: (item.rateDisplay || '').trim().slice(0, 120),
        packageRate: sanitizedRate,
        currency: (item.currency || 'USD').trim().slice(0, 12) || 'USD',
        notes: (item.notes || '').trim().slice(0, 500),
        published: Boolean(item.published),
        sortOrder: Math.max(0, Math.min(1000, Math.floor(item.sortOrder || 0))),
      };
      try {
        if (existingId) {
          await updateDoc(doc(db, 'safariPackages', docId), {
            ...payload,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(doc(db, 'safariPackages', docId), {
            ...payload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        return docId;
      } catch (err) {
        handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
      }
    },
    []
  );

  const deleteSafariPackage = useCallback(async (id: string) => {
    const path = `safariPackages/${id}`;
    try {
      await deleteDoc(doc(db, 'safariPackages', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  }, []);

  const fetchPartnerWebsiteMetadata = useCallback(
    async (websiteUrl: string) => {
      if (!user) {
        throw new Error('Authentication required.');
      }
      return callStaffApi<{
        websiteUrl: string;
        companyName: string;
        logoUrl: string;
        previewImageUrl: string;
        fetchStatus: 'fetched' | 'fallback';
        warning?: string;
      }>(user, '/api/admin/partners/fetch-metadata', { websiteUrl });
    },
    [user, callStaffApi]
  );

  const saveTravelPartner = useCallback(
    async (
      item: Omit<TravelPartnerItem, 'id' | 'createdAt' | 'updatedAt'>,
      existingId?: string
    ): Promise<string> => {
      const docId = existingId || generateSafeDocId('partner');
      const path = `travelPartners/${docId}`;
      const cleanName = item.companyName.trim().slice(0, 140);
      if (cleanName.length < 2) {
        throw new Error('Partner company name must be at least 2 characters.');
      }
      const safeWebsiteUrl = sanitizeHttpsLink(item.websiteUrl);
      if (!safeWebsiteUrl || safeWebsiteUrl.length < 10) {
        throw new Error('Partner website URL must be a valid https:// address.');
      }
      const rawLogo = (item.logoUrl || '').trim();
      const safeLogoUrl = rawLogo ? sanitizeHttpsLink(rawLogo) : '';
      if (rawLogo && !safeLogoUrl) {
        throw new Error('Partner logo URL must be a valid https:// URL.');
      }
      const rawPreview = (item.previewImageUrl || '').trim();
      const safePreviewUrl = rawPreview ? sanitizeHttpsLink(rawPreview) : '';
      if (rawPreview && !safePreviewUrl) {
        throw new Error('Partner preview image URL must be a valid https:// URL.');
      }
      const payload = {
        companyName: cleanName,
        websiteUrl: safeWebsiteUrl,
        logoUrl: safeLogoUrl,
        previewImageUrl: safePreviewUrl,
        fetchStatus:
          item.fetchStatus === 'fetched' ||
          item.fetchStatus === 'fallback' ||
          item.fetchStatus === 'manual'
            ? item.fetchStatus
            : 'manual',
        published: Boolean(item.published),
        sortOrder: Math.max(0, Math.min(1000, Math.floor(item.sortOrder || 0))),
      };
      try {
        if (existingId) {
          await updateDoc(doc(db, 'travelPartners', docId), {
            ...payload,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(doc(db, 'travelPartners', docId), {
            ...payload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        return docId;
      } catch (err) {
        handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
      }
    },
    []
  );

  const deleteTravelPartner = useCallback(async (id: string) => {
    const path = `travelPartners/${id}`;
    try {
      await deleteDoc(doc(db, 'travelPartners', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  }, []);

  const wildlife = useMemo(() => {
    if (hasDbWildlife) return wildlifeFromDb;
    return DEFAULT_SPECIAL_WILDLIFE;
  }, [hasDbWildlife, wildlifeFromDb]);

  const gallery = useMemo(() => {
    if (hasDbGallery) return galleryFromDb;
    return DEFAULT_GALLERY_ITEMS;
  }, [hasDbGallery, galleryFromDb]);

  const value: CampDataContextValue = {
    user,
    authReady,
    authLoading,
    authError,
    staffAccount,
    claimsStatus,
    isPrimaryOwner,
    isOwner,
    isActiveStaff,
    canManageContent,
    canManageMedia,
    canManageBookings,
    canManageSeo,
    signInWithGoogle,
    signOutUser,
    refreshSessionClaims,
    hero,
    welcome,
    whoWeAre,
    whyStay,
    about,
    dining,
    ourCamp,
    location,
    contact,
    navigation,
    footer,
    pageCopy,
    seo,
    liveSections,
    draftSections,
    draftSectionKeys,
    previewMode,
    setPreviewMode,
    siteSectionsPublished,
    wildlife,
    hasDbWildlife,
    accommodations,
    campingRates,
    safariPackages,
    travelPartners,
    experiences,
    gallery,
    enquiries,
    reviews,
    reviewSyncLogs,
    communityPosts,
    communityPostsLoaded,
    communityPostsError,
    jobVacancies,
    jobVacanciesLoaded,
    jobVacanciesError,
    retryJobVacancies,
    jobApplications,
    staffInvites,
    staffAccounts,
    dataLoaded,
    saveSiteSection,
    saveSiteDraft,
    discardSiteDraft,
    publishSiteDraft,
    publishAllDrafts,
    saveWildlifeItem,
    deleteWildlifeItem,
    saveAccommodation,
    deleteAccommodation,
    saveCampingRate,
    deleteCampingRate,
    saveSafariPackage,
    deleteSafariPackage,
    fetchPartnerWebsiteMetadata,
    saveTravelPartner,
    deleteTravelPartner,
    saveExperience,
    deleteExperience,
    saveGalleryItem,
    deleteGalleryItem,
    isMediaUrlReferenced,
    submitEnquiry,
    updateEnquiry,
    deleteEnquiry,
    submitGuestReview,
    importReviewsBatch,
    moderateReview,
    deleteReview,
    saveCommunityPost,
    deleteCommunityPost,
    saveJobVacancy,
    deleteJobVacancy,
    submitJobApplication,
    updateJobApplicationStatus,
    deleteJobApplication,
    inviteStaffMember,
    updateStaffInvite,
    deleteStaffInvite,
    updateStaffAccount,
    deleteStaffAccount,
    syncStaffClaims,
  };

  return <CampDataContext.Provider value={value}>{children}</CampDataContext.Provider>;
};

export function useCampData() {
  const ctx = useContext(CampDataContext);
  if (!ctx) {
    throw new Error('useCampData must be used within a CampDataProvider');
  }
  return ctx;
}
