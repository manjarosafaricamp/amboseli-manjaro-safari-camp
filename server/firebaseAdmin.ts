import fs from 'node:fs';
import path from 'node:path';
import { getApp, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';

interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId?: string;
  storageBucket?: string;
}

function loadAppletConfig(): FirebaseAppletConfig {
  const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  const raw = fs.readFileSync(configPath, 'utf8');
  const parsed = JSON.parse(raw) as FirebaseAppletConfig;

  if (
    !parsed.projectId ||
    parsed.projectId === 'remixed-project-id' ||
    parsed.firestoreDatabaseId === 'remixed-firestore-database-id'
  ) {
    throw new Error(
      'Firebase project configuration contains placeholder values. Provision Firebase before initializing the Admin SDK.'
    );
  }

  return parsed;
}

const appletConfig = loadAppletConfig();

const adminApp: App = getApps().length
  ? getApp()
  : initializeApp({
      projectId: appletConfig.projectId,
    });

export const adminAuth: Auth = getAuth(adminApp);

export const adminDb: Firestore =
  appletConfig.firestoreDatabaseId && appletConfig.firestoreDatabaseId !== '(default)'
    ? getFirestore(adminApp, appletConfig.firestoreDatabaseId)
    : getFirestore(adminApp);

export const FIREBASE_PROJECT_ID = appletConfig.projectId;
export const FIRESTORE_DATABASE_ID = appletConfig.firestoreDatabaseId || '(default)';

function collectErrorDetails(
  err: unknown,
  depth = 0,
  seen = new Set<unknown>()
): { codes: Array<string | number>; messages: string[] } {
  const codes: Array<string | number> = [];
  const messages: string[] = [];
  if (!err || depth > 3 || seen.has(err)) {
    return { codes, messages };
  }
  seen.add(err);

  if (typeof err === 'string') {
    messages.push(err);
    return { codes, messages };
  }

  if (err instanceof Error && err.message) {
    messages.push(err.message);
  }

  if (typeof err === 'object') {
    const record = err as Record<string, unknown>;
    if (typeof record.code === 'string' || typeof record.code === 'number') {
      codes.push(record.code);
    }
    if (typeof record.status === 'string' || typeof record.status === 'number') {
      codes.push(record.status);
    }
    if (typeof record.message === 'string') {
      messages.push(record.message);
    }
    if (typeof record.details === 'string') {
      messages.push(record.details);
    }
    if (record.errorInfo) {
      const nested = collectErrorDetails(record.errorInfo, depth + 1, seen);
      codes.push(...nested.codes);
      messages.push(...nested.messages);
    }
    if (record.cause) {
      const nested = collectErrorDetails(record.cause, depth + 1, seen);
      codes.push(...nested.codes);
      messages.push(...nested.messages);
    }
  }

  return { codes, messages };
}

export function isAdminIamOrCredentialError(err: unknown): boolean {
  const { codes, messages } = collectErrorDetails(err);
  const normalizedCodes = new Set(codes.map((c) => String(c).trim()));
  const combinedMessage = messages.join('\n').toLowerCase();

  if (
    normalizedCodes.has('7') ||
    normalizedCodes.has('16') ||
    normalizedCodes.has('PERMISSION_DENIED') ||
    normalizedCodes.has('UNAUTHENTICATED') ||
    normalizedCodes.has('SERVICE_DISABLED') ||
    normalizedCodes.has('auth/insufficient-permission') ||
    normalizedCodes.has('auth/project-not-found')
  ) {
    return true;
  }

  return (
    combinedMessage.includes('permission_denied') ||
    combinedMessage.includes('insufficient-permission') ||
    combinedMessage.includes('insufficient permission') ||
    combinedMessage.includes('identitytoolkit.googleapis.com') ||
    combinedMessage.includes('console.developers.google.com/apis/api/identitytoolkit') ||
    combinedMessage.includes('api has not been used in project') ||
    combinedMessage.includes('service_disabled') ||
    combinedMessage.includes('iam_permission_denied') ||
    combinedMessage.includes('iam.serviceaccounts') ||
    combinedMessage.includes('could not load the default credentials') ||
    combinedMessage.includes('unable to detect a project id') ||
    combinedMessage.includes('failed to determine service account') ||
    combinedMessage.includes('firestore.googleapis.com')
  );
}
