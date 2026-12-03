export const FIREBASE_PROJECT_ID = 'gen-lang-client-0721066724';
export const FIRESTORE_DATABASE_ID = 'ai-studio-edf25764-5d8a-419e-9485-7089e36984c2';
export const PRIMARY_OWNER_EMAIL = 'manjarowildlife@gmail.com';
export const GOOGLE_SECURETOKEN_JWKS_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';

export interface EdgeStaffPermissions {
  canEditContent: boolean;
  canManageMedia: boolean;
  canManageBookings: boolean;
  canManageSeo: boolean;
  canManageStaff: boolean;
}

export interface EdgeStaffRecord {
  uid: string;
  email: string;
  displayName?: string;
  role: 'OWNER' | 'WEBSITE_ADMIN' | 'BOOKING_MANAGER' | 'GALLERY_MANAGER';
  permissions: EdgeStaffPermissions;
  status: 'active' | 'suspended';
  inviteId?: string;
  authVersion?: number;
}

export interface EdgeVerifiedCaller {
  uid: string;
  email: string;
  emailVerified: boolean;
  name?: string;
  rawToken: string;
  tokenClaims: Record<string, unknown>;
}

export interface EdgeAuthDeps {
  projectId?: string;
  databaseId?: string;
  fetchImpl?: typeof fetch;
  nowSec?: () => number;
}

export class EdgeHttpError extends Error {
  statusCode: number;
  code: string;

  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.name = 'EdgeHttpError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

interface GoogleJwk extends JsonWebKey {
  kid?: string;
  alg?: string;
  use?: string;
  kty?: string;
}

let cachedJwks: { keys: Map<string, CryptoKey>; expiresAtMs: number; jwksUrl: string } | null = null;

export function clearEdgeJwksCache(): void {
  cachedJwks = null;
}

export function isValidFirestoreId(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length >= 1 &&
    value.length <= 128 &&
    /^[a-zA-Z0-9_-]+$/.test(value)
  );
}

function base64UrlToUint8Array(input: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]+$/.test(input)) {
    throw new EdgeHttpError(401, 'INVALID_TOKEN', 'Authentication token encoding is invalid.');
  }
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const paddingLength = (4 - (normalized.length % 4)) % 4;
  const padded = normalized + '='.repeat(paddingLength);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function decodeBase64UrlJson(segment: string): Record<string, unknown> {
  const bytes = base64UrlToUint8Array(segment);
  const text = new TextDecoder().decode(bytes);
  const parsed = JSON.parse(text) as unknown;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new EdgeHttpError(401, 'INVALID_TOKEN', 'Authentication token payload is invalid.');
  }
  return parsed as Record<string, unknown>;
}

function parseMaxAgeSeconds(cacheControl: string | null): number {
  if (!cacheControl) return 300;
  const match = cacheControl.match(/max-age\s*=\s*(\d+)/i);
  if (!match) return 300;
  const seconds = Number(match[1]);
  if (!Number.isFinite(seconds)) return 300;
  return Math.max(60, Math.min(21600, Math.floor(seconds)));
}

async function getSigningKeyForKid(
  kid: string,
  fetchImpl: typeof fetch,
  forceRefresh = false
): Promise<CryptoKey | null> {
  const nowMs = Date.now();
  if (
    !forceRefresh &&
    cachedJwks &&
    cachedJwks.jwksUrl === GOOGLE_SECURETOKEN_JWKS_URL &&
    nowMs < cachedJwks.expiresAtMs
  ) {
    const existing = cachedJwks.keys.get(kid);
    if (existing) return existing;
  }

  const resp = await fetchImpl(GOOGLE_SECURETOKEN_JWKS_URL, {
    headers: { Accept: 'application/json' },
  });
  if (!resp.ok) {
    throw new EdgeHttpError(
      503,
      'AUTH_CERTS_UNAVAILABLE',
      'Unable to retrieve Google signing keys to verify authentication token.'
    );
  }

  const body = (await resp.json().catch(() => null)) as { keys?: GoogleJwk[] } | null;
  if (!body || !Array.isArray(body.keys)) {
    throw new EdgeHttpError(
      503,
      'AUTH_CERTS_UNAVAILABLE',
      'Google signing key response was malformed.'
    );
  }

  const maxAgeSec = parseMaxAgeSeconds(resp.headers.get('cache-control'));
  const keyMap = new Map<string, CryptoKey>();

  for (const jwk of body.keys) {
    if (!jwk || !jwk.kid || jwk.kty !== 'RSA') continue;
    try {
      const imported = await crypto.subtle.importKey(
        'jwk',
        jwk,
        { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
        false,
        ['verify']
      );
      keyMap.set(jwk.kid, imported);
    } catch {
      // Skip unsupported JWK entries cleanly
    }
  }

  cachedJwks = {
    keys: keyMap,
    expiresAtMs: nowMs + maxAgeSec * 1000,
    jwksUrl: GOOGLE_SECURETOKEN_JWKS_URL,
  };

  return keyMap.get(kid) ?? null;
}

export async function verifyFirebaseIdTokenEdge(
  authorizationHeader: string | null | undefined,
  deps?: EdgeAuthDeps
): Promise<EdgeVerifiedCaller> {
  if (!authorizationHeader || !authorizationHeader.startsWith('Bearer ')) {
    throw new EdgeHttpError(401, 'MISSING_TOKEN', 'Missing Bearer authorization token.');
  }
  const rawToken = authorizationHeader.slice('Bearer '.length).trim();
  if (!rawToken) {
    throw new EdgeHttpError(401, 'MISSING_TOKEN', 'Empty Bearer authorization token.');
  }

  const parts = rawToken.split('.');
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
    throw new EdgeHttpError(401, 'INVALID_TOKEN', 'Authentication token is invalid.');
  }

  let header: Record<string, unknown>;
  let payload: Record<string, unknown>;
  let signatureBytes: Uint8Array;
  try {
    header = decodeBase64UrlJson(parts[0]);
    payload = decodeBase64UrlJson(parts[1]);
    signatureBytes = base64UrlToUint8Array(parts[2]);
  } catch (err) {
    if (err instanceof EdgeHttpError) throw err;
    throw new EdgeHttpError(401, 'INVALID_TOKEN', 'Authentication token is malformed.');
  }

  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid.trim()) {
    throw new EdgeHttpError(401, 'INVALID_TOKEN', 'Authentication token algorithm or key ID is invalid.');
  }

  const projectId = deps?.projectId || FIREBASE_PROJECT_ID;
  const nowSec = deps?.nowSec ? deps.nowSec() : Math.floor(Date.now() / 1000);

  const exp = typeof payload.exp === 'number' ? payload.exp : Number.NaN;
  const iat = typeof payload.iat === 'number' ? payload.iat : Number.NaN;
  const authTime = typeof payload.auth_time === 'number' ? payload.auth_time : Number.NaN;
  const sub = typeof payload.sub === 'string' ? payload.sub : '';
  const aud = typeof payload.aud === 'string' ? payload.aud : '';
  const iss = typeof payload.iss === 'string' ? payload.iss : '';

  if (aud !== projectId || iss !== `https://securetoken.google.com/${projectId}`) {
    throw new EdgeHttpError(401, 'INVALID_TOKEN', 'Authentication token issuer or audience is invalid.');
  }
  if (!isValidFirestoreId(sub)) {
    throw new EdgeHttpError(401, 'INVALID_TOKEN', 'Authentication token subject is invalid.');
  }
  if (!Number.isFinite(exp) || exp <= nowSec) {
    throw new EdgeHttpError(401, 'TOKEN_EXPIRED', 'Authentication token expired. Refresh and retry.');
  }
  if (!Number.isFinite(iat) || iat > nowSec + 300) {
    throw new EdgeHttpError(401, 'INVALID_TOKEN', 'Authentication token issued-at time is invalid.');
  }
  if (!Number.isFinite(authTime) || authTime > nowSec + 300) {
    throw new EdgeHttpError(401, 'INVALID_TOKEN', 'Authentication token auth time is invalid.');
  }

  const fetchImpl = deps?.fetchImpl ?? fetch;
  let signingKey = await getSigningKeyForKid(header.kid, fetchImpl, false);
  if (!signingKey) {
    signingKey = await getSigningKeyForKid(header.kid, fetchImpl, true);
  }
  if (!signingKey) {
    throw new EdgeHttpError(401, 'INVALID_TOKEN', 'Authentication token signing key was not found.');
  }

  const signedBytes = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
  const sigCopy = new Uint8Array(signatureBytes.byteLength);
  sigCopy.set(signatureBytes);

  const validSignature = await crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5',
    signingKey,
    sigCopy.buffer,
    signedBytes
  );
  if (!validSignature) {
    throw new EdgeHttpError(401, 'INVALID_TOKEN', 'Authentication token signature is invalid.');
  }

  const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
  const emailVerified = payload.email_verified === true;
  if (!email || !emailVerified) {
    throw new EdgeHttpError(
      403,
      'EMAIL_NOT_VERIFIED',
      'A verified Google email address is required for camp staff access.'
    );
  }

  return {
    uid: sub,
    email,
    emailVerified: true,
    name: typeof payload.name === 'string' ? payload.name : undefined,
    rawToken,
    tokenClaims: payload,
  };
}

function decodeFirestoreRestValue(val: unknown): unknown {
  if (!val || typeof val !== 'object') return null;
  const v = val as Record<string, unknown>;
  if ('nullValue' in v) return null;
  if ('booleanValue' in v) return Boolean(v.booleanValue);
  if ('stringValue' in v) return String(v.stringValue ?? '');
  if ('timestampValue' in v) return String(v.timestampValue ?? '');
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('mapValue' in v) {
    const mapVal = v.mapValue as { fields?: Record<string, unknown> } | undefined;
    const out: Record<string, unknown> = {};
    for (const [k, fv] of Object.entries(mapVal?.fields || {})) {
      out[k] = decodeFirestoreRestValue(fv);
    }
    return out;
  }
  if ('arrayValue' in v) {
    const arrVal = v.arrayValue as { values?: unknown[] } | undefined;
    return Array.isArray(arrVal?.values) ? arrVal.values.map(decodeFirestoreRestValue) : [];
  }
  return null;
}

export function decodeFirestoreRestDoc(docJson: Record<string, unknown>): Record<string, unknown> {
  const fields = (docJson.fields || {}) as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(fields)) {
    out[key] = decodeFirestoreRestValue(val);
  }
  return out;
}

export async function fetchStaffRecordViaFirestoreRest(
  uid: string,
  callerBearerToken: string,
  deps?: EdgeAuthDeps
): Promise<EdgeStaffRecord | null> {
  if (!isValidFirestoreId(uid)) return null;
  const projectId = deps?.projectId || FIREBASE_PROJECT_ID;
  const databaseId = deps?.databaseId || FIRESTORE_DATABASE_ID;
  const fetchImpl = deps?.fetchImpl ?? fetch;

  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(databaseId)}/documents/staff/${encodeURIComponent(uid)}`;

  const resp = await fetchImpl(url, {
    headers: {
      Authorization: `Bearer ${callerBearerToken}`,
      Accept: 'application/json',
    },
  });

  if (resp.status === 404 || resp.status === 403) {
    return null;
  }
  if (!resp.ok) {
    throw new EdgeHttpError(
      503,
      'FIRESTORE_UNAVAILABLE',
      'Unable to read staff authorization record right now.'
    );
  }

  const json = (await resp.json().catch(() => null)) as Record<string, unknown> | null;
  if (!json || !json.fields) return null;
  const decoded = decodeFirestoreRestDoc(json);
  const perms =
    decoded.permissions && typeof decoded.permissions === 'object'
      ? (decoded.permissions as Record<string, unknown>)
      : {};

  return {
    uid: typeof decoded.uid === 'string' ? decoded.uid : uid,
    email: typeof decoded.email === 'string' ? decoded.email.trim().toLowerCase() : '',
    displayName: typeof decoded.displayName === 'string' ? decoded.displayName : undefined,
    role: (decoded.role as EdgeStaffRecord['role']) || 'WEBSITE_ADMIN',
    permissions: {
      canEditContent: Boolean(perms.canEditContent),
      canManageMedia: Boolean(perms.canManageMedia),
      canManageBookings: Boolean(perms.canManageBookings),
      canManageSeo: Boolean(perms.canManageSeo),
      canManageStaff: Boolean(perms.canManageStaff),
    },
    status: decoded.status === 'suspended' ? 'suspended' : 'active',
    inviteId: typeof decoded.inviteId === 'string' ? decoded.inviteId : undefined,
    authVersion: typeof decoded.authVersion === 'number' ? decoded.authVersion : 1,
  };
}

export async function hasActiveInviteViaFirestoreRest(
  email: string,
  callerBearerToken: string,
  deps?: EdgeAuthDeps
): Promise<boolean> {
  const projectId = deps?.projectId || FIREBASE_PROJECT_ID;
  const databaseId = deps?.databaseId || FIRESTORE_DATABASE_ID;
  const fetchImpl = deps?.fetchImpl ?? fetch;

  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(databaseId)}/documents:runQuery`;

  const resp = await fetchImpl(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${callerBearerToken}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: 'staffInvites' }],
        where: {
          compositeFilter: {
            op: 'AND',
            filters: [
              {
                fieldFilter: {
                  field: { fieldPath: 'email' },
                  op: 'EQUAL',
                  value: { stringValue: email.trim().toLowerCase() },
                },
              },
              {
                fieldFilter: {
                  field: { fieldPath: 'status' },
                  op: 'EQUAL',
                  value: { stringValue: 'active' },
                },
              },
            ],
          },
        },
        limit: 5,
      },
    }),
  });

  if (!resp.ok) return false;
  const rows = (await resp.json().catch(() => [])) as Array<{ document?: Record<string, unknown> }>;
  const nowMs = Date.now();
  for (const row of rows) {
    if (!row.document?.fields) continue;
    const inv = decodeFirestoreRestDoc(row.document);
    if (inv.status !== 'active' || inv.claimedByUid) continue;
    const expIso = typeof inv.expiresAt === 'string' ? Date.parse(inv.expiresAt) : Number.NaN;
    if (Number.isFinite(expIso) && expIso > nowMs) {
      return true;
    }
  }
  return false;
}

export function buildClaimsSummary(staff: EdgeStaffRecord) {
  const isOwner = staff.role === 'OWNER';
  const isGalleryOnly = staff.role === 'GALLERY_MANAGER';
  if (staff.status !== 'active') {
    return {
      campStatus: 'suspended' as const,
      campRole: staff.role,
      canEditContent: false,
      canManageMedia: false,
      canManageBookings: false,
      authVersion: staff.authVersion || 1,
    };
  }
  return {
    campStatus: 'active' as const,
    campRole: staff.role,
    canEditContent: Boolean(isOwner || (!isGalleryOnly && staff.permissions.canEditContent)),
    canManageMedia: Boolean(isOwner || staff.permissions.canManageMedia),
    canManageBookings: Boolean(isOwner || (!isGalleryOnly && staff.permissions.canManageBookings)),
    authVersion: staff.authVersion || 1,
  };
}

export async function verifyEdgeStaffCaller(
  authorizationHeader: string | null | undefined,
  options?: {
    requirePrimaryOwner?: boolean;
    requireOwner?: boolean;
    requireContentManager?: boolean;
    allowContentManager?: boolean;
  },
  deps?: EdgeAuthDeps
): Promise<{ caller: EdgeVerifiedCaller; staff: EdgeStaffRecord }> {
  const caller = await verifyFirebaseIdTokenEdge(authorizationHeader, deps);
  const staffDoc = await fetchStaffRecordViaFirestoreRest(caller.uid, caller.rawToken, deps);

  if (options?.requirePrimaryOwner && caller.email !== PRIMARY_OWNER_EMAIL) {
    throw new EdgeHttpError(
      403,
      'OWNER_REQUIRED',
      'Only the verified primary camp owner (manjarowildlife@gmail.com) may perform this staff action.'
    );
  }

  let effectiveStaff = staffDoc;
  if (!effectiveStaff && caller.email === PRIMARY_OWNER_EMAIL) {
    effectiveStaff = {
      uid: caller.uid,
      email: PRIMARY_OWNER_EMAIL,
      displayName: caller.name || 'Camp Owner',
      role: 'OWNER',
      permissions: {
        canEditContent: true,
        canManageMedia: true,
        canManageBookings: true,
        canManageSeo: true,
        canManageStaff: true,
      },
      status: 'active',
      authVersion: 1,
    };
  }

  if (!effectiveStaff) {
    throw new EdgeHttpError(
      403,
      'STAFF_UNAUTHORIZED',
      'An active authorized camp staff account is required.'
    );
  }

  if (
    effectiveStaff.uid !== caller.uid ||
    (effectiveStaff.email && effectiveStaff.email.toLowerCase() !== caller.email)
  ) {
    throw new EdgeHttpError(
      403,
      'STAFF_IDENTITY_MISMATCH',
      'Staff record identity does not match authenticated user.'
    );
  }

  if (effectiveStaff.status !== 'active') {
    throw new EdgeHttpError(403, 'STAFF_SUSPENDED', 'Your staff account has been suspended.');
  }

  if (options?.requireOwner && effectiveStaff.role !== 'OWNER') {
    throw new EdgeHttpError(
      403,
      'OWNER_REQUIRED',
      'Camp owner authorization is required.'
    );
  }

  const isOwner = effectiveStaff.role === 'OWNER';
  const isNonGallery = effectiveStaff.role !== 'GALLERY_MANAGER';
  const canEditContent = isOwner || (isNonGallery && effectiveStaff.permissions.canEditContent === true);
  const canManageBookings =
    isOwner || (isNonGallery && effectiveStaff.permissions.canManageBookings === true);

  if (options?.requireContentManager && !canEditContent) {
    throw new EdgeHttpError(
      403,
      'CONTENT_PERMISSION_REQUIRED',
      'Website content management authorization is required for Travel Partners.'
    );
  }

  if (options?.allowContentManager && !canManageBookings && !canEditContent) {
    throw new EdgeHttpError(
      403,
      'BOOKING_PERMISSION_REQUIRED',
      'Booking or website content management authorization is required.'
    );
  }

  return { caller, staff: effectiveStaff };
}
