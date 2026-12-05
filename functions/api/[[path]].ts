import {
  PRIMARY_OWNER_EMAIL,
  EdgeHttpError,
  buildClaimsSummary,
  fetchStaffRecordViaFirestoreRest,
  hasActiveInviteViaFirestoreRest,
  isValidFirestoreId,
  verifyEdgeStaffCaller,
  verifyFirebaseIdTokenEdge,
  type EdgeAuthDeps,
  type EdgeStaffRecord,
} from '../../server/edge/firebaseJwt.ts';
import {
  assertValidPublicPartnerUrlEdge,
  fetchPartnerWebsiteMetadataEdge,
  type EdgePartnerMetadataDeps,
} from '../../server/edge/partnerMetadataEdge.ts';
import {
  getEdgeTranslationStatus,
  handleEdgeTranslate,
} from '../../server/edge/translationEdge.ts';

export interface CloudflarePagesEnv {
  API_ORIGIN?: string;
  FIREBASE_PROJECT_ID?: string;
  FIRESTORE_DATABASE_ID?: string;
  GEMINI_API_KEY?: string;
}

export interface CloudflarePagesContext {
  request: Request;
  env: CloudflarePagesEnv;
  params?: Record<string, string | string[]>;
}

export interface EdgeHandlerTestDeps {
  authDeps?: EdgeAuthDeps;
  metadataDeps?: EdgePartnerMetadataDeps;
  translationFetchImpl?: typeof fetch;
}

const MAX_JSON_BYTES = 32 * 1024;

function buildJsonResponse(
  status: number,
  body: unknown,
  extraHeaders?: Record<string, string>
): Response {
  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store, private',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    ...(extraHeaders || {}),
  });
  return new Response(JSON.stringify(body), { status, headers });
}

function buildMethodNotAllowed(method: string, allowed: string[]): Response {
  const allowHeader = allowed.join(', ');
  return buildJsonResponse(
    405,
    {
      error: `HTTP ${method} is not allowed on this endpoint. Use ${allowHeader}.`,
      code: 'METHOD_NOT_ALLOWED',
    },
    { Allow: allowHeader }
  );
}

async function readJsonBodySafe(
  request: Request,
  maxBytes: number = MAX_JSON_BYTES
): Promise<Record<string, unknown>> {
  const raw = await request.text();
  if (!raw.trim()) return {};
  if (new TextEncoder().encode(raw).byteLength > maxBytes) {
    throw new EdgeHttpError(413, 'PAYLOAD_TOO_LARGE', 'Request payload exceeds size limit.');
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new EdgeHttpError(400, 'INVALID_JSON', 'Request body must be valid JSON.');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new EdgeHttpError(400, 'INVALID_JSON', 'Request body must be a JSON object.');
  }
  return parsed as Record<string, unknown>;
}

function handleEdgeError(err: unknown): Response {
  if (err instanceof EdgeHttpError) {
    return buildJsonResponse(err.statusCode, {
      error: err.message,
      code: err.code,
    });
  }
  return buildJsonResponse(500, {
    error: 'Internal API request failed.',
    code: 'INTERNAL_ERROR',
  });
}

function resolveOptionalProxyOrigin(rawOrigin: string | undefined, requestUrl: URL): URL | null {
  const trimmed = (rawOrigin || '').trim();
  if (!trimmed) return null;
  try {
    const validated = assertValidPublicPartnerUrlEdge(trimmed);
    if (validated.protocol !== 'https:') return null;
    if (validated.hostname.toLowerCase() === requestUrl.hostname.toLowerCase()) {
      return null;
    }
    return validated;
  } catch {
    return null;
  }
}

async function forwardToBackendOrigin(
  request: Request,
  originUrl: URL,
  fetchImpl: typeof fetch
): Promise<Response> {
  const reqUrl = new URL(request.url);
  const targetUrl = new URL(`${reqUrl.pathname}${reqUrl.search}`, originUrl);

  const forwardHeaders = new Headers();
  const contentType = request.headers.get('content-type');
  if (contentType) forwardHeaders.set('content-type', contentType);
  const authHeader = request.headers.get('authorization');
  if (authHeader) forwardHeaders.set('authorization', authHeader);
  const apiKey = request.headers.get('x-camp-api-key');
  if (apiKey) forwardHeaders.set('x-camp-api-key', apiKey);
  const accept = request.headers.get('accept');
  if (accept) forwardHeaders.set('accept', accept);

  const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
  const upstreamResp = await fetchImpl(targetUrl.toString(), {
    method: request.method,
    headers: forwardHeaders,
    body: hasBody ? await request.arrayBuffer() : undefined,
  });

  const respHeaders = new Headers(upstreamResp.headers);
  respHeaders.set('X-Content-Type-Options', 'nosniff');
  respHeaders.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  return new Response(upstreamResp.body, {
    status: upstreamResp.status,
    statusText: upstreamResp.statusText,
    headers: respHeaders,
  });
}

export async function handleCloudflareApiRequest(
  context: CloudflarePagesContext,
  testDeps?: EdgeHandlerTestDeps
): Promise<Response> {
  const { request, env } = context;
  const reqUrl = new URL(request.url);
  const pathname =
    reqUrl.pathname.length > 1 && reqUrl.pathname.endsWith('/')
      ? reqUrl.pathname.slice(0, -1)
      : reqUrl.pathname;
  const method = request.method.toUpperCase();

  const authDeps: EdgeAuthDeps = {
    projectId: env?.FIREBASE_PROJECT_ID || undefined,
    databaseId: env?.FIRESTORE_DATABASE_ID || undefined,
    ...testDeps?.authDeps,
  };
  const metadataDeps: EdgePartnerMetadataDeps = {
    ...testDeps?.metadataDeps,
  };

  try {
    // 1. POST /api/staff/verify-session
    if (pathname === '/api/staff/verify-session') {
      if (method !== 'POST') {
        return buildMethodNotAllowed(method, ['POST']);
      }
      const caller = await verifyFirebaseIdTokenEdge(
        request.headers.get('authorization'),
        authDeps
      );
      const staffDoc = await fetchStaffRecordViaFirestoreRest(
        caller.uid,
        caller.rawToken,
        authDeps
      );

      if (staffDoc) {
        if (
          staffDoc.uid !== caller.uid ||
          (staffDoc.email && staffDoc.email.toLowerCase() !== caller.email)
        ) {
          throw new EdgeHttpError(
            403,
            'STAFF_IDENTITY_MISMATCH',
            'Staff record identity does not match authenticated user.'
          );
        }
        if (staffDoc.status !== 'active') {
          return buildJsonResponse(403, {
            authorized: false,
            status: 'suspended',
            code: 'STAFF_SUSPENDED',
            error: 'Your staff account has been suspended.',
            refreshRequired: false,
          });
        }
        return buildJsonResponse(200, {
          authorized: true,
          status: 'active',
          mode: 'firestore_rules_rbac',
          code: 'ADMIN_IAM_REQUIRED',
          error: 'Firestore Security Rules RBAC active (Spark Tier).',
          staff: staffDoc,
          claims: buildClaimsSummary(staffDoc),
          refreshRequired: false,
        });
      }

      if (caller.email === PRIMARY_OWNER_EMAIL) {
        const ownerRecord: EdgeStaffRecord = {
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
        return buildJsonResponse(200, {
          authorized: true,
          status: 'active',
          mode: 'firestore_rules_rbac',
          code: 'ADMIN_IAM_REQUIRED',
          error: 'Firestore Security Rules RBAC active (Spark Tier).',
          staff: ownerRecord,
          claims: buildClaimsSummary(ownerRecord),
          refreshRequired: false,
        });
      }

      const hasPendingInvite = await hasActiveInviteViaFirestoreRest(
        caller.email,
        caller.rawToken,
        authDeps
      );
      if (hasPendingInvite) {
        return buildJsonResponse(200, {
          authorized: true,
          status: 'active',
          mode: 'firestore_rules_rbac',
          code: 'ADMIN_IAM_REQUIRED',
          error: 'Firestore Security Rules RBAC active for invited staff claim.',
          staff: null,
          claims: null,
          invitePendingClaim: true,
          refreshRequired: false,
        });
      }

      return buildJsonResponse(403, {
        authorized: false,
        status: 'unauthorized',
        code: 'STAFF_UNAUTHORIZED',
        error: 'Account is not authorized for Manjaro Wildlife Eco Camp staff access.',
        refreshRequired: false,
      });
    }

    // 2. POST /api/staff/sync and POST /api/staff/sync-claims
    if (pathname === '/api/staff/sync' || pathname === '/api/staff/sync-claims') {
      if (method !== 'POST') {
        return buildMethodNotAllowed(method, ['POST']);
      }
      const { caller, staff: callerStaff } = await verifyEdgeStaffCaller(
        request.headers.get('authorization'),
        { requirePrimaryOwner: true },
        authDeps
      );
      const body = await readJsonBodySafe(request);
      const rawUid = typeof body.uid === 'string' ? body.uid.trim() : '';

      let targetUid = rawUid;
      if (!targetUid) {
        if (pathname === '/api/staff/sync') {
          targetUid = caller.uid;
        } else {
          throw new EdgeHttpError(400, 'INVALID_ID', 'Invalid staff UID.');
        }
      }

      if (!isValidFirestoreId(targetUid)) {
        throw new EdgeHttpError(400, 'INVALID_ID', 'Invalid staff UID.');
      }

      let targetStaff =
        targetUid === caller.uid
          ? callerStaff
          : await fetchStaffRecordViaFirestoreRest(targetUid, caller.rawToken, authDeps);

      if (!targetStaff) {
        throw new EdgeHttpError(
          404,
          'STAFF_NOT_FOUND',
          'Staff record not found in Firestore.'
        );
      }

      return buildJsonResponse(200, {
        ok: true,
        synced: true,
        mode: 'firestore_rules_rbac',
        uid: targetUid,
        staff: targetStaff,
        claims: buildClaimsSummary(targetStaff),
      });
    }

    // 3. POST /api/staff/fetch-metadata and POST /api/admin/partners/fetch-metadata
    if (
      pathname === '/api/staff/fetch-metadata' ||
      pathname === '/api/admin/partners/fetch-metadata'
    ) {
      if (method !== 'POST') {
        return buildMethodNotAllowed(method, ['POST']);
      }
      await verifyEdgeStaffCaller(
        request.headers.get('authorization'),
        { requireContentManager: true },
        authDeps
      );
      const body = await readJsonBodySafe(request);
      const rawUrl = typeof body.websiteUrl === 'string' ? body.websiteUrl : '';
      const result = await fetchPartnerWebsiteMetadataEdge(rawUrl, metadataDeps);
      return buildJsonResponse(200, result);
    }

    // 3b. Translation API (handles server-side Gemini API translation on Edge before proxy)
    if (pathname === '/api/translate/status') {
      if (method !== 'GET') {
        return buildMethodNotAllowed(method, ['GET']);
      }
      return buildJsonResponse(200, getEdgeTranslationStatus(env));
    }

    if (pathname === '/api/translate') {
      if (method !== 'POST') {
        return buildMethodNotAllowed(method, ['POST']);
      }
      const edgeStatus = getEdgeTranslationStatus(env);
      const proxyOriginForTranslate = resolveOptionalProxyOrigin(env?.API_ORIGIN, reqUrl);
      if (!edgeStatus.configured && proxyOriginForTranslate) {
        const fetchImpl = testDeps?.authDeps?.fetchImpl ?? fetch;
        return await forwardToBackendOrigin(request, proxyOriginForTranslate, fetchImpl);
      }
      const body = await readJsonBodySafe(request, 128 * 1024);
      const fetchImpl = testDeps?.translationFetchImpl ?? testDeps?.authDeps?.fetchImpl ?? fetch;
      const result = await handleEdgeTranslate(body, env, fetchImpl);
      return buildJsonResponse(200, result);
    }

    // 4. Optional backend proxy if API_ORIGIN is configured
    const proxyOrigin = resolveOptionalProxyOrigin(env?.API_ORIGIN, reqUrl);
    if (proxyOrigin) {
      const fetchImpl = testDeps?.authDeps?.fetchImpl ?? fetch;
      return await forwardToBackendOrigin(request, proxyOrigin, fetchImpl);
    }

    if (pathname === '/api/enquiries/notify') {
      if (method !== 'POST') {
        return buildMethodNotAllowed(method, ['POST']);
      }
      await readJsonBodySafe(request);
      return buildJsonResponse(200, {
        ok: true,
        delivery: {
          status: 'unconfigured',
          detail:
            'Automated email provider is not configured on this static edge deployment.',
          deliveredAt: null,
        },
      });
    }

    // 5. Staff mutation endpoints when running on static Cloudflare Pages without API_ORIGIN
    if (
      pathname === '/api/staff/invite' ||
      pathname === '/api/staff/invite/update' ||
      pathname === '/api/staff/invite/delete' ||
      pathname === '/api/staff/update' ||
      pathname === '/api/staff/delete'
    ) {
      if (method !== 'POST') {
        return buildMethodNotAllowed(method, ['POST']);
      }
      await verifyEdgeStaffCaller(
        request.headers.get('authorization'),
        { requirePrimaryOwner: true },
        authDeps
      );
      return buildJsonResponse(503, {
        error:
          'Custom claims API requires a Blaze Node.js backend. Firestore Security Rules RBAC is actively handling staff updates directly.',
        code: 'ADMIN_IAM_REQUIRED',
      });
    }

    return buildJsonResponse(404, {
      error: 'API endpoint not found.',
      code: 'NOT_FOUND',
    });
  } catch (err) {
    return handleEdgeError(err);
  }
}

export async function onRequest(context: CloudflarePagesContext): Promise<Response> {
  return handleCloudflareApiRequest(context);
}
