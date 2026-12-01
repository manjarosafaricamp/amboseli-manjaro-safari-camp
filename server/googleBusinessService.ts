import crypto from 'node:crypto';
import { adminAuth, adminDb, isAdminIamOrCredentialError } from './firebaseAdmin.ts';
import {
  AuthorizationError,
  PRIMARY_OWNER_EMAIL,
  type StaffAccountRecord,
  type VerifiedCaller,
  verifyBearerToken,
} from './staffAuthService.ts';

export const GBP_OAUTH_SCOPE = 'https://www.googleapis.com/auth/business.manage';
const GOOGLE_AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
const GBP_ACCOUNTS_ENDPOINT = 'https://mybusinessaccountmanagement.googleapis.com/v1/accounts';
const GBP_BUSINESS_INFO_BASE = 'https://mybusinessbusinessinformation.googleapis.com/v1';
const GBP_REVIEWS_V4_BASE = 'https://mybusiness.googleapis.com/v4';

const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;
const LOCATION_NAME_REGEX = /^accounts\/[a-zA-Z0-9_-]+\/locations\/[a-zA-Z0-9_-]+$/;
const ACCOUNT_NAME_REGEX = /^accounts\/[a-zA-Z0-9_-]+$/;

export interface GbpOAuthStateEntry {
  uid: string;
  email: string;
  redirectUri: string;
  origin: string;
  createdAt: number;
}

export interface GbpTokenRecord {
  uid: string;
  email: string;
  accessToken: string;
  refreshToken?: string;
  expiresAt: number;
  scope: string;
  connectedAt: string;
  selectedLocationName?: string;
  selectedLocationTitle?: string;
}

export interface GbpLocationSummary {
  name: string;
  title: string;
  accountName: string;
  accountDisplayName: string;
  storeCode?: string;
  mapsUri?: string;
}

export interface NormalizedGbpReview {
  externalReviewId: string;
  reviewerName: string;
  rating: number;
  originalReviewText: string;
  originalDate: string;
  originalUrl: string;
  replyText: string;
  replyDate: string;
}

export interface GbpSyncResponse {
  locationName: string;
  locationTitle: string;
  googleAverageRating: number | null;
  googleTotalReviewCount: number | null;
  reviews: NormalizedGbpReview[];
  fetchedAt: string;
}

export interface GbpServiceDeps {
  auth?: Pick<typeof adminAuth, 'verifyIdToken'>;
  db?: typeof adminDb;
  fetchImpl?: typeof fetch;
  clientId?: string;
  clientSecret?: string;
}

const oauthStates = new Map<string, GbpOAuthStateEntry>();
const serverTokenStore = new Map<string, GbpTokenRecord>();

export function clearGbpTestStores(): void {
  oauthStates.clear();
  serverTokenStore.clear();
}

export function getGbpOAuthConfig(deps?: GbpServiceDeps): {
  configured: boolean;
  clientId: string;
  clientSecret: string;
} {
  const clientId = (deps?.clientId ?? process.env.GOOGLE_GBP_CLIENT_ID ?? '').trim();
  const clientSecret = (deps?.clientSecret ?? process.env.GOOGLE_GBP_CLIENT_SECRET ?? '').trim();
  return {
    configured: Boolean(clientId && clientSecret),
    clientId,
    clientSecret,
  };
}

export async function verifyGbpAdminCaller(
  authorizationHeader: string | undefined,
  deps?: GbpServiceDeps
): Promise<VerifiedCaller> {
  const caller = await verifyBearerToken(authorizationHeader, deps?.auth ?? adminAuth);
  if (caller.email === PRIMARY_OWNER_EMAIL) {
    return caller;
  }

  const dbRef = deps?.db ?? adminDb;
  try {
    const snap = await dbRef.collection('staff').doc(caller.uid).get();
    if (snap.exists) {
      const record = snap.data() as StaffAccountRecord;
      if (
        record.status === 'active' &&
        (record.role === 'OWNER' ||
          (record.role !== 'GALLERY_MANAGER' && record.permissions?.canEditContent === true))
      ) {
        return caller;
      }
    }
  } catch (err) {
    if (isAdminIamOrCredentialError(err)) {
      const claims = caller.tokenClaims;
      if (
        claims.campStatus === 'active' &&
        (claims.campRole === 'OWNER' ||
          (claims.campRole !== 'GALLERY_MANAGER' && claims.canEditContent === true))
      ) {
        return caller;
      }
      // On Spark tier where Admin SDK IAM cannot read /staff/{uid}, require primary owner
      throw new AuthorizationError(
        403,
        'GBP_ADMIN_REQUIRED',
        'Only the verified camp owner or an authorised content administrator may connect Google Business Profile.'
      );
    }
    throw err;
  }

  throw new AuthorizationError(
    403,
    'GBP_ADMIN_REQUIRED',
    'Only the verified camp owner or an authorised content administrator may manage Google Business Profile reviews.'
  );
}

function pruneExpiredStates(): void {
  const now = Date.now();
  for (const [key, value] of oauthStates.entries()) {
    if (now - value.createdAt > OAUTH_STATE_TTL_MS) {
      oauthStates.delete(key);
    }
  }
}

export function createGbpAuthUrl(
  caller: VerifiedCaller,
  origin: string,
  deps?: GbpServiceDeps
): { authUrl: string; redirectUri: string } {
  const cfg = getGbpOAuthConfig(deps);
  if (!cfg.configured) {
    throw new AuthorizationError(
      503,
      'GBP_NOT_CONFIGURED',
      'Google Business Profile OAuth credentials (GOOGLE_GBP_CLIENT_ID and GOOGLE_GBP_CLIENT_SECRET) are not configured on the server.'
    );
  }

  pruneExpiredStates();
  const cleanOrigin = origin.replace(/\/+$/, '');
  const redirectUri = `${cleanOrigin}/auth/google-gbp/callback`;
  const state = crypto.randomBytes(24).toString('hex');

  oauthStates.set(state, {
    uid: caller.uid,
    email: caller.email,
    redirectUri,
    origin: cleanOrigin,
    createdAt: Date.now(),
  });

  const params = new URLSearchParams({
    client_id: cfg.clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: GBP_OAUTH_SCOPE,
    access_type: 'offline',
    include_granted_scopes: 'true',
    prompt: 'consent',
    state,
  });

  return {
    authUrl: `${GOOGLE_AUTH_ENDPOINT}?${params.toString()}`,
    redirectUri,
  };
}

export async function handleGbpOAuthCallback(
  code: string,
  state: string,
  deps?: GbpServiceDeps
): Promise<{ uid: string; email: string; origin: string }> {
  const cfg = getGbpOAuthConfig(deps);
  if (!cfg.configured) {
    throw new AuthorizationError(
      503,
      'GBP_NOT_CONFIGURED',
      'Google Business Profile OAuth credentials are not configured on this server.'
    );
  }

  pruneExpiredStates();
  const stateEntry = oauthStates.get(state);
  if (!stateEntry) {
    throw new AuthorizationError(
      400,
      'GBP_INVALID_STATE',
      'The Google authorization state expired or is invalid. Please start the connection again.'
    );
  }
  oauthStates.delete(state);

  const fetchImpl = deps?.fetchImpl ?? fetch;
  const form = new URLSearchParams({
    code,
    client_id: cfg.clientId,
    client_secret: cfg.clientSecret,
    redirect_uri: stateEntry.redirectUri,
    grant_type: 'authorization_code',
  });

  const tokenResp = await fetchImpl(GOOGLE_TOKEN_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form.toString(),
  });

  const tokenJson = (await tokenResp.json().catch(() => ({}))) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    scope?: string;
    error?: string;
    error_description?: string;
  };

  if (!tokenResp.ok || !tokenJson.access_token) {
    throw new AuthorizationError(
      401,
      'GBP_TOKEN_EXCHANGE_FAILED',
      tokenJson.error_description ||
        tokenJson.error ||
        'Google rejected the authorization code exchange.'
    );
  }

  const prev = serverTokenStore.get(stateEntry.uid);
  const expiresInSec =
    typeof tokenJson.expires_in === 'number' && Number.isFinite(tokenJson.expires_in)
      ? tokenJson.expires_in
      : 3600;

  serverTokenStore.set(stateEntry.uid, {
    uid: stateEntry.uid,
    email: stateEntry.email,
    accessToken: tokenJson.access_token,
    refreshToken: tokenJson.refresh_token || prev?.refreshToken,
    expiresAt: Date.now() + expiresInSec * 1000,
    scope: tokenJson.scope || GBP_OAUTH_SCOPE,
    connectedAt: new Date().toISOString(),
    selectedLocationName: prev?.selectedLocationName,
    selectedLocationTitle: prev?.selectedLocationTitle,
  });

  return {
    uid: stateEntry.uid,
    email: stateEntry.email,
    origin: stateEntry.origin,
  };
}

export function getGbpConnectionStatus(
  uid: string,
  origin: string,
  deps?: GbpServiceDeps
): {
  configured: boolean;
  connected: boolean;
  connectedEmail: string | null;
  connectedAt: string | null;
  selectedLocationName: string | null;
  selectedLocationTitle: string | null;
  callbackUrl: string;
} {
  const cfg = getGbpOAuthConfig(deps);
  const cleanOrigin = origin.replace(/\/+$/, '');
  const record = serverTokenStore.get(uid);
  const hasUsableToken = Boolean(
    record && (record.accessToken || record.refreshToken)
  );

  return {
    configured: cfg.configured,
    connected: cfg.configured && hasUsableToken,
    connectedEmail: hasUsableToken ? record!.email : null,
    connectedAt: hasUsableToken ? record!.connectedAt : null,
    selectedLocationName: hasUsableToken ? record!.selectedLocationName ?? null : null,
    selectedLocationTitle: hasUsableToken ? record!.selectedLocationTitle ?? null : null,
    callbackUrl: `${cleanOrigin}/auth/google-gbp/callback`,
  };
}

export function disconnectGbpAccount(uid: string): void {
  serverTokenStore.delete(uid);
}

async function getValidGbpAccessToken(
  uid: string,
  deps?: GbpServiceDeps
): Promise<string> {
  const record = serverTokenStore.get(uid);
  if (!record) {
    throw new AuthorizationError(
      401,
      'GBP_DISCONNECTED',
      'Google Business Profile is not connected. Authorize your Google account first.'
    );
  }

  if (record.accessToken && record.expiresAt > Date.now() + 60_000) {
    return record.accessToken;
  }

  if (!record.refreshToken) {
    serverTokenStore.delete(uid);
    throw new AuthorizationError(
      401,
      'GBP_SESSION_EXPIRED',
      'Google Business Profile authorization expired. Please reconnect your Google account.'
    );
  }

  const cfg = getGbpOAuthConfig(deps);
  if (!cfg.configured) {
    throw new AuthorizationError(
      503,
      'GBP_NOT_CONFIGURED',
      'Google Business Profile OAuth credentials are missing on the server.'
    );
  }

  const fetchImpl = deps?.fetchImpl ?? fetch;
  const form = new URLSearchParams({
    client_id: cfg.clientId,
    client_secret: cfg.clientSecret,
    refresh_token: record.refreshToken,
    grant_type: 'refresh_token',
  });

  const resp = await fetchImpl(GOOGLE_TOKEN_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form.toString(),
  });
  const json = (await resp.json().catch(() => ({}))) as {
    access_token?: string;
    expires_in?: number;
    error_description?: string;
  };

  if (!resp.ok || !json.access_token) {
    serverTokenStore.delete(uid);
    throw new AuthorizationError(
      401,
      'GBP_TOKEN_REFRESH_FAILED',
      json.error_description || 'Google authorization could not be refreshed. Please reconnect.'
    );
  }

  record.accessToken = json.access_token;
  record.expiresAt = Date.now() + (json.expires_in || 3600) * 1000;
  return record.accessToken;
}

function mapGoogleApiError(status: number, body: Record<string, unknown>, context: string): never {
  const errObj = (body.error as { message?: string; status?: string } | undefined) || {};
  const detail = errObj.message || '';

  if (status === 401) {
    throw new AuthorizationError(
      401,
      'GBP_UNAUTHORIZED',
      detail || 'Google Business Profile authorization expired or was revoked. Reconnect your account.'
    );
  }
  if (status === 403) {
    throw new AuthorizationError(
      403,
      'GBP_API_FORBIDDEN',
      detail ||
        `Google Business Profile API access is not authorised for ${context}. Ensure the Google Business Profile APIs are enabled and approved on this Google Cloud project, or import reviews via CSV/manual capture.`
    );
  }
  if (status === 404) {
    throw new AuthorizationError(
      404,
      'GBP_LOCATION_NOT_FOUND',
      detail || 'Selected Google Business Profile account or location was not found.'
    );
  }
  if (status === 429) {
    throw new AuthorizationError(
      429,
      'GBP_QUOTA_EXCEEDED',
      'Google Business Profile API rate limit reached. Please try again in a few minutes.'
    );
  }
  throw new AuthorizationError(
    502,
    'GBP_UPSTREAM_ERROR',
    detail || `Google Business Profile returned HTTP ${status} for ${context}.`
  );
}

export async function listGbpLocations(
  uid: string,
  deps?: GbpServiceDeps
): Promise<GbpLocationSummary[]> {
  const accessToken = await getValidGbpAccessToken(uid, deps);
  const fetchImpl = deps?.fetchImpl ?? fetch;

  const accResp = await fetchImpl(GBP_ACCOUNTS_ENDPOINT, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const accJson = (await accResp.json().catch(() => ({}))) as Record<string, unknown> & {
    accounts?: Array<{ name?: string; accountName?: string }>;
  };

  if (!accResp.ok) {
    if (accResp.status === 401) serverTokenStore.delete(uid);
    mapGoogleApiError(accResp.status, accJson, 'listing Google Business accounts');
  }

  const accounts = Array.isArray(accJson.accounts) ? accJson.accounts : [];
  const locations: GbpLocationSummary[] = [];

  for (const account of accounts) {
    const accountName = typeof account.name === 'string' ? account.name.trim() : '';
    if (!ACCOUNT_NAME_REGEX.test(accountName)) continue;

    const locUrl = `${GBP_BUSINESS_INFO_BASE}/${accountName}/locations?readMask=name,title,storeCode,metadata&pageSize=100`;
    const locResp = await fetchImpl(locUrl, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const locJson = (await locResp.json().catch(() => ({}))) as Record<string, unknown> & {
      locations?: Array<{
        name?: string;
        title?: string;
        storeCode?: string;
        metadata?: { mapsUri?: string; newReviewUri?: string };
      }>;
    };

    if (!locResp.ok) {
      if (locResp.status === 401) serverTokenStore.delete(uid);
      mapGoogleApiError(locResp.status, locJson, `listing locations for ${accountName}`);
    }

    const items = Array.isArray(locJson.locations) ? locJson.locations : [];
    for (const loc of items) {
      const rawLocName = typeof loc.name === 'string' ? loc.name.trim() : '';
      const fullLocationName = rawLocName.startsWith('accounts/')
        ? rawLocName
        : `${accountName}/${rawLocName}`;
      if (!LOCATION_NAME_REGEX.test(fullLocationName)) continue;

      locations.push({
        name: fullLocationName,
        title: (loc.title || 'Google Business Location').trim(),
        accountName,
        accountDisplayName: (account.accountName || accountName).trim(),
        storeCode: loc.storeCode,
        mapsUri: loc.metadata?.mapsUri || loc.metadata?.newReviewUri,
      });
    }
  }

  return locations;
}

export function mapGoogleStarRating(starRating: unknown): number {
  switch (String(starRating || '').toUpperCase()) {
    case 'ONE':
      return 1;
    case 'TWO':
      return 2;
    case 'THREE':
      return 3;
    case 'FOUR':
      return 4;
    case 'FIVE':
      return 5;
    default: {
      const n = Number(starRating);
      if (Number.isInteger(n) && n >= 1 && n <= 5) return n;
      return 5;
    }
  }
}

export function normalizeGoogleDateString(isoInput: unknown): string {
  if (typeof isoInput !== 'string' || !isoInput.trim()) {
    return new Date().toISOString().slice(0, 10);
  }
  const match = isoInput.trim().match(/^(\d{4}-\d{2}-\d{2})/);
  if (match) return match[1];
  const parsed = new Date(isoInput);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10);
  }
  return new Date().toISOString().slice(0, 10);
}

export async function fetchGbpLocationReviews(
  uid: string,
  locationName: string,
  locationTitle = '',
  locationMapsUri = '',
  deps?: GbpServiceDeps
): Promise<GbpSyncResponse> {
  const cleanLocationName = locationName.trim();
  if (!LOCATION_NAME_REGEX.test(cleanLocationName)) {
    throw new AuthorizationError(
      400,
      'GBP_INVALID_LOCATION',
      'A valid Google Business Profile location path (accounts/.../locations/...) is required.'
    );
  }

  const accessToken = await getValidGbpAccessToken(uid, deps);
  const fetchImpl = deps?.fetchImpl ?? fetch;

  const collected: NormalizedGbpReview[] = [];
  let pageToken = '';
  let pageCount = 0;
  let googleAverageRating: number | null = null;
  let googleTotalReviewCount: number | null = null;

  do {
    const queryParams = new URLSearchParams({ pageSize: '50' });
    if (pageToken) queryParams.set('pageToken', pageToken);
    const url = `${GBP_REVIEWS_V4_BASE}/${cleanLocationName}/reviews?${queryParams.toString()}`;

    const resp = await fetchImpl(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const json = (await resp.json().catch(() => ({}))) as Record<string, unknown> & {
      reviews?: Array<{
        name?: string;
        reviewId?: string;
        reviewer?: { displayName?: string; isAnonymous?: boolean };
        starRating?: string;
        comment?: string;
        createTime?: string;
        updateTime?: string;
        reviewReply?: { comment?: string; updateTime?: string };
      }>;
      averageRating?: number;
      totalReviewCount?: number;
      nextPageToken?: string;
    };

    if (!resp.ok) {
      if (resp.status === 401) serverTokenStore.delete(uid);
      mapGoogleApiError(resp.status, json, `fetching reviews for ${cleanLocationName}`);
    }

    if (typeof json.averageRating === 'number' && Number.isFinite(json.averageRating)) {
      googleAverageRating = json.averageRating;
    }
    if (typeof json.totalReviewCount === 'number' && Number.isFinite(json.totalReviewCount)) {
      googleTotalReviewCount = json.totalReviewCount;
    }

    const pageReviews = Array.isArray(json.reviews) ? json.reviews : [];
    for (const item of pageReviews) {
      const reviewId =
        (typeof item.reviewId === 'string' && item.reviewId.trim()) ||
        (typeof item.name === 'string' && item.name.split('/').pop()?.trim()) ||
        '';
      if (!reviewId) continue;

      const reviewerName =
        item.reviewer?.isAnonymous || !item.reviewer?.displayName?.trim()
          ? 'Google Guest'
          : item.reviewer.displayName.trim().slice(0, 120);

      const originalReviewText =
        typeof item.comment === 'string' && item.comment.trim()
          ? item.comment.trim().slice(0, 3000)
          : `${mapGoogleStarRating(item.starRating)}-star rating on Google Business Profile`;

      const originalDate = normalizeGoogleDateString(item.createTime || item.updateTime);
      const replyText = typeof item.reviewReply?.comment === 'string'
        ? item.reviewReply.comment.trim().slice(0, 2000)
        : '';
      const replyDate = item.reviewReply?.updateTime
        ? normalizeGoogleDateString(item.reviewReply.updateTime)
        : '';

      collected.push({
        externalReviewId: reviewId.slice(0, 160),
        reviewerName,
        rating: mapGoogleStarRating(item.starRating),
        originalReviewText,
        originalDate,
        originalUrl: locationMapsUri && locationMapsUri.startsWith('https://')
          ? locationMapsUri
          : '',
        replyText,
        replyDate,
      });
    }

    pageToken = typeof json.nextPageToken === 'string' ? json.nextPageToken : '';
    pageCount += 1;
  } while (pageToken && pageCount < 20);

  const tokenRec = serverTokenStore.get(uid);
  if (tokenRec) {
    tokenRec.selectedLocationName = cleanLocationName;
    if (locationTitle) tokenRec.selectedLocationTitle = locationTitle;
  }

  return {
    locationName: cleanLocationName,
    locationTitle: locationTitle || cleanLocationName,
    googleAverageRating,
    googleTotalReviewCount,
    reviews: collected,
    fetchedAt: new Date().toISOString(),
  };
}
