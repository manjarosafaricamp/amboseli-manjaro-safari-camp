import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  AuthorizationError,
  deleteStaffAccountByOwner,
  deleteStaffInviteByOwner,
  issueStaffInviteByOwner,
  syncStaffClaimsByOwner,
  updateStaffAccountByOwner,
  updateStaffInviteByOwner,
  verifyAndSyncCallerSession,
  verifyBearerToken,
  type StaffAuthDeps,
} from './server/staffAuthService.ts';
import { isAdminIamOrCredentialError } from './server/firebaseAdmin.ts';

const PUBLIC_SITEMAP_ROUTES = [
  { path: '/', changefreq: 'weekly', priority: '1.0' },
  { path: '/about', changefreq: 'monthly', priority: '0.8' },
  { path: '/accommodation', changefreq: 'weekly', priority: '0.9' },
  { path: '/our-camp', changefreq: 'weekly', priority: '0.9' },
  { path: '/experiences', changefreq: 'monthly', priority: '0.7' },
  { path: '/dining', changefreq: 'monthly', priority: '0.7' },
  { path: '/gallery', changefreq: 'weekly', priority: '0.8' },
  { path: '/location', changefreq: 'monthly', priority: '0.8' },
  { path: '/contact', changefreq: 'monthly', priority: '0.9' },
] as const;

function resolveSiteOrigin(req: express.Request): string {
  const configured = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (configured && /^https?:\/\/[^/\s]+/i.test(configured) && !configured.includes('MY_APP_URL')) {
    return configured;
  }
  const forwardedHost = (req.get('x-forwarded-host') || req.get('host') || 'localhost:3000').split(',')[0].trim();
  const forwardedProto = (req.get('x-forwarded-proto') || req.protocol || 'https').split(',')[0].trim();
  return `${forwardedProto}://${forwardedHost}`;
}

function handleRouteError(res: express.Response, err: unknown): void {
  if (err instanceof AuthorizationError) {
    res.status(err.statusCode).json({
      error: err.message,
      code: err.code,
    });
    return;
  }

  if (isAdminIamOrCredentialError(err)) {
    res.status(503).json({
      error:
        'Firebase Admin SDK IAM permissions (roles/datastore.user and roles/firebaseauth.admin) or Blaze project upgrade are required in Google Cloud before custom claims can be issued from this server.',
      code: 'ADMIN_IAM_REQUIRED',
    });
    return;
  }

  console.error('Staff authorization service error:', err instanceof Error ? err.message : 'Unknown error');
  res.status(500).json({
    error: 'Internal staff authorization service error.',
    code: 'INTERNAL_ERROR',
  });
}

export function createApp(deps?: StaffAuthDeps): express.Express {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '32kb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Dynamic robots.txt & sitemap.xml for custom domains and search crawlers
  app.get('/robots.txt', (req, res) => {
    const origin = resolveSiteOrigin(req);
    res.type('text/plain');
    res.send(
      [
        'User-agent: *',
        'Allow: /',
        'Disallow: /admin',
        'Disallow: /api/',
        '',
        `Sitemap: ${origin}/sitemap.xml`,
        '',
      ].join('\n')
    );
  });

  app.get('/sitemap.xml', (req, res) => {
    const origin = resolveSiteOrigin(req);
    const urlsXml = PUBLIC_SITEMAP_ROUTES.map(
      (entry) =>
        `  <url>\n    <loc>${origin}${entry.path}</loc>\n    <changefreq>${entry.changefreq}</changefreq>\n    <priority>${entry.priority}</priority>\n  </url>`
    ).join('\n');

    res.type('application/xml');
    res.send(
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urlsXml}\n</urlset>\n`
    );
  });

  // Authenticated caller verifies session / claims from authoritative Firestore doc
  app.post('/api/staff/verify-session', async (req, res) => {
    try {
      const caller = await verifyBearerToken(req.headers.authorization, deps?.auth);
      const result = await verifyAndSyncCallerSession(caller, deps);
      if (!result.authorized) {
        res.status(403).json({
          error:
            result.status === 'suspended'
              ? 'Your staff account has been suspended.'
              : 'Account is not authorized for Manjaro Wildlife Eco Camp staff access.',
          code: result.status === 'suspended' ? 'STAFF_SUSPENDED' : 'STAFF_UNAUTHORIZED',
          ...result,
        });
        return;
      }
      res.json(result);
    } catch (err) {
      if (isAdminIamOrCredentialError(err)) {
        res.status(200).json({
          authorized: false,
          status: 'iam_unavailable',
          code: 'ADMIN_IAM_REQUIRED',
          error:
            'Firebase Admin SDK IAM permissions (roles/datastore.user and roles/firebaseauth.admin) or Blaze project upgrade are required in Google Cloud before custom claims can be issued from this server.',
          refreshRequired: false,
        });
        return;
      }
      handleRouteError(res, err);
    }
  });

  // Owner-only: Issue new single-use staff invitation
  app.post('/api/staff/invite', async (req, res) => {
    try {
      const caller = await verifyBearerToken(req.headers.authorization, deps?.auth);
      const body = (req.body ?? {}) as Record<string, unknown>;
      const created = await issueStaffInviteByOwner(
        caller,
        {
          email: body.email,
          displayName: body.displayName,
          role: body.role,
          permissions: body.permissions as Record<string, boolean> | undefined,
        },
        deps
      );
      res.status(201).json(created);
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  // Owner-only: Update pending/suspended invitation
  app.post('/api/staff/invite/update', async (req, res) => {
    try {
      const caller = await verifyBearerToken(req.headers.authorization, deps?.auth);
      const body = (req.body ?? {}) as Record<string, unknown>;
      await updateStaffInviteByOwner(
        caller,
        String(body.inviteId || ''),
        {
          displayName: body.displayName,
          role: body.role,
          permissions: body.permissions as Record<string, boolean> | undefined,
          status: body.status,
        },
        deps
      );
      res.json({ ok: true });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  // Owner-only: Delete invitation
  app.post('/api/staff/invite/delete', async (req, res) => {
    try {
      const caller = await verifyBearerToken(req.headers.authorization, deps?.auth);
      const body = (req.body ?? {}) as Record<string, unknown>;
      await deleteStaffInviteByOwner(caller, String(body.inviteId || ''), deps);
      res.json({ ok: true });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  // Owner-only: Update staff role/permissions/status and immediately sync/revoke custom claims
  app.post('/api/staff/update', async (req, res) => {
    try {
      const caller = await verifyBearerToken(req.headers.authorization, deps?.auth);
      const body = (req.body ?? {}) as Record<string, unknown>;
      const result = await updateStaffAccountByOwner(
        caller,
        String(body.uid || ''),
        {
          displayName: body.displayName,
          role: body.role,
          permissions: body.permissions as Record<string, boolean> | undefined,
          status: body.status,
        },
        deps
      );
      res.json(result);
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  // Owner-only: Delete staff account, revoke all matching invites, clear claims, revoke refresh tokens
  app.post('/api/staff/delete', async (req, res) => {
    try {
      const caller = await verifyBearerToken(req.headers.authorization, deps?.auth);
      const body = (req.body ?? {}) as Record<string, unknown>;
      const result = await deleteStaffAccountByOwner(caller, String(body.uid || ''), deps);
      res.json(result);
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  // Owner-only: Force re-sync custom claims from authoritative Firestore /staff/{uid}
  app.post('/api/staff/sync-claims', async (req, res) => {
    try {
      const caller = await verifyBearerToken(req.headers.authorization, deps?.auth);
      const body = (req.body ?? {}) as Record<string, unknown>;
      const result = await syncStaffClaimsByOwner(caller, String(body.uid || ''), deps);
      res.json(result);
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.all('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.', code: 'NOT_FOUND' });
  });

  return app;
}

async function startServer(): Promise<void> {
  const app = createApp();
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir, { index: false }));
    app.get(/^(?!\/api\/).*/, (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Production build not found.');
      }
    });
  }

  const port = isProd ? Number(process.env.PORT) || 3000 : 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Manjaro Wildlife Eco Camp server listening on http://0.0.0.0:${port}`);
  });
}

const isDirectEntrypoint =
  typeof process.argv[1] === 'string' &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectEntrypoint && process.env.MANJARO_DISABLE_LISTEN !== '1') {
  void startServer();
}
