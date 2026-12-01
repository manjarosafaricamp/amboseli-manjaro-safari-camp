import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { Timestamp } from 'firebase-admin/firestore';
import { createApp } from '../server.ts';
import {
  PRIMARY_OWNER_EMAIL,
  type CampCustomClaims,
  type StaffAuthDeps,
} from '../server/staffAuthService.ts';
import { isAdminIamOrCredentialError } from '../server/firebaseAdmin.ts';

process.env.MANJARO_DISABLE_LISTEN = '1';

interface MockUserRecord {
  uid: string;
  email: string;
  email_verified: boolean;
  name?: string;
  claims: Record<string, unknown>;
  tokensValidAfterMs: number;
  revokedCount: number;
}

function createInMemoryFirebaseEnv() {
  const collections = new Map<string, Map<string, Record<string, unknown>>>();
  const users = new Map<string, MockUserRecord>();

  const ensureCol = (name: string) => {
    let col = collections.get(name);
    if (!col) {
      col = new Map();
      collections.set(name, col);
    }
    return col;
  };

  const cloneValue = (v: unknown): unknown => {
    if (v instanceof Timestamp) {
      return new Timestamp(v.seconds, v.nanoseconds);
    }
    if (Array.isArray(v)) {
      return v.map(cloneValue);
    }
    if (v && typeof v === 'object') {
      const out: Record<string, unknown> = {};
      for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
        out[k] = cloneValue(val);
      }
      return out;
    }
    return v;
  };
  const clone = <T>(v: T): T => cloneValue(v) as T;

  const materializeData = (raw: Record<string, unknown>): Record<string, unknown> => {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(raw)) {
      if (v && typeof v === 'object' && v.constructor?.name === 'FieldValue') {
        out[k] = Timestamp.now();
      } else if (v instanceof Timestamp) {
        out[k] = v;
      } else if (v && typeof v === 'object' && !Array.isArray(v)) {
        out[k] = materializeData(v as Record<string, unknown>);
      } else {
        out[k] = v;
      }
    }
    return out;
  };

  const makeDocRef = (colName: string, docId: string) => ({
    id: docId,
    path: `${colName}/${docId}`,
    async get() {
      const data = ensureCol(colName).get(docId);
      return {
        id: docId,
        exists: Boolean(data),
        ref: makeDocRef(colName, docId),
        data: () => (data ? clone(data) : undefined),
      };
    },
    async set(data: Record<string, unknown>, opts?: { merge?: boolean }) {
      const col = ensureCol(colName);
      const materialized = materializeData(data);
      if (opts?.merge && col.has(docId)) {
        col.set(docId, { ...col.get(docId)!, ...materialized });
      } else {
        col.set(docId, materialized);
      }
    },
    async update(data: Record<string, unknown>) {
      const col = ensureCol(colName);
      const existing = col.get(docId);
      if (!existing) throw new Error(`Doc not found: ${colName}/${docId}`);
      col.set(docId, { ...existing, ...materializeData(data) });
    },
    async delete() {
      ensureCol(colName).delete(docId);
    },
  });

  const makeQuery = (
    colName: string,
    filters: Array<{ field: string; op: string; value: unknown }> = [],
    maxCount?: number
  ) => ({
    where(field: string, op: string, value: unknown) {
      return makeQuery(colName, [...filters, { field, op, value }], maxCount);
    },
    limit(n: number) {
      return makeQuery(colName, filters, n);
    },
    async get() {
      const col = ensureCol(colName);
      const matched: Array<{
        id: string;
        ref: ReturnType<typeof makeDocRef>;
        data: () => Record<string, unknown>;
      }> = [];
      for (const [id, docData] of col.entries()) {
        const passes = filters.every((f) => f.op === '==' && docData[f.field] === f.value);
        if (passes) {
          matched.push({
            id,
            ref: makeDocRef(colName, id),
            data: () => clone(docData),
          });
        }
      }
      const docs = typeof maxCount === 'number' ? matched.slice(0, maxCount) : matched;
      return {
        empty: docs.length === 0,
        docs,
      };
    },
  });

  const db = {
    collection(name: string) {
      return {
        doc: (id: string) => makeDocRef(name, id),
        where: (field: string, op: string, value: unknown) =>
          makeQuery(name, [{ field, op, value }]),
      };
    },
    batch() {
      const ops: Array<() => Promise<void>> = [];
      return {
        set(ref: ReturnType<typeof makeDocRef>, data: Record<string, unknown>, opts?: { merge?: boolean }) {
          ops.push(() => ref.set(data, opts));
        },
        update(ref: ReturnType<typeof makeDocRef>, data: Record<string, unknown>) {
          ops.push(() => ref.update(data));
        },
        delete(ref: ReturnType<typeof makeDocRef>) {
          ops.push(() => ref.delete());
        },
        async commit() {
          for (const op of ops) await op();
        },
      };
    },
    async runTransaction<T>(fn: (tx: unknown) => Promise<T>): Promise<T> {
      const tx = {
        get: (ref: ReturnType<typeof makeDocRef>) => ref.get(),
        set: (ref: ReturnType<typeof makeDocRef>, data: Record<string, unknown>) => ref.set(data),
        update: (ref: ReturnType<typeof makeDocRef>, data: Record<string, unknown>) => ref.update(data),
      };
      return fn(tx);
    },
  };

  // Token format in test: "<uid>:<issuedAtMs>"
  const auth = {
    async verifyIdToken(token: string, checkRevoked = false): Promise<DecodedIdToken> {
      const [uid, issuedStr] = token.split(':');
      const user = users.get(uid);
      if (!user) {
        const err = new Error('Invalid token') as Error & { code: string };
        err.code = 'auth/invalid-id-token';
        throw err;
      }
      const issuedAtMs = Number(issuedStr || Date.now());
      if (checkRevoked && issuedAtMs < user.tokensValidAfterMs) {
        const err = new Error('Token revoked') as Error & { code: string };
        err.code = 'auth/id-token-revoked';
        throw err;
      }
      return {
        uid: user.uid,
        email: user.email,
        email_verified: user.email_verified,
        name: user.name,
        ...user.claims,
      } as unknown as DecodedIdToken;
    },
    async setCustomUserClaims(uid: string, claims: CampCustomClaims | null) {
      const user = users.get(uid);
      if (!user) {
        const err = new Error('User not found') as Error & { code: string };
        err.code = 'auth/user-not-found';
        throw err;
      }
      user.claims = claims ? { ...claims } : {};
    },
    async revokeRefreshTokens(uid: string) {
      const user = users.get(uid);
      if (!user) {
        const err = new Error('User not found') as Error & { code: string };
        err.code = 'auth/user-not-found';
        throw err;
      }
      user.tokensValidAfterMs = Date.now() + 5;
      user.revokedCount += 1;
    },
  };

  const registerUser = (uid: string, email: string, email_verified = true, name?: string) => {
    users.set(uid, {
      uid,
      email,
      email_verified,
      name,
      claims: {},
      tokensValidAfterMs: 0,
      revokedCount: 0,
    });
  };

  const mintToken = (uid: string, forcedTimeMs?: number) => {
    const user = users.get(uid)!;
    const ts = forcedTimeMs ?? Math.max(Date.now(), user.tokensValidAfterMs + 10);
    return `${uid}:${ts}`;
  };

  return {
    deps: { auth, db } as unknown as StaffAuthDeps,
    collections,
    users,
    registerUser,
    mintToken,
  };
}

async function postJson(
  baseUrl: string,
  route: string,
  body: Record<string, unknown>,
  token?: string
) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token !== undefined) {
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(`${baseUrl}${route}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
  const data = (await res.json()) as Record<string, unknown>;
  return { status: res.status, data };
}

async function runTests() {
  const env = createInMemoryFirebaseEnv();
  env.registerUser('owner_uid', PRIMARY_OWNER_EMAIL, true, 'Primary Camp Owner');
  env.registerUser('admin_uid', 'web.admin@manjaro.test', true, 'Website Admin');
  env.registerUser('gallery_uid', 'gallery@manjaro.test', true, 'Gallery Manager');
  env.registerUser('booking_uid', 'bookings@manjaro.test', true, 'Booking Manager');
  env.registerUser('stranger_uid', 'stranger@manjaro.test', true, 'Public Stranger');
  env.registerUser('unverified_uid', 'unverified@manjaro.test', false, 'Unverified User');

  const app = createApp(env.deps);
  const server = await new Promise<import('node:http').Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const port = (server.address() as AddressInfo).port;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 1. Public visitor & malformed tokens & unverified email
    {
      const noAuth = await postJson(baseUrl, '/api/staff/verify-session', {});
      assert.equal(noAuth.status, 401);
      assert.equal(noAuth.data.code, 'MISSING_TOKEN');

      const badAuth = await postJson(baseUrl, '/api/staff/verify-session', {}, 'forged_token');
      assert.equal(badAuth.status, 401);
      assert.equal(badAuth.data.code, 'INVALID_TOKEN');

      const unverified = await postJson(
        baseUrl,
        '/api/staff/verify-session',
        {},
        env.mintToken('unverified_uid')
      );
      assert.equal(unverified.status, 403);
      assert.equal(unverified.data.code, 'EMAIL_NOT_VERIFIED');

      // Browser tampering attempt by public stranger trying to supply role=OWNER
      const tamperAttempt = await postJson(
        baseUrl,
        '/api/staff/verify-session',
        {
          role: 'OWNER',
          campRole: 'OWNER',
          campStatus: 'active',
          permissions: { canManageMedia: true, canEditContent: true },
        },
        env.mintToken('stranger_uid')
      );
      assert.equal(tamperAttempt.status, 403);
      assert.equal(tamperAttempt.data.code, 'STAFF_UNAUTHORIZED');
      assert.equal(env.users.get('stranger_uid')!.claims.campStatus, undefined);
      console.log('✓ Public visitors, invalid tokens, unverified emails, and browser claim tampering rejected');
    }

    // 2. Primary OWNER verification & protection
    {
      const ownerVerify = await postJson(
        baseUrl,
        '/api/staff/verify-session',
        {},
        env.mintToken('owner_uid')
      );
      assert.equal(ownerVerify.status, 200);
      assert.equal(ownerVerify.data.authorized, true);
      assert.equal(ownerVerify.data.refreshRequired, true);
      assert.deepEqual(env.users.get('owner_uid')!.claims, {
        campStatus: 'active',
        campRole: 'OWNER',
        canEditContent: true,
        canManageMedia: true,
        canManageBookings: true,
        authVersion: 1,
      });

      // Primary owner cannot be demoted, suspended, or deleted even by owner route
      const demoteOwner = await postJson(
        baseUrl,
        '/api/staff/update',
        { uid: 'owner_uid', role: 'BOOKING_MANAGER', status: 'suspended' },
        env.mintToken('owner_uid')
      );
      assert.equal(demoteOwner.status, 403);
      assert.equal(demoteOwner.data.code, 'PRIMARY_OWNER_PROTECTED');

      const deleteOwner = await postJson(
        baseUrl,
        '/api/staff/delete',
        { uid: 'owner_uid' },
        env.mintToken('owner_uid')
      );
      assert.equal(deleteOwner.status, 403);
      assert.equal(deleteOwner.data.code, 'PRIMARY_OWNER_PROTECTED');
      console.log('✓ Primary OWNER bootstrapped with authoritative claims and protected against demotion/deletion');
    }

    // 3. Single-use invitations for WEBSITE_ADMIN, GALLERY_MANAGER, BOOKING_MANAGER
    let oldAdminInviteId = '';
    let activeAdminInviteId = '';
    let galleryInviteId = '';
    {
      // Issue an invite then issue a replacement invite -> old invite must automatically become 'revoked'
      const inv1 = await postJson(
        baseUrl,
        '/api/staff/invite',
        { email: 'web.admin@manjaro.test', displayName: 'Web Admin', role: 'BOOKING_MANAGER' },
        env.mintToken('owner_uid')
      );
      assert.equal(inv1.status, 201);
      oldAdminInviteId = String(inv1.data.inviteId);

      const inv2 = await postJson(
        baseUrl,
        '/api/staff/invite',
        { email: 'web.admin@manjaro.test', displayName: 'Web Admin', role: 'WEBSITE_ADMIN' },
        env.mintToken('owner_uid')
      );
      assert.equal(inv2.status, 201);
      activeAdminInviteId = String(inv2.data.inviteId);

      const invitesCol = env.collections.get('staffInvites')!;
      assert.equal(invitesCol.get(oldAdminInviteId)!.status, 'revoked');
      assert.equal(invitesCol.get(activeAdminInviteId)!.status, 'active');

      const galInv = await postJson(
        baseUrl,
        '/api/staff/invite',
        { email: 'gallery@manjaro.test', displayName: 'Gallery Mgr', role: 'GALLERY_MANAGER' },
        env.mintToken('owner_uid')
      );
      assert.equal(galInv.status, 201);
      galleryInviteId = String(galInv.data.inviteId);

      const bookInv = await postJson(
        baseUrl,
        '/api/staff/invite',
        { email: 'bookings@manjaro.test', displayName: 'Booking Mgr', role: 'BOOKING_MANAGER' },
        env.mintToken('owner_uid')
      );
      assert.equal(bookInv.status, 201);

      // Claim invites via verify-session
      const adminRes = await postJson(
        baseUrl,
        '/api/staff/verify-session',
        {},
        env.mintToken('admin_uid')
      );
      assert.equal(adminRes.status, 200);
      assert.equal(invitesCol.get(activeAdminInviteId)!.status, 'claimed');
      assert.equal(invitesCol.get(activeAdminInviteId)!.claimedByUid, 'admin_uid');
      assert.deepEqual(env.users.get('admin_uid')!.claims, {
        campStatus: 'active',
        campRole: 'WEBSITE_ADMIN',
        canEditContent: true,
        canManageMedia: true,
        canManageBookings: false,
        authVersion: 1,
      });

      const galRes = await postJson(
        baseUrl,
        '/api/staff/verify-session',
        {},
        env.mintToken('gallery_uid')
      );
      assert.equal(galRes.status, 200);
      assert.deepEqual(env.users.get('gallery_uid')!.claims, {
        campStatus: 'active',
        campRole: 'GALLERY_MANAGER',
        canEditContent: false,
        canManageMedia: true,
        canManageBookings: false,
        authVersion: 1,
      });

      const bookRes = await postJson(
        baseUrl,
        '/api/staff/verify-session',
        {},
        env.mintToken('booking_uid')
      );
      assert.equal(bookRes.status, 200);
      assert.deepEqual(env.users.get('booking_uid')!.claims, {
        campStatus: 'active',
        campRole: 'BOOKING_MANAGER',
        canEditContent: false,
        canManageMedia: false,
        canManageBookings: true,
        authVersion: 1,
      });

      // Claimed invite cannot be reactivated
      const reactivateClaimed = await postJson(
        baseUrl,
        '/api/staff/invite/update',
        { inviteId: activeAdminInviteId, role: 'OWNER', status: 'active' },
        env.mintToken('owner_uid')
      );
      assert.equal(reactivateClaimed.status, 400);
      assert.equal(reactivateClaimed.data.code, 'INVITE_ALREADY_CLAIMED');
      console.log('✓ WEBSITE_ADMIN, GALLERY_MANAGER, BOOKING_MANAGER claims minted from authoritative Firestore records & single-use invites locked');
    }

    // 4. Non-owner staff blocked from privilege escalation / staff endpoints
    {
      for (const uid of ['admin_uid', 'gallery_uid', 'booking_uid', 'stranger_uid']) {
        const res = await postJson(
          baseUrl,
          '/api/staff/update',
          { uid, role: 'OWNER', status: 'active' },
          env.mintToken(uid)
        );
        assert.equal(res.status, 403);
        assert.equal(res.data.code, 'OWNER_REQUIRED');

        const invRes = await postJson(
          baseUrl,
          '/api/staff/invite',
          { email: 'attacker@manjaro.test', role: 'OWNER' },
          env.mintToken(uid)
        );
        assert.equal(invRes.status, 403);
        assert.equal(invRes.data.code, 'OWNER_REQUIRED');
      }
      console.log('✓ Non-owner staff and public users blocked (403 OWNER_REQUIRED) from staff mutation endpoints');
    }

    // 5. Staff suspension immediately revokes claims & refresh tokens
    {
      const staleAdminToken = env.mintToken('admin_uid', Date.now() - 5000);
      const suspendRes = await postJson(
        baseUrl,
        '/api/staff/update',
        { uid: 'admin_uid', displayName: 'Web Admin', role: 'WEBSITE_ADMIN', status: 'suspended' },
        env.mintToken('owner_uid')
      );
      assert.equal(suspendRes.status, 200);
      assert.deepEqual(env.users.get('admin_uid')!.claims, {
        campStatus: 'suspended',
        campRole: 'WEBSITE_ADMIN',
        canEditContent: false,
        canManageMedia: false,
        canManageBookings: false,
        authVersion: 2,
      });
      assert.equal(env.users.get('admin_uid')!.revokedCount, 1);

      // Pre-revocation token fails with TOKEN_REVOKED
      const staleVerify = await postJson(
        baseUrl,
        '/api/staff/verify-session',
        {},
        staleAdminToken
      );
      assert.equal(staleVerify.status, 401);
      assert.equal(staleVerify.data.code, 'TOKEN_REVOKED');

      // Fresh token after suspension is denied with STAFF_SUSPENDED
      const freshVerify = await postJson(
        baseUrl,
        '/api/staff/verify-session',
        {},
        env.mintToken('admin_uid')
      );
      assert.equal(freshVerify.status, 403);
      assert.equal(freshVerify.data.code, 'STAFF_SUSPENDED');
      console.log('✓ Suspension immediately strips active permissions, bumps authVersion, and revokes refresh tokens');
    }

    // 6. Staff deletion deletes /staff/{uid}, revokes matching invites, clears claims, prevents replay
    {
      const staleGalleryToken = env.mintToken('gallery_uid', Date.now() - 5000);
      const delRes = await postJson(
        baseUrl,
        '/api/staff/delete',
        { uid: 'gallery_uid' },
        env.mintToken('owner_uid')
      );
      assert.equal(delRes.status, 200);
      assert.equal(env.collections.get('staff')!.has('gallery_uid'), false);
      assert.equal(env.collections.get('staffInvites')!.get(galleryInviteId)!.status, 'revoked');
      assert.deepEqual(env.users.get('gallery_uid')!.claims, {
        campStatus: 'revoked',
        campRole: null,
        canEditContent: false,
        canManageMedia: false,
        canManageBookings: false,
        authVersion: 2,
      });

      const staleAttempt = await postJson(
        baseUrl,
        '/api/staff/verify-session',
        {},
        staleGalleryToken
      );
      assert.equal(staleAttempt.status, 401);
      assert.equal(staleAttempt.data.code, 'TOKEN_REVOKED');

      // Re-authenticating with fresh token cannot reclaim old revoked invite
      const replayAttempt = await postJson(
        baseUrl,
        '/api/staff/verify-session',
        {},
        env.mintToken('gallery_uid')
      );
      assert.equal(replayAttempt.status, 403);
      assert.equal(replayAttempt.data.code, 'STAFF_UNAUTHORIZED');
      console.log('✓ Deleted staff account removed, invites revoked, claims cleared, and invite replay blocked');
    }

    // 7. Granular permission adherence & invite expiration enforcement
    {
      env.registerUser('granular_admin_uid', 'granular.admin@manjaro.test', true, 'Granular Admin');
      env.registerUser('disabled_booking_uid', 'disabled.book@manjaro.test', true, 'Disabled Booking');
      env.registerUser('escalated_gal_uid', 'escalated.gal@manjaro.test', true, 'Escalated Gallery');
      env.registerUser('expired_uid', 'expired.invite@manjaro.test', true, 'Expired User');

      // WEBSITE_ADMIN with disabled media & bookings must NOT receive them
      const gAdminInv = await postJson(
        baseUrl,
        '/api/staff/invite',
        {
          email: 'granular.admin@manjaro.test',
          displayName: 'Granular Admin',
          role: 'WEBSITE_ADMIN',
          permissions: {
            canEditContent: true,
            canManageMedia: false,
            canManageBookings: false,
            canManageSeo: true,
            canManageStaff: true, // owner-only, must be stripped
          },
        },
        env.mintToken('owner_uid')
      );
      assert.equal(gAdminInv.status, 201);
      await postJson(baseUrl, '/api/staff/verify-session', {}, env.mintToken('granular_admin_uid'));
      assert.deepEqual(env.users.get('granular_admin_uid')!.claims, {
        campStatus: 'active',
        campRole: 'WEBSITE_ADMIN',
        canEditContent: true,
        canManageMedia: false,
        canManageBookings: false,
        authVersion: 1,
      });

      // BOOKING_MANAGER with disabled canManageBookings must NOT receive bookings claim
      await postJson(
        baseUrl,
        '/api/staff/invite',
        {
          email: 'disabled.book@manjaro.test',
          displayName: 'Disabled Booking',
          role: 'BOOKING_MANAGER',
          permissions: {
            canEditContent: false,
            canManageMedia: false,
            canManageBookings: false,
            canManageSeo: false,
            canManageStaff: false,
          },
        },
        env.mintToken('owner_uid')
      );
      await postJson(baseUrl, '/api/staff/verify-session', {}, env.mintToken('disabled_booking_uid'));
      assert.deepEqual(env.users.get('disabled_booking_uid')!.claims, {
        campStatus: 'active',
        campRole: 'BOOKING_MANAGER',
        canEditContent: false,
        canManageMedia: false,
        canManageBookings: false,
        authVersion: 1,
      });

      // GALLERY_MANAGER with injected non-media permissions must have them stripped
      const escGalInv = await postJson(
        baseUrl,
        '/api/staff/invite',
        {
          email: 'escalated.gal@manjaro.test',
          displayName: 'Escalated Gallery',
          role: 'GALLERY_MANAGER',
          permissions: {
            canEditContent: true,
            canManageMedia: true,
            canManageBookings: true,
            canManageSeo: true,
            canManageStaff: true,
          },
        },
        env.mintToken('owner_uid')
      );
      assert.equal(escGalInv.status, 201);
      await postJson(baseUrl, '/api/staff/verify-session', {}, env.mintToken('escalated_gal_uid'));
      assert.deepEqual(env.users.get('escalated_gal_uid')!.claims, {
        campStatus: 'active',
        campRole: 'GALLERY_MANAGER',
        canEditContent: false,
        canManageMedia: true,
        canManageBookings: false,
        authVersion: 1,
      });

      // Expired invite and legacy invite missing expiresAt must both be rejected
      const invitesCol = env.collections.get('staffInvites')!;
      invitesCol.set('inv_expired', {
        email: 'expired.invite@manjaro.test',
        role: 'BOOKING_MANAGER',
        permissions: {
          canEditContent: false,
          canManageMedia: false,
          canManageBookings: true,
          canManageSeo: false,
          canManageStaff: false,
        },
        status: 'active',
        expiresAt: Timestamp.fromMillis(Date.now() - 60_000),
      });
      const expiredRes = await postJson(
        baseUrl,
        '/api/staff/verify-session',
        {},
        env.mintToken('expired_uid')
      );
      assert.equal(expiredRes.status, 403);
      assert.equal(expiredRes.data.code, 'STAFF_UNAUTHORIZED');
      assert.equal(env.collections.get('staff')!.has('expired_uid'), false);

      invitesCol.set('inv_missing_exp', {
        email: 'expired.invite@manjaro.test',
        role: 'BOOKING_MANAGER',
        permissions: {
          canEditContent: false,
          canManageMedia: false,
          canManageBookings: true,
          canManageSeo: false,
          canManageStaff: false,
        },
        status: 'active',
      });
      const missingExpRes = await postJson(
        baseUrl,
        '/api/staff/verify-session',
        {},
        env.mintToken('expired_uid')
      );
      assert.equal(missingExpRes.status, 403);
      assert.equal(missingExpRes.data.code, 'STAFF_UNAUTHORIZED');
      assert.equal(env.collections.get('staff')!.has('expired_uid'), false);

      console.log('✓ Granular permissions enforced (no role overrides) and expired/missing-expiry invites rejected');
    }

    // 8. Static verification of hardened firestore.rules & storage.rules
    {
      const fsRules = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
      assert.match(fsRules, /match \/staffInvites\/\{inviteId\}[\s\S]*isBootstrappedOwner\(\)/);
      assert.match(fsRules, /!?\('claimedByUid' in existing\(\)\)/);
      assert.match(fsRules, /existing\(\)\.email != 'manjarowildlife@gmail\.com'/);

      const stRules = fs.readFileSync(path.resolve(process.cwd(), 'storage.rules'), 'utf8');
      assert.match(stRules, /request\.auth\.token\.authVersion is int/);
      assert.match(stRules, /request\.auth\.token\.campStatus == 'active'/);
      console.log('✓ firestore.rules and storage.rules assertions verified');
    }
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }

  // 8. Live default Express app smoke probe (without mocked deps)
  const liveApp = createApp();
  const liveServer = await new Promise<import('node:http').Server>((resolve) => {
    const s = liveApp.listen(0, '127.0.0.1', () => resolve(s));
  });
  const livePort = (liveServer.address() as AddressInfo).port;
  try {
    const unauth = await postJson(`http://127.0.0.1:${livePort}`, '/api/staff/verify-session', {});
    assert.equal(unauth.status, 401);
    assert.equal(unauth.data.code, 'MISSING_TOKEN');
    console.log('✓ Live default Express server rejects unauthenticated caller with HTTP 401');
  } finally {
    await new Promise<void>((resolve) => liveServer.close(() => resolve()));
  }

  // 9. Identity Toolkit disabled-API / Starter Tier IAM errors never trigger HTTP 500 or server error logs
  {
    const identityToolkitErr = Object.assign(
      new Error(
        '//console.developers.google.com/apis/api/identitytoolkit.googleapis.com/overview?project=761501035441 then retry. If you enabled this API recently, wait a few minutes for the action to propagate to our systems and retry.'
      ),
      { code: 'auth/internal-error' }
    );
    assert.equal(isAdminIamOrCredentialError(identityToolkitErr), true);

    const starterEnv = createInMemoryFirebaseEnv();
    starterEnv.registerUser('owner_uid', PRIMARY_OWNER_EMAIL, true, 'Primary Owner');

    const iamBlockedDeps: StaffAuthDeps = {
      auth: {
        async verifyIdToken(token: string, checkRevoked?: boolean) {
          if (checkRevoked) {
            throw identityToolkitErr;
          }
          return starterEnv.deps.auth.verifyIdToken(token, false);
        },
        async setCustomUserClaims() {
          throw identityToolkitErr;
        },
        async revokeRefreshTokens() {
          throw identityToolkitErr;
        },
      },
      db: starterEnv.deps.db,
    };

    const iamApp = createApp(iamBlockedDeps);
    const iamServer = await new Promise<import('node:http').Server>((resolve) => {
      const s = iamApp.listen(0, '127.0.0.1', () => resolve(s));
    });
    const iamPort = (iamServer.address() as AddressInfo).port;
    const origConsoleError = console.error;
    const capturedConsoleErrors: string[] = [];
    console.error = (...args: unknown[]) => {
      capturedConsoleErrors.push(args.map((a) => String(a)).join(' '));
    };

    try {
      const verifyRes = await postJson(
        `http://127.0.0.1:${iamPort}`,
        '/api/staff/verify-session',
        {},
        starterEnv.mintToken('owner_uid')
      );
      assert.equal(verifyRes.status, 200);
      assert.equal(verifyRes.data.authorized, false);
      assert.equal(verifyRes.data.code, 'ADMIN_IAM_REQUIRED');

      // Invite endpoint with IAM error on setCustomUserClaims / sync-claims returns 503 ADMIN_IAM_REQUIRED without console.error
      const syncRes = await postJson(
        `http://127.0.0.1:${iamPort}`,
        '/api/staff/sync-claims',
        { uid: 'owner_uid' },
        starterEnv.mintToken('owner_uid')
      );
      assert.equal(syncRes.status, 503);
      assert.equal(syncRes.data.code, 'ADMIN_IAM_REQUIRED');
      assert.equal(capturedConsoleErrors.length, 0);
      console.log('✓ Identity Toolkit / Starter Tier IAM errors degrade gracefully to ADMIN_IAM_REQUIRED with zero 500s or console.error');
    } finally {
      console.error = origConsoleError;
      await new Promise<void>((resolve) => iamServer.close(() => resolve()));
    }
  }

  console.log('All staff custom claims security tests passed.');
}

void runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
