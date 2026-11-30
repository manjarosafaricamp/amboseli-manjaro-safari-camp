import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { adminAuth, adminDb, isAdminIamOrCredentialError } from './firebaseAdmin.ts';

export interface StaffAuthDeps {
  auth: Pick<typeof adminAuth, 'verifyIdToken' | 'setCustomUserClaims' | 'revokeRefreshTokens'>;
  db: typeof adminDb;
}

const DEFAULT_DEPS: StaffAuthDeps = {
  auth: adminAuth,
  db: adminDb,
};

export const PRIMARY_OWNER_EMAIL = 'manjarowildlife@gmail.com';

export const VALID_STAFF_ROLES = [
  'OWNER',
  'WEBSITE_ADMIN',
  'BOOKING_MANAGER',
  'GALLERY_MANAGER',
] as const;

export type StaffRole = (typeof VALID_STAFF_ROLES)[number];

export interface StaffPermissions {
  canEditContent: boolean;
  canManageMedia: boolean;
  canManageBookings: boolean;
  canManageSeo: boolean;
  canManageStaff: boolean;
}

export interface StaffAccountRecord {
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

export interface StaffInviteRecord {
  email: string;
  displayName?: string;
  role: StaffRole;
  permissions: StaffPermissions;
  status: 'active' | 'claimed' | 'suspended' | 'revoked';
  invitedBy?: string;
  claimedByUid?: string;
  claimedAt?: unknown;
  revokedAt?: unknown;
  expiresAt?: Timestamp;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CampCustomClaims {
  campStatus: 'active' | 'suspended' | 'revoked';
  campRole: StaffRole | null;
  canEditContent: boolean;
  canManageMedia: boolean;
  canManageBookings: boolean;
  authVersion: number;
}

export interface VerifiedCaller {
  uid: string;
  email: string;
  emailVerified: boolean;
  name?: string;
  tokenClaims: Record<string, unknown>;
}

export class AuthorizationError extends Error {
  statusCode: number;
  code: string;

  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.name = 'AuthorizationError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export const ROLE_DEFAULT_PERMISSIONS: Record<StaffRole, StaffPermissions> = {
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

export function isValidId(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length >= 1 &&
    value.length <= 128 &&
    /^[a-zA-Z0-9_-]+$/.test(value)
  );
}

export function normalizeAndValidateEmail(value: unknown): string {
  if (typeof value !== 'string') {
    throw new AuthorizationError(400, 'INVALID_EMAIL', 'A valid email address is required.');
  }
  const normalized = value.trim().toLowerCase();
  if (normalized.length < 5 || normalized.length > 160 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
    throw new AuthorizationError(400, 'INVALID_EMAIL', 'Email address format is invalid.');
  }
  return normalized;
}

export function validateStaffRole(value: unknown): StaffRole {
  if (typeof value !== 'string' || !(VALID_STAFF_ROLES as readonly string[]).includes(value)) {
    throw new AuthorizationError(400, 'INVALID_ROLE', 'Unsupported staff role.');
  }
  return value as StaffRole;
}

export function sanitizePermissions(role: StaffRole, input?: Partial<StaffPermissions>): StaffPermissions {
  const defaults = ROLE_DEFAULT_PERMISSIONS[role];
  if (role === 'OWNER') {
    return { ...ROLE_DEFAULT_PERMISSIONS.OWNER };
  }
  if (role === 'GALLERY_MANAGER') {
    return {
      canEditContent: false,
      canManageMedia:
        input && typeof input.canManageMedia === 'boolean'
          ? input.canManageMedia
          : defaults.canManageMedia,
      canManageBookings: false,
      canManageSeo: false,
      canManageStaff: false,
    };
  }
  if (!input || typeof input !== 'object') {
    return { ...defaults };
  }
  return {
    canEditContent: typeof input.canEditContent === 'boolean' ? input.canEditContent : defaults.canEditContent,
    canManageMedia: typeof input.canManageMedia === 'boolean' ? input.canManageMedia : defaults.canManageMedia,
    canManageBookings: typeof input.canManageBookings === 'boolean' ? input.canManageBookings : defaults.canManageBookings,
    canManageSeo: typeof input.canManageSeo === 'boolean' ? input.canManageSeo : defaults.canManageSeo,
    // Only OWNER role records carry canManageStaff
    canManageStaff: false,
  };
}

export function buildAuthoritativeClaims(record: StaffAccountRecord): CampCustomClaims {
  const authVersion =
    typeof record.authVersion === 'number' && Number.isInteger(record.authVersion) && record.authVersion >= 1
      ? record.authVersion
      : 1;

  if (record.status !== 'active') {
    return {
      campStatus: 'suspended',
      campRole: record.role,
      canEditContent: false,
      canManageMedia: false,
      canManageBookings: false,
      authVersion,
    };
  }

  const isOwnerRole = record.role === 'OWNER';
  const isGalleryOnlyRole = record.role === 'GALLERY_MANAGER';

  const canEditContent = Boolean(
    isOwnerRole || (!isGalleryOnlyRole && record.permissions?.canEditContent === true)
  );

  const canManageMedia = Boolean(
    isOwnerRole || record.permissions?.canManageMedia === true
  );

  const canManageBookings = Boolean(
    isOwnerRole || (!isGalleryOnlyRole && record.permissions?.canManageBookings === true)
  );

  return {
    campStatus: 'active',
    campRole: record.role,
    canEditContent,
    canManageMedia,
    canManageBookings,
    authVersion,
  };
}

export function buildRevokedClaims(authVersion = 1): CampCustomClaims {
  return {
    campStatus: 'revoked',
    campRole: null,
    canEditContent: false,
    canManageMedia: false,
    canManageBookings: false,
    authVersion: Math.max(1, Math.floor(authVersion)),
  };
}

export function claimsEqual(
  tokenClaims: Record<string, unknown>,
  expected: CampCustomClaims
): boolean {
  return (
    tokenClaims.campStatus === expected.campStatus &&
    (tokenClaims.campRole ?? null) === expected.campRole &&
    Boolean(tokenClaims.canEditContent) === expected.canEditContent &&
    Boolean(tokenClaims.canManageMedia) === expected.canManageMedia &&
    Boolean(tokenClaims.canManageBookings) === expected.canManageBookings &&
    tokenClaims.authVersion === expected.authVersion
  );
}

export function generateServerId(prefix: string): string {
  const clean = prefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16) || 'id';
  const rand = crypto.randomUUID().replace(/-/g, '').slice(0, 16);
  return `${clean}_${Date.now().toString(36)}_${rand}`;
}

export interface AuthVerifier {
  verifyIdToken: (token: string, checkRevoked?: boolean) => Promise<DecodedIdToken>;
}

export async function verifyBearerToken(
  authorizationHeader: string | undefined,
  verifier: AuthVerifier = adminAuth
): Promise<VerifiedCaller> {
  if (!authorizationHeader || !authorizationHeader.startsWith('Bearer ')) {
    throw new AuthorizationError(401, 'MISSING_TOKEN', 'Missing Bearer authorization token.');
  }
  const token = authorizationHeader.slice('Bearer '.length).trim();
  if (!token) {
    throw new AuthorizationError(401, 'MISSING_TOKEN', 'Empty Bearer authorization token.');
  }

  const mapVerifyTokenError = (err: unknown): never => {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/id-token-revoked') {
      throw new AuthorizationError(
        401,
        'TOKEN_REVOKED',
        'Your authorization session was revoked. Please sign in again.'
      );
    }
    if (code === 'auth/id-token-expired') {
      throw new AuthorizationError(
        401,
        'TOKEN_EXPIRED',
        'Authentication token expired. Refresh and retry.'
      );
    }
    if (
      code === 'auth/argument-error' ||
      code === 'auth/invalid-id-token' ||
      code === 'auth/user-not-found'
    ) {
      throw new AuthorizationError(
        401,
        'INVALID_TOKEN',
        'Authentication token is invalid.'
      );
    }
    if (code === 'auth/user-disabled') {
      throw new AuthorizationError(
        403,
        'USER_DISABLED',
        'This authentication account has been disabled.'
      );
    }
    throw err;
  };

  let decoded: DecodedIdToken;
  try {
    decoded = await verifier.verifyIdToken(token, true);
  } catch (err) {
    if (isAdminIamOrCredentialError(err)) {
      try {
        decoded = await verifier.verifyIdToken(token, false);
      } catch (fallbackErr) {
        return mapVerifyTokenError(fallbackErr);
      }
    } else {
      return mapVerifyTokenError(err);
    }
  }

  const email = typeof decoded.email === 'string' ? decoded.email.trim().toLowerCase() : '';
  const emailVerified = decoded.email_verified === true;

  if (!email || !emailVerified) {
    throw new AuthorizationError(
      403,
      'EMAIL_NOT_VERIFIED',
      'A verified Google email address is required for camp staff access.'
    );
  }

  return {
    uid: decoded.uid,
    email,
    emailVerified,
    name: typeof decoded.name === 'string' ? decoded.name : undefined,
    tokenClaims: decoded as Record<string, unknown>,
  };
}

export function assertPrimaryOwner(caller: VerifiedCaller): void {
  if (!caller.emailVerified || caller.email !== PRIMARY_OWNER_EMAIL) {
    throw new AuthorizationError(
      403,
      'OWNER_REQUIRED',
      'Only the verified primary camp owner (manjarowildlife@gmail.com) may modify staff authorizations.'
    );
  }
}

function isTimestampExpired(expiresAt: unknown): boolean {
  if (!expiresAt) return true;
  if (expiresAt instanceof Timestamp) {
    return expiresAt.toMillis() <= Date.now();
  }
  const maybeToMillis = (expiresAt as { toMillis?: () => number })?.toMillis;
  if (typeof maybeToMillis === 'function') {
    return maybeToMillis.call(expiresAt) <= Date.now();
  }
  return true;
}

export async function verifyAndSyncCallerSession(
  caller: VerifiedCaller,
  deps: StaffAuthDeps = DEFAULT_DEPS
): Promise<{
  authorized: boolean;
  status: 'active' | 'suspended' | 'unauthorized';
  staff: StaffAccountRecord | null;
  claims: CampCustomClaims;
  refreshRequired: boolean;
}> {
  const staffRef = deps.db.collection('staff').doc(caller.uid);
  const staffSnap = await staffRef.get();

  let staffData: StaffAccountRecord | null = staffSnap.exists
    ? (staffSnap.data() as StaffAccountRecord)
    : null;

  // 1. Primary owner bootstrap or authoritative read
  if (!staffData && caller.email === PRIMARY_OWNER_EMAIL) {
    const newOwner: StaffAccountRecord = {
      uid: caller.uid,
      email: PRIMARY_OWNER_EMAIL,
      displayName: caller.name || 'Camp Owner',
      role: 'OWNER',
      permissions: { ...ROLE_DEFAULT_PERMISSIONS.OWNER },
      status: 'active',
      authVersion: 1,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    };
    await staffRef.set(newOwner);
    staffData = { ...newOwner, authVersion: 1 };
  }

  // 2. Atomic single-use invite claim if not yet registered in /staff/{uid}
  if (!staffData) {
    const activeInviteQuery = await deps.db
      .collection('staffInvites')
      .where('email', '==', caller.email)
      .where('status', '==', 'active')
      .get();

    const validInviteDoc = activeInviteQuery.docs.find((docSnap) => {
      const inv = docSnap.data() as StaffInviteRecord;
      return !inv.claimedByUid && !isTimestampExpired(inv.expiresAt);
    });

    if (validInviteDoc) {
      const inviteDoc = validInviteDoc;
      staffData = await deps.db.runTransaction(async (tx) => {
        const freshStaff = await tx.get(staffRef);
        if (freshStaff.exists) {
          return freshStaff.data() as StaffAccountRecord;
        }
        const freshInvite = await tx.get(inviteDoc.ref);
        if (!freshInvite.exists) return null;

        const invite = freshInvite.data() as StaffInviteRecord;
        if (
          invite.status !== 'active' ||
          invite.email !== caller.email ||
          Boolean(invite.claimedByUid) ||
          isTimestampExpired(invite.expiresAt)
        ) {
          return null;
        }

        const role = validateStaffRole(invite.role);
        const permissions = sanitizePermissions(role, invite.permissions);

        const createdStaff: StaffAccountRecord = {
          uid: caller.uid,
          email: caller.email,
          displayName: (caller.name || invite.displayName || caller.email).slice(0, 120),
          role,
          permissions,
          status: 'active',
          inviteId: inviteDoc.id,
          authVersion: 1,
          createdAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        };

        tx.update(inviteDoc.ref, {
          status: 'claimed',
          claimedByUid: caller.uid,
          claimedAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        });
        tx.set(staffRef, createdStaff);
        return { ...createdStaff, authVersion: 1 };
      });
    }
  }

  // 3. No authoritative staff record found -> ensure no stale claims remain
  if (!staffData) {
    const revoked = buildRevokedClaims(1);
    const hasStaleClaims =
      caller.tokenClaims.campStatus !== undefined && caller.tokenClaims.campStatus !== 'revoked';
    if (hasStaleClaims) {
      await deps.auth.setCustomUserClaims(caller.uid, revoked);
      await deps.auth.revokeRefreshTokens(caller.uid);
    }
    return {
      authorized: false,
      status: 'unauthorized',
      staff: null,
      claims: revoked,
      refreshRequired: hasStaleClaims,
    };
  }

  // 4. Identity binding check against authoritative Firestore record
  if (staffData.uid !== caller.uid || staffData.email.toLowerCase() !== caller.email) {
    throw new AuthorizationError(
      403,
      'STAFF_IDENTITY_MISMATCH',
      'Staff record identity does not match authenticated user.'
    );
  }

  // 5. Compute claims strictly from authoritative Firestore record
  const expectedClaims = buildAuthoritativeClaims(staffData);
  const needsClaimSync = !claimsEqual(caller.tokenClaims, expectedClaims);

  if (needsClaimSync) {
    await deps.auth.setCustomUserClaims(caller.uid, expectedClaims);
    if (staffData.status !== 'active') {
      await deps.auth.revokeRefreshTokens(caller.uid);
    }
  }

  if (staffData.status !== 'active') {
    return {
      authorized: false,
      status: 'suspended',
      staff: staffData,
      claims: expectedClaims,
      refreshRequired: needsClaimSync,
    };
  }

  return {
    authorized: true,
    status: 'active',
    staff: staffData,
    claims: expectedClaims,
    refreshRequired: needsClaimSync,
  };
}

export async function issueStaffInviteByOwner(
  caller: VerifiedCaller,
  input: {
    email: unknown;
    displayName?: unknown;
    role: unknown;
    permissions?: Partial<StaffPermissions>;
  },
  deps: StaffAuthDeps = DEFAULT_DEPS
): Promise<{ inviteId: string; email: string; role: StaffRole }> {
  assertPrimaryOwner(caller);

  const email = normalizeAndValidateEmail(input.email);
  if (email === PRIMARY_OWNER_EMAIL) {
    throw new AuthorizationError(
      400,
      'CANNOT_INVITE_PRIMARY_OWNER',
      'The primary camp owner does not require a staff invitation.'
    );
  }

  const role = validateStaffRole(input.role);
  const permissions = sanitizePermissions(role, input.permissions);
  const displayName =
    typeof input.displayName === 'string' ? input.displayName.trim().slice(0, 120) : '';

  const inviteId = generateServerId('inv');
  const expiresAt = Timestamp.fromMillis(Date.now() + 7 * 24 * 60 * 60 * 1000);

  // Revoke any older un-claimed active invitations for this email to prevent replay
  const priorActive = await deps.db
    .collection('staffInvites')
    .where('email', '==', email)
    .where('status', '==', 'active')
    .get();

  const batch = deps.db.batch();
  for (const docSnap of priorActive.docs) {
    batch.update(docSnap.ref, {
      status: 'revoked',
      revokedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
  }

  batch.set(deps.db.collection('staffInvites').doc(inviteId), {
    email,
    displayName,
    role,
    permissions,
    status: 'active',
    invitedBy: caller.email,
    expiresAt,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });

  await batch.commit();
  return { inviteId, email, role };
}

export async function updateStaffInviteByOwner(
  caller: VerifiedCaller,
  inviteId: string,
  updates: {
    displayName?: unknown;
    role: unknown;
    permissions?: Partial<StaffPermissions>;
    status: unknown;
  },
  deps: StaffAuthDeps = DEFAULT_DEPS
): Promise<void> {
  assertPrimaryOwner(caller);
  if (!isValidId(inviteId)) {
    throw new AuthorizationError(400, 'INVALID_ID', 'Invalid invitation ID.');
  }

  const ref = deps.db.collection('staffInvites').doc(inviteId);
  const snap = await ref.get();
  if (!snap.exists) {
    throw new AuthorizationError(404, 'INVITE_NOT_FOUND', 'Staff invitation not found.');
  }
  const existing = snap.data() as StaffInviteRecord;
  if (existing.status === 'claimed') {
    throw new AuthorizationError(
      400,
      'INVITE_ALREADY_CLAIMED',
      'Claimed invitations cannot be re-activated. Manage the staff account directly or issue a new invite.'
    );
  }

  const role = validateStaffRole(updates.role);
  const permissions = sanitizePermissions(role, updates.permissions);
  const status = updates.status === 'active' ? 'active' : updates.status === 'revoked' ? 'revoked' : 'suspended';
  const displayName =
    typeof updates.displayName === 'string'
      ? updates.displayName.trim().slice(0, 120)
      : existing.displayName || '';

  const payload: Record<string, unknown> = {
    displayName,
    role,
    permissions,
    status,
    updatedAt: FieldValue.serverTimestamp(),
  };
  if (status === 'revoked') {
    payload.revokedAt = FieldValue.serverTimestamp();
  }
  await ref.update(payload);
}

export async function deleteStaffInviteByOwner(
  caller: VerifiedCaller,
  inviteId: string,
  deps: StaffAuthDeps = DEFAULT_DEPS
): Promise<void> {
  assertPrimaryOwner(caller);
  if (!isValidId(inviteId)) {
    throw new AuthorizationError(400, 'INVALID_ID', 'Invalid invitation ID.');
  }
  await deps.db.collection('staffInvites').doc(inviteId).delete();
}

export async function updateStaffAccountByOwner(
  caller: VerifiedCaller,
  targetUid: string,
  updates: {
    displayName?: unknown;
    role: unknown;
    permissions?: Partial<StaffPermissions>;
    status: unknown;
  },
  deps: StaffAuthDeps = DEFAULT_DEPS
): Promise<{ claims: CampCustomClaims; revokedRefreshTokens: boolean }> {
  assertPrimaryOwner(caller);
  if (!isValidId(targetUid)) {
    throw new AuthorizationError(400, 'INVALID_ID', 'Invalid staff UID.');
  }

  const staffRef = deps.db.collection('staff').doc(targetUid);
  const staffSnap = await staffRef.get();
  if (!staffSnap.exists) {
    throw new AuthorizationError(404, 'STAFF_NOT_FOUND', 'Authoritative staff account not found in Firestore.');
  }

  const existing = staffSnap.data() as StaffAccountRecord;
  if (existing.email.toLowerCase() === PRIMARY_OWNER_EMAIL) {
    throw new AuthorizationError(
      403,
      'PRIMARY_OWNER_PROTECTED',
      'The primary camp owner account cannot be demoted, suspended, or modified here.'
    );
  }

  const role = validateStaffRole(updates.role);
  const permissions = sanitizePermissions(role, updates.permissions);
  const status: 'active' | 'suspended' = updates.status === 'suspended' ? 'suspended' : 'active';
  const displayName =
    typeof updates.displayName === 'string'
      ? updates.displayName.trim().slice(0, 120)
      : existing.displayName || existing.email;

  const nextAuthVersion =
    typeof existing.authVersion === 'number' && existing.authVersion >= 1
      ? existing.authVersion + 1
      : 2;

  const batch = deps.db.batch();
  batch.update(staffRef, {
    displayName,
    role,
    permissions,
    status,
    authVersion: nextAuthVersion,
    updatedAt: FieldValue.serverTimestamp(),
  });

  if (existing.inviteId && isValidId(existing.inviteId)) {
    const inviteRef = deps.db.collection('staffInvites').doc(existing.inviteId);
    const inviteSnap = await inviteRef.get();
    if (inviteSnap.exists) {
      const inviteData = inviteSnap.data() as StaffInviteRecord;
      if (status === 'suspended' && inviteData.status !== 'revoked') {
        batch.update(inviteRef, {
          status: 'suspended',
          updatedAt: FieldValue.serverTimestamp(),
        });
      }
    }
  }

  await batch.commit();

  // Retrieve authoritative record from named Firestore DB before assigning claims
  const freshSnap = await staffRef.get();
  const authoritative = freshSnap.data() as StaffAccountRecord;
  const claims = buildAuthoritativeClaims(authoritative);

  await deps.auth.setCustomUserClaims(targetUid, claims);
  // Revoke refresh tokens so old sessions cannot refresh stale permissions or active status
  await deps.auth.revokeRefreshTokens(targetUid);

  return { claims, revokedRefreshTokens: true };
}

export async function deleteStaffAccountByOwner(
  caller: VerifiedCaller,
  targetUid: string,
  deps: StaffAuthDeps = DEFAULT_DEPS
): Promise<{ claims: CampCustomClaims; revokedRefreshTokens: boolean }> {
  assertPrimaryOwner(caller);
  if (!isValidId(targetUid)) {
    throw new AuthorizationError(400, 'INVALID_ID', 'Invalid staff UID.');
  }

  const staffRef = deps.db.collection('staff').doc(targetUid);
  const staffSnap = await staffRef.get();
  if (!staffSnap.exists) {
    throw new AuthorizationError(404, 'STAFF_NOT_FOUND', 'Staff account not found.');
  }

  const existing = staffSnap.data() as StaffAccountRecord;
  if (existing.email.toLowerCase() === PRIMARY_OWNER_EMAIL) {
    throw new AuthorizationError(
      403,
      'PRIMARY_OWNER_PROTECTED',
      'The primary camp owner account cannot be removed.'
    );
  }

  const nextAuthVersion =
    typeof existing.authVersion === 'number' && existing.authVersion >= 1
      ? existing.authVersion + 1
      : 2;

  // Delete /staff/{uid} and revoke all invites tied to that inviteId/email
  const matchingInvites = await deps.db
    .collection('staffInvites')
    .where('email', '==', existing.email.toLowerCase())
    .get();

  const batch = deps.db.batch();
  batch.delete(staffRef);

  if (existing.inviteId && isValidId(existing.inviteId)) {
    batch.set(
      deps.db.collection('staffInvites').doc(existing.inviteId),
      {
        status: 'revoked',
        revokedAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );
  }

  for (const invDoc of matchingInvites.docs) {
    batch.update(invDoc.ref, {
      status: 'revoked',
      revokedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
  }

  await batch.commit();

  const revokedClaims = buildRevokedClaims(nextAuthVersion);
  try {
    await deps.auth.setCustomUserClaims(targetUid, revokedClaims);
    await deps.auth.revokeRefreshTokens(targetUid);
  } catch (err) {
    const code = (err as { code?: string })?.code;
    if (code !== 'auth/user-not-found') {
      throw err;
    }
  }

  return { claims: revokedClaims, revokedRefreshTokens: true };
}

export async function syncStaffClaimsByOwner(
  caller: VerifiedCaller,
  targetUid: string,
  deps: StaffAuthDeps = DEFAULT_DEPS
): Promise<{ claims: CampCustomClaims }> {
  assertPrimaryOwner(caller);
  if (!isValidId(targetUid)) {
    throw new AuthorizationError(400, 'INVALID_ID', 'Invalid staff UID.');
  }

  const staffSnap = await deps.db.collection('staff').doc(targetUid).get();
  if (!staffSnap.exists) {
    throw new AuthorizationError(404, 'STAFF_NOT_FOUND', 'Staff record not found in Firestore.');
  }

  const authoritative = staffSnap.data() as StaffAccountRecord;
  const claims = buildAuthoritativeClaims(authoritative);
  await deps.auth.setCustomUserClaims(targetUid, claims);
  if (authoritative.status !== 'active') {
    await deps.auth.revokeRefreshTokens(targetUid);
  }
  return { claims };
}
