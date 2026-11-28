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

export function isAdminIamOrCredentialError(err: unknown): boolean {
  const message = err instanceof Error ? err.message : String(err);
  const code = (err as { code?: string | number })?.code;
  return (
    code === 7 ||
    code === 'PERMISSION_DENIED' ||
    code === 'auth/insufficient-permission' ||
    message.includes('PERMISSION_DENIED') ||
    message.includes('insufficient-permission') ||
    message.includes('Could not load the default credentials') ||
    message.includes('Unable to detect a Project Id')
  );
}
