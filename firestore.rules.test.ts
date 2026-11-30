import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { deleteApp, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  Timestamp,
  collection,
  connectFirestoreEmulator,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  query,
  serverTimestamp,
  setDoc,
  terminate,
  updateDoc,
  where,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';

const PRIMARY_OWNER_EMAIL = 'manjarowildlife@gmail.com';
const TEST_PROJECT_ID = 'demo-manjaro-wildlife';
const TARGET_DATABASE_ID = 'ai-studio-edf25764-5d8a-419e-9485-7089e36984c2';

type MockUserToken = Parameters<typeof connectFirestoreEmulator>[3] extends
  | { mockUserToken?: infer T }
  | undefined
  ? T
  : never;

const PERMS = {
  owner: {
    canEditContent: true,
    canManageMedia: true,
    canManageBookings: true,
    canManageSeo: true,
    canManageStaff: true,
  },
  websiteAdminDefault: {
    canEditContent: true,
    canManageMedia: true,
    canManageBookings: false,
    canManageSeo: true,
    canManageStaff: false,
  },
  websiteAdminNoSeoNoMedia: {
    canEditContent: true,
    canManageMedia: false,
    canManageBookings: false,
    canManageSeo: false,
    canManageStaff: false,
  },
  bookingManagerEnabled: {
    canEditContent: false,
    canManageMedia: false,
    canManageBookings: true,
    canManageSeo: false,
    canManageStaff: false,
  },
  bookingManagerDisabled: {
    canEditContent: false,
    canManageMedia: false,
    canManageBookings: false,
    canManageSeo: false,
    canManageStaff: false,
  },
  galleryManager: {
    canEditContent: false,
    canManageMedia: true,
    canManageBookings: false,
    canManageSeo: false,
    canManageStaff: false,
  },
} as const;

function futureTimestamp(days = 7) {
  return Timestamp.fromMillis(Date.now() + days * 24 * 60 * 60 * 1000);
}

function pastTimestamp(minutes = 10) {
  return Timestamp.fromMillis(Date.now() - minutes * 60 * 1000);
}

function parseHostPort(raw: string): { host: string; port: number } {
  const url = new URL(`http://${raw}`);
  const host = url.hostname === '0.0.0.0' ? '127.0.0.1' : url.hostname;
  const port = Number(url.port || '80');
  if (!host || !Number.isInteger(port)) {
    throw new Error(`Invalid emulator host/port string: ${raw}`);
  }
  return { host, port };
}

async function resolveFirestoreEmulatorHostPort(): Promise<{ host: string; port: number }> {
  if (process.env.FIRESTORE_EMULATOR_HOST) {
    return parseHostPort(process.env.FIRESTORE_EMULATOR_HOST);
  }
  if (process.env.FIREBASE_EMULATOR_HUB) {
    const hub = parseHostPort(process.env.FIREBASE_EMULATOR_HUB);
    const res = await fetch(`http://${hub.host}:${hub.port}/emulators`);
    if (!res.ok) {
      throw new Error(`Failed to query Firebase Emulator Hub at ${hub.host}:${hub.port}`);
    }
    const data = (await res.json()) as {
      firestore?: { host?: string; port?: number };
    };
    if (data.firestore?.host && data.firestore?.port) {
      const host = data.firestore.host === '0.0.0.0' ? '127.0.0.1' : data.firestore.host;
      return { host, port: data.firestore.port };
    }
  }
  throw new Error(
    'Refusing to run: FIRESTORE_EMULATOR_HOST / FIREBASE_EMULATOR_HUB is not set. Run via `npm run test:firestore-rules`.'
  );
}

async function clearNamedDatabase(host: string, port: number): Promise<void> {
  const url = `http://${host}:${port}/emulator/v1/projects/${TEST_PROJECT_ID}/databases/${encodeURIComponent(TARGET_DATABASE_ID)}/documents`;
  const resp = await fetch(url, { method: 'DELETE' });
  if (!resp.ok) {
    throw new Error(`Failed to clear emulated named database ${TARGET_DATABASE_ID}: ${await resp.text()}`);
  }
}

async function runFirestoreRulesTests() {
  if (!TEST_PROJECT_ID.startsWith('demo-')) {
    throw new Error(`Test project ID must use the offline demo- prefix, got: ${TEST_PROJECT_ID}`);
  }
  if (process.env.GCLOUD_PROJECT && process.env.GCLOUD_PROJECT !== TEST_PROJECT_ID) {
    throw new Error(
      `Emulator CLI project (${process.env.GCLOUD_PROJECT}) does not match TEST_PROJECT_ID (${TEST_PROJECT_ID}). Run with --project ${TEST_PROJECT_ID}.`
    );
  }

  const rules = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
  const testEnv: RulesTestEnvironment = await initializeTestEnvironment({
    projectId: TEST_PROJECT_ID,
    firestore: { rules },
  });

  const { host, port } = await resolveFirestoreEmulatorHostPort();
  const openedClients: Array<{ app: FirebaseApp; db: Firestore }> = [];

  const createNamedDbClient = (label: string, mockUserToken?: MockUserToken): Firestore => {
    const app = initializeApp(
      { projectId: TEST_PROJECT_ID },
      `rules_${label}_${Date.now()}_${Math.random()}`
    );
    const db = getFirestore(app, TARGET_DATABASE_ID);
    connectFirestoreEmulator(db, host, port, mockUserToken ? { mockUserToken } : undefined);
    openedClients.push({ app, db });
    return db;
  };

  const withNamedDbSecurityRulesDisabled = async (
    fn: (db: Firestore) => Promise<void>
  ): Promise<void> => {
    const app = initializeApp(
      { projectId: TEST_PROJECT_ID },
      `rules_admin_${Date.now()}_${Math.random()}`
    );
    const db = getFirestore(app, TARGET_DATABASE_ID);
    connectFirestoreEmulator(db, host, port, { mockUserToken: 'owner' });
    try {
      await fn(db);
    } finally {
      await terminate(db).catch(() => undefined);
      await deleteApp(app).catch(() => undefined);
    }
  };

  const asAnon = () => createNamedDbClient('anon');
  const asUser = (uid: string, email: string, emailVerified = true) =>
    createNamedDbClient(uid, {
      sub: uid,
      user_id: uid,
      email,
      email_verified: emailVerified,
    });

  try {
    await clearNamedDatabase(host, port);

    // -------------------------------------------------------------------------
    // Seed baseline data using rules-disabled owner token on TARGET_DATABASE_ID
    // -------------------------------------------------------------------------
    await withNamedDbSecurityRulesDisabled(async (db) => {
      await setDoc(doc(db, 'staff', 'owner_uid'), {
        uid: 'owner_uid',
        email: PRIMARY_OWNER_EMAIL,
        displayName: 'Camp Owner',
        role: 'OWNER',
        permissions: PERMS.owner,
        status: 'active',
        authVersion: 1,
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      });

      await setDoc(doc(db, 'staff', 'web_admin_uid'), {
        uid: 'web_admin_uid',
        email: 'webadmin@manjaro.test',
        displayName: 'Web Admin',
        role: 'WEBSITE_ADMIN',
        permissions: PERMS.websiteAdminDefault,
        status: 'active',
        authVersion: 1,
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      });

      await setDoc(doc(db, 'staff', 'web_admin_restricted_uid'), {
        uid: 'web_admin_restricted_uid',
        email: 'webadmin.restricted@manjaro.test',
        displayName: 'Restricted Web Admin',
        role: 'WEBSITE_ADMIN',
        permissions: PERMS.websiteAdminNoSeoNoMedia,
        status: 'active',
        authVersion: 1,
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      });

      await setDoc(doc(db, 'staff', 'booking_mgr_uid'), {
        uid: 'booking_mgr_uid',
        email: 'booking@manjaro.test',
        displayName: 'Booking Manager',
        role: 'BOOKING_MANAGER',
        permissions: PERMS.bookingManagerEnabled,
        status: 'active',
        authVersion: 1,
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      });

      await setDoc(doc(db, 'staff', 'booking_disabled_uid'), {
        uid: 'booking_disabled_uid',
        email: 'booking.disabled@manjaro.test',
        displayName: 'Disabled Booking Manager',
        role: 'BOOKING_MANAGER',
        permissions: PERMS.bookingManagerDisabled,
        status: 'active',
        authVersion: 1,
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      });

      await setDoc(doc(db, 'staff', 'gallery_mgr_uid'), {
        uid: 'gallery_mgr_uid',
        email: 'gallery@manjaro.test',
        displayName: 'Gallery Manager',
        role: 'GALLERY_MANAGER',
        permissions: PERMS.galleryManager,
        status: 'active',
        authVersion: 1,
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      });

      await setDoc(doc(db, 'staff', 'suspended_uid'), {
        uid: 'suspended_uid',
        email: 'suspended@manjaro.test',
        displayName: 'Suspended Admin',
        role: 'WEBSITE_ADMIN',
        permissions: PERMS.websiteAdminDefault,
        status: 'suspended',
        authVersion: 2,
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      });

      await setDoc(doc(db, 'siteContent', 'hero'), {
        sectionKey: 'hero',
        published: true,
        data: {
          headline: 'Manjaro Wildlife Eco Camp',
          videoUrl: '',
          fallbackImageUrl: 'https://cdn.example.com/hero.jpg',
        },
        updatedAt: Timestamp.now(),
      });
      await setDoc(doc(db, 'siteContent', 'dining'), {
        sectionKey: 'dining',
        published: false,
        data: {
          headline: 'Draft Dining',
          heroImageUrl: 'https://cdn.example.com/dining.jpg',
        },
        updatedAt: Timestamp.now(),
      });

      await setDoc(doc(db, 'accommodations', 'suite_pub'), {
        name: 'Kilimanjaro Suite',
        description: 'Luxury eco-tented residence overlooking Amboseli plains.',
        capacityAdults: 2,
        capacityChildren: 1,
        imageUrls: ['https://cdn.example.com/suite.jpg'],
        published: true,
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      });
      await setDoc(doc(db, 'accommodations', 'suite_draft'), {
        name: 'Draft Suite',
        description: 'Unpublished suite description long enough to pass.',
        capacityAdults: 2,
        capacityChildren: 0,
        imageUrls: ['https://cdn.example.com/draft-suite.jpg'],
        published: false,
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      });

      await setDoc(doc(db, 'experiences', 'exp_pub'), {
        title: 'Sunset Bush Walk',
        category: 'Nature Walks',
        description: 'Guided conservation walk along Amboseli acacia ridges.',
        imageUrl: 'https://cdn.example.com/exp-pub.jpg',
        verifiedByManagement: true,
        published: true,
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      });
      await setDoc(doc(db, 'experiences', 'exp_draft'), {
        title: 'Draft Experience',
        category: 'Night Drives',
        description: 'Draft experience description not yet approved for public display.',
        imageUrl: 'https://cdn.example.com/exp-draft.jpg',
        verifiedByManagement: false,
        published: false,
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      });

      await setDoc(doc(db, 'gallery', 'gal_pub'), {
        title: 'Sunset Elephants',
        category: 'Wildlife',
        mediaType: 'image',
        url: 'https://cdn.example.com/elephants.jpg',
        published: true,
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      });
      await setDoc(doc(db, 'gallery', 'gal_draft'), {
        title: 'Draft Gallery Item',
        category: 'Wildlife',
        mediaType: 'image',
        url: 'https://cdn.example.com/draft-elephants.jpg',
        published: false,
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      });

      await setDoc(doc(db, 'enquiries', 'enq_seed'), {
        guestName: 'Jane Safari',
        email: 'jane@guest.test',
        telephone: '+254700000001',
        arrivalDate: '2026-12-01',
        departureDate: '2026-12-05',
        adults: 2,
        children: 0,
        status: 'new',
        internalNotes: '',
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      });
      await setDoc(doc(db, 'enquiries', 'enq_archived'), {
        guestName: 'Archived Guest',
        email: 'archived@guest.test',
        telephone: '+254700000002',
        arrivalDate: '2026-11-01',
        departureDate: '2026-11-04',
        adults: 2,
        children: 0,
        status: 'archived',
        internalNotes: 'Completed stay',
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      });
    });

    const ownerDb = asUser('owner_uid', PRIMARY_OWNER_EMAIL, true);
    const webAdminDb = asUser('web_admin_uid', 'webadmin@manjaro.test', true);
    const webAdminRestrictedDb = asUser(
      'web_admin_restricted_uid',
      'webadmin.restricted@manjaro.test',
      true
    );
    const bookingMgrDb = asUser('booking_mgr_uid', 'booking@manjaro.test', true);
    const bookingDisabledDb = asUser('booking_disabled_uid', 'booking.disabled@manjaro.test', true);
    const galleryMgrDb = asUser('gallery_mgr_uid', 'gallery@manjaro.test', true);
    const suspendedDb = asUser('suspended_uid', 'suspended@manjaro.test', true);
    const unverifiedOwnerDb = asUser('fake_owner_uid', PRIMARY_OWNER_EMAIL, false);
    const anonDb = asAnon();

    // -------------------------------------------------------------------------
    // 0. Named-Database Rules Enforcement Canary (Fail-Closed Against Open Rules)
    // -------------------------------------------------------------------------
    await assertSucceeds(getDoc(doc(anonDb, 'test', 'connection')));
    await assertFails(getDoc(doc(anonDb, '__rules_canary__', 'open_rules_probe')));
    await assertFails(
      setDoc(doc(anonDb, '__rules_canary__', 'open_rules_probe'), {
        openRulesCheck: true,
      })
    );
    console.log(
      `✓ 0. Named database "${TARGET_DATABASE_ID}" enforces firestore.rules (not open-rules)`
    );

    // -------------------------------------------------------------------------
    // 1. Public Read Access (published allowed, unpublished denied) & ID hygiene
    // -------------------------------------------------------------------------
    await assertSucceeds(getDoc(doc(anonDb, 'siteContent', 'hero')));
    await assertFails(getDoc(doc(anonDb, 'siteContent', 'dining')));
    await assertSucceeds(getDoc(doc(anonDb, 'accommodations', 'suite_pub')));
    await assertFails(getDoc(doc(anonDb, 'accommodations', 'suite_draft')));
    await assertSucceeds(getDoc(doc(anonDb, 'experiences', 'exp_pub')));
    await assertFails(getDoc(doc(anonDb, 'experiences', 'exp_draft')));
    await assertFails(getDocs(collection(anonDb, 'experiences')));
    await assertSucceeds(
      getDocs(query(collection(anonDb, 'experiences'), where('published', '==', true)))
    );
    await assertSucceeds(getDoc(doc(anonDb, 'gallery', 'gal_pub')));
    await assertFails(getDoc(doc(anonDb, 'gallery', 'gal_draft')));
    await assertFails(getDocs(collection(anonDb, 'gallery')));
    await assertSucceeds(
      getDocs(query(collection(anonDb, 'gallery'), where('published', '==', true)))
    );

    // Public visitor cannot create/update/delete media, content, suites, or experiences
    await assertFails(
      setDoc(doc(anonDb, 'gallery', 'gal_anon'), {
        title: 'Anon Inject',
        category: 'Wildlife',
        mediaType: 'image',
        url: 'https://cdn.example.com/a.jpg',
        published: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      updateDoc(doc(anonDb, 'siteContent', 'hero'), {
        published: false,
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(deleteDoc(doc(anonDb, 'accommodations', 'suite_pub')));
    await assertFails(deleteDoc(doc(anonDb, 'experiences', 'exp_pub')));
    await assertFails(deleteDoc(doc(anonDb, 'gallery', 'gal_pub')));

    // Document ID poisoning blocked even for owner
    await assertFails(
      setDoc(doc(ownerDb, 'gallery', 'bad$id'), {
        title: 'Bad ID',
        category: 'Wildlife',
        mediaType: 'image',
        url: 'https://cdn.example.com/badid.jpg',
        published: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    console.log('✓ 1. Public reads restricted to published content; writes & ID poisoning denied');

    // -------------------------------------------------------------------------
    // 2. Enquiries: Public Create Validated, Public Read/Modify Denied, Spoof Rejected
    // -------------------------------------------------------------------------
    await assertFails(getDoc(doc(anonDb, 'enquiries', 'enq_seed')));
    await assertFails(getDocs(collection(anonDb, 'enquiries')));
    await assertFails(
      updateDoc(doc(anonDb, 'enquiries', 'enq_seed'), {
        status: 'responded',
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(deleteDoc(doc(anonDb, 'enquiries', 'enq_seed')));

    await assertSucceeds(
      setDoc(doc(anonDb, 'enquiries', 'enq_valid'), {
        guestName: 'Amina Guest',
        email: 'amina@guest.test',
        telephone: '+254712345678',
        arrivalDate: '2026-12-10',
        departureDate: '2026-12-14',
        adults: 2,
        children: 1,
        status: 'new',
        internalNotes: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );

    // Spoofed status, non-empty internalNotes, shadow field, timestamp spoof, bad email/size
    await assertFails(
      setDoc(doc(anonDb, 'enquiries', 'enq_spoof_status'), {
        guestName: 'Amina Guest',
        email: 'amina@guest.test',
        telephone: '+254712345678',
        arrivalDate: '2026-12-10',
        departureDate: '2026-12-14',
        adults: 2,
        children: 0,
        status: 'responded',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      setDoc(doc(anonDb, 'enquiries', 'enq_spoof_notes'), {
        guestName: 'Amina Guest',
        email: 'amina@guest.test',
        telephone: '+254712345678',
        arrivalDate: '2026-12-10',
        departureDate: '2026-12-14',
        adults: 2,
        children: 0,
        status: 'new',
        internalNotes: 'Approved VIP comp',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      setDoc(doc(anonDb, 'enquiries', 'enq_shadow'), {
        guestName: 'Amina Guest',
        email: 'amina@guest.test',
        telephone: '+254712345678',
        arrivalDate: '2026-12-10',
        departureDate: '2026-12-14',
        adults: 2,
        children: 0,
        status: 'new',
        adminFlag: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      setDoc(doc(anonDb, 'enquiries', 'enq_ts_spoof'), {
        guestName: 'Amina Guest',
        email: 'amina@guest.test',
        telephone: '+254712345678',
        arrivalDate: '2026-12-10',
        departureDate: '2026-12-14',
        adults: 2,
        children: 0,
        status: 'new',
        createdAt: Timestamp.fromMillis(1000),
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      setDoc(doc(anonDb, 'enquiries', 'enq_bad_fields'), {
        guestName: 'A'.repeat(121),
        email: 'not-an-email',
        telephone: '+254712345678',
        arrivalDate: '2026-12-10',
        departureDate: '2026-12-14',
        adults: 2,
        children: 0,
        status: 'new',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    console.log('✓ 2. Public enquiries validated on create and blocked on read/modify/spoofing');

    // -------------------------------------------------------------------------
    // 3. Primary Owner Positive CRUD & Anti-Spoofing / Anti-Demotion Defense
    // -------------------------------------------------------------------------
    await assertFails(getDocs(collection(unverifiedOwnerDb, 'enquiries')));
    await assertFails(
      setDoc(doc(unverifiedOwnerDb, 'siteContent', 'hero'), {
        sectionKey: 'hero',
        published: true,
        data: { headline: 'Spoofed' },
        updatedAt: serverTimestamp(),
      })
    );

    // Non-owner staff cannot promote self or another user to OWNER
    await assertFails(
      updateDoc(doc(webAdminDb, 'staff', 'web_admin_uid'), {
        role: 'OWNER',
        permissions: PERMS.owner,
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      setDoc(doc(galleryMgrDb, 'staff', 'escalated_uid'), {
        uid: 'escalated_uid',
        email: 'escalated@manjaro.test',
        role: 'OWNER',
        permissions: PERMS.owner,
        status: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );

    // Primary owner cannot be demoted, suspended, or deleted even by owner token
    await assertFails(
      updateDoc(doc(ownerDb, 'staff', 'owner_uid'), {
        role: 'BOOKING_MANAGER',
        status: 'suspended',
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(deleteDoc(doc(ownerDb, 'staff', 'owner_uid')));

    // Positive OWNER permissions across every collection
    await assertSucceeds(
      setDoc(doc(ownerDb, 'siteContent', 'about'), {
        sectionKey: 'about',
        published: true,
        data: {
          title: 'About Manjaro',
          heroImageUrl: 'https://cdn.example.com/about-hero.jpg',
        },
        updatedAt: serverTimestamp(),
      })
    );
    await assertSucceeds(
      updateDoc(doc(ownerDb, 'siteContent', 'about'), {
        published: false,
        updatedAt: serverTimestamp(),
      })
    );
    await assertSucceeds(deleteDoc(doc(ownerDb, 'siteContent', 'about')));

    await assertSucceeds(
      setDoc(doc(ownerDb, 'accommodations', 'suite_owner'), {
        name: 'Owner Sanctuary Tent',
        description: 'Private conservation tent with panoramic Kilimanjaro view.',
        capacityAdults: 2,
        capacityChildren: 2,
        imageUrls: ['https://cdn.example.com/owner-tent.jpg'],
        published: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    await assertSucceeds(
      updateDoc(doc(ownerDb, 'accommodations', 'suite_owner'), {
        published: false,
        updatedAt: serverTimestamp(),
      })
    );
    await assertSucceeds(deleteDoc(doc(ownerDb, 'accommodations', 'suite_owner')));

    await assertSucceeds(
      setDoc(doc(ownerDb, 'experiences', 'exp_owner'), {
        title: 'Owner Conservation Briefing',
        category: 'Conservation',
        description: 'Direct evening conversation with camp naturalists.',
        imageUrl: 'https://cdn.example.com/owner-exp.jpg',
        verifiedByManagement: true,
        published: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    await assertSucceeds(
      updateDoc(doc(ownerDb, 'experiences', 'exp_owner'), {
        published: false,
        updatedAt: serverTimestamp(),
      })
    );
    await assertSucceeds(deleteDoc(doc(ownerDb, 'experiences', 'exp_owner')));

    await assertSucceeds(
      setDoc(doc(ownerDb, 'gallery', 'gal_owner'), {
        title: 'Owner Hero Video',
        category: 'Landscapes',
        targetSection: 'hero-video',
        mediaType: 'video',
        url: 'https://cdn.example.com/hero-safari.mp4',
        published: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    await assertSucceeds(
      updateDoc(doc(ownerDb, 'gallery', 'gal_owner'), {
        title: 'Owner Hero Video Updated',
        updatedAt: serverTimestamp(),
      })
    );
    await assertSucceeds(deleteDoc(doc(ownerDb, 'gallery', 'gal_owner')));

    // Owner can read enquiries, update even archived enquiries, and delete enquiries
    await assertSucceeds(getDocs(collection(ownerDb, 'enquiries')));
    await assertSucceeds(
      updateDoc(doc(ownerDb, 'enquiries', 'enq_archived'), {
        internalNotes: 'Reopened and logged by owner',
        updatedAt: serverTimestamp(),
      })
    );
    await assertSucceeds(deleteDoc(doc(ownerDb, 'enquiries', 'enq_valid')));
    console.log('✓ 3. Primary owner verified (positive full CRUD) & protected against spoofing/demotion');

    // -------------------------------------------------------------------------
    // 4. Granular Staff Permissions: WEBSITE_ADMIN
    // -------------------------------------------------------------------------
    await assertFails(getDoc(doc(webAdminDb, 'enquiries', 'enq_seed')));
    await assertFails(getDocs(collection(webAdminDb, 'enquiries')));
    await assertFails(
      updateDoc(doc(webAdminDb, 'enquiries', 'enq_seed'), {
        status: 'reviewing',
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(deleteDoc(doc(webAdminDb, 'siteContent', 'dining')));

    await assertSucceeds(
      setDoc(doc(webAdminDb, 'siteContent', 'welcome'), {
        sectionKey: 'welcome',
        published: true,
        data: { title: 'Welcome', imageUrl: 'https://cdn.example.com/welcome.jpg' },
        updatedAt: serverTimestamp(),
      })
    );
    await assertSucceeds(
      setDoc(doc(webAdminDb, 'siteContent', 'seo'), {
        sectionKey: 'seo',
        published: true,
        data: { canonicalUrl: 'https://manjarowildlife.com' },
        updatedAt: serverTimestamp(),
      })
    );
    // Restricted WEBSITE_ADMIN (canManageMedia: false, canManageSeo: false)
    await assertFails(
      setDoc(doc(webAdminRestrictedDb, 'siteContent', 'seo'), {
        sectionKey: 'seo',
        published: true,
        data: { canonicalUrl: 'https://manjarowildlife.com' },
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      setDoc(doc(webAdminRestrictedDb, 'gallery', 'gal_blocked'), {
        title: 'Blocked Gallery',
        category: 'Wildlife',
        mediaType: 'image',
        url: 'https://cdn.example.com/blocked.jpg',
        published: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(deleteDoc(doc(webAdminRestrictedDb, 'gallery', 'gal_pub')));
    console.log('✓ 4. WEBSITE_ADMIN granular permissions enforced (no enquiries/SEO/media bypass)');

    // -------------------------------------------------------------------------
    // 5. Granular Staff Permissions: BOOKING_MANAGER
    // -------------------------------------------------------------------------
    await assertSucceeds(getDocs(collection(bookingMgrDb, 'enquiries')));
    await assertSucceeds(
      updateDoc(doc(bookingMgrDb, 'enquiries', 'enq_seed'), {
        status: 'reviewing',
        internalNotes: 'Followed up with guest.',
        updatedAt: serverTimestamp(),
      })
    );
    // Booking manager cannot alter archived enquiries or delete enquiries
    await assertFails(
      updateDoc(doc(bookingMgrDb, 'enquiries', 'enq_archived'), {
        status: 'responded',
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(deleteDoc(doc(bookingMgrDb, 'enquiries', 'enq_seed')));
    // Disabled BOOKING_MANAGER must be denied enquiries
    await assertFails(getDoc(doc(bookingDisabledDb, 'enquiries', 'enq_seed')));
    await assertFails(getDocs(collection(bookingDisabledDb, 'enquiries')));
    // BOOKING_MANAGER cannot edit content or gallery
    await assertFails(
      setDoc(doc(bookingMgrDb, 'gallery', 'gal_bm'), {
        title: 'BM Gallery',
        category: 'Wildlife',
        mediaType: 'image',
        url: 'https://cdn.example.com/bm.jpg',
        published: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    console.log('✓ 5. BOOKING_MANAGER granular permissions & archive/delete boundaries enforced');

    // -------------------------------------------------------------------------
    // 6. GALLERY_MANAGER Positive Gallery CRUD & Strict Scope Boundaries
    // -------------------------------------------------------------------------
    await assertSucceeds(getDoc(doc(galleryMgrDb, 'gallery', 'gal_draft')));
    await assertSucceeds(getDocs(collection(galleryMgrDb, 'gallery')));
    await assertSucceeds(
      setDoc(doc(galleryMgrDb, 'gallery', 'gal_mgr_new'), {
        title: 'Giraffe Crossing',
        category: 'Wildlife',
        mediaType: 'image',
        url: 'https://cdn.example.com/giraffe.jpg',
        published: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    await assertSucceeds(
      updateDoc(doc(galleryMgrDb, 'gallery', 'gal_mgr_new'), {
        title: 'Giraffe Crossing at Dawn',
        published: true,
        updatedAt: serverTimestamp(),
      })
    );
    await assertSucceeds(deleteDoc(doc(galleryMgrDb, 'gallery', 'gal_mgr_new')));

    await assertFails(getDocs(collection(galleryMgrDb, 'enquiries')));
    await assertFails(
      setDoc(doc(galleryMgrDb, 'siteContent', 'hero'), {
        sectionKey: 'hero',
        published: true,
        data: { headline: 'Hijacked' },
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      setDoc(doc(galleryMgrDb, 'accommodations', 'suite_gal'), {
        name: 'Hijacked Suite',
        description: 'Gallery manager should not create suites.',
        capacityAdults: 2,
        capacityChildren: 0,
        imageUrls: ['https://cdn.example.com/suite.jpg'],
        published: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      setDoc(doc(galleryMgrDb, 'experiences', 'exp_gal'), {
        title: 'Hijacked Experience',
        category: 'Game Drives',
        description: 'Gallery manager should not create experiences.',
        imageUrl: 'https://cdn.example.com/exp.jpg',
        verifiedByManagement: true,
        published: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    // Even owner cannot create a GALLERY_MANAGER invite/staff record with canEditContent: true
    await assertFails(
      setDoc(doc(ownerDb, 'staffInvites', 'inv_bad_gal'), {
        email: 'badgal@manjaro.test',
        role: 'GALLERY_MANAGER',
        permissions: {
          canEditContent: true,
          canManageMedia: true,
          canManageBookings: false,
          canManageSeo: false,
          canManageStaff: false,
        },
        status: 'active',
        expiresAt: futureTimestamp(7),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    console.log('✓ 6. GALLERY_MANAGER positive CRUD & strict gallery-only boundaries verified');

    // -------------------------------------------------------------------------
    // 7. Suspended Staff Isolation & Self-Unsuspend Defense
    // -------------------------------------------------------------------------
    await assertFails(getDoc(doc(suspendedDb, 'accommodations', 'suite_draft')));
    await assertFails(getDocs(collection(suspendedDb, 'enquiries')));
    await assertFails(
      updateDoc(doc(suspendedDb, 'accommodations', 'suite_pub'), {
        name: 'Tampered Suite',
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      setDoc(doc(suspendedDb, 'gallery', 'gal_susp'), {
        title: 'Suspended Write',
        category: 'Wildlife',
        mediaType: 'image',
        url: 'https://cdn.example.com/susp.jpg',
        published: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      updateDoc(doc(suspendedDb, 'staff', 'suspended_uid'), {
        status: 'active',
        updatedAt: serverTimestamp(),
      })
    );
    console.log('✓ 7. Suspended staff blocked from all staff reads/writes and self-unsuspension');

    // -------------------------------------------------------------------------
    // 8. Media URL & Nested Field Validation (HTTPS-only, Traversal, XSS)
    // -------------------------------------------------------------------------
    for (const badUrl of [
      'javascript:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'blob:https://example.com/123',
      'file:///etc/passwd',
      'http://cdn.example.com/insecure.jpg',
      'https://cdn.example.com/../escape.jpg',
      'https://cdn.example.com/<script>.jpg',
    ]) {
      await assertFails(
        setDoc(doc(galleryMgrDb, 'gallery', 'gal_bad_url'), {
          title: 'Bad Media',
          category: 'Wildlife',
          mediaType: 'image',
          url: badUrl,
          published: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
      await assertFails(
        setDoc(doc(webAdminDb, 'accommodations', 'suite_bad_url'), {
          name: 'Bad Suite',
          description: 'Suite with malicious secondary image URL.',
          capacityAdults: 2,
          capacityChildren: 0,
          imageUrls: ['https://cdn.example.com/valid.jpg', badUrl],
          published: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
      await assertFails(
        setDoc(doc(webAdminDb, 'experiences', 'exp_bad_url'), {
          title: 'Bad Experience',
          category: 'Game Drives',
          description: 'Experience with invalid image URL.',
          imageUrl: badUrl,
          verifiedByManagement: true,
          published: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
      await assertFails(
        setDoc(doc(webAdminDb, 'siteContent', 'hero'), {
          sectionKey: 'hero',
          published: true,
          data: { headline: 'Hero', videoUrl: badUrl },
          updatedAt: serverTimestamp(),
        })
      );
    }
    await assertSucceeds(
      setDoc(doc(webAdminDb, 'experiences', 'exp_good_url'), {
        title: 'Dawn Game Drive',
        category: 'Game Drives',
        description: 'Guided early morning safari drive across Amboseli.',
        imageUrl: '/src/assets/images/hero_amboseli_elephants.jpg',
        verifiedByManagement: true,
        published: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      setDoc(doc(webAdminDb, 'siteContent', 'seo'), {
        sectionKey: 'seo',
        published: true,
        data: { canonicalUrl: 'http://insecure.example.com' },
        updatedAt: serverTimestamp(),
      })
    );
    console.log('✓ 8. Media & nested URL validation rejects unsafe schemes, http://, traversal, and HTML chars');

    // -------------------------------------------------------------------------
    // 9. Staff & StaffInvites Privacy Boundaries
    // -------------------------------------------------------------------------
    const strangerDb = asUser('stranger_uid', 'stranger@manjaro.test', true);
    await assertFails(getDocs(collection(strangerDb, 'staff')));
    await assertFails(getDoc(doc(strangerDb, 'staff', 'owner_uid')));
    await assertFails(getDocs(collection(webAdminDb, 'staff')));
    await assertFails(getDoc(doc(webAdminDb, 'staff', 'booking_mgr_uid')));
    await assertSucceeds(getDoc(doc(webAdminDb, 'staff', 'web_admin_uid')));
    await assertFails(getDocs(collection(strangerDb, 'staffInvites')));
    await assertFails(getDocs(collection(galleryMgrDb, 'staffInvites')));
    console.log('✓ 9. Staff and invite privacy boundaries verified');

    // -------------------------------------------------------------------------
    // 10. Invite Creation, 7-Day Expiration, Single-Use Claiming & Replay Defense
    // -------------------------------------------------------------------------
    await assertFails(
      setDoc(doc(ownerDb, 'staffInvites', 'inv_no_exp'), {
        email: 'newstaff@manjaro.test',
        role: 'BOOKING_MANAGER',
        permissions: PERMS.bookingManagerEnabled,
        status: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      setDoc(doc(ownerDb, 'staffInvites', 'inv_past_exp'), {
        email: 'newstaff@manjaro.test',
        role: 'BOOKING_MANAGER',
        permissions: PERMS.bookingManagerEnabled,
        status: 'active',
        expiresAt: pastTimestamp(5),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      setDoc(doc(ownerDb, 'staffInvites', 'inv_too_long'), {
        email: 'newstaff@manjaro.test',
        role: 'BOOKING_MANAGER',
        permissions: PERMS.bookingManagerEnabled,
        status: 'active',
        expiresAt: futureTimestamp(30),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );

    await assertSucceeds(
      setDoc(doc(ownerDb, 'staffInvites', 'inv_valid_bm'), {
        email: 'claimant@manjaro.test',
        displayName: 'Claimant Manager',
        role: 'BOOKING_MANAGER',
        permissions: PERMS.bookingManagerEnabled,
        status: 'active',
        invitedBy: PRIMARY_OWNER_EMAIL,
        expiresAt: futureTimestamp(7),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );

    await withNamedDbSecurityRulesDisabled(async (db) => {
      await setDoc(doc(db, 'staffInvites', 'inv_expired_claim'), {
        email: 'expired.claimant@manjaro.test',
        displayName: 'Expired Claimant',
        role: 'BOOKING_MANAGER',
        permissions: PERMS.bookingManagerEnabled,
        status: 'active',
        invitedBy: PRIMARY_OWNER_EMAIL,
        expiresAt: pastTimestamp(5),
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      });
    });

    const claimantDb = asUser('claimant_uid', 'claimant@manjaro.test', true);
    const expiredClaimantDb = asUser('expired_claimant_uid', 'expired.claimant@manjaro.test', true);

    // Stranger cannot create /staff/{uid} without invite
    await assertFails(
      setDoc(doc(strangerDb, 'staff', 'stranger_uid'), {
        uid: 'stranger_uid',
        email: 'stranger@manjaro.test',
        role: 'OWNER',
        permissions: PERMS.owner,
        status: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );

    // Stranger cannot read or claim claimant's invite
    await assertFails(getDoc(doc(strangerDb, 'staffInvites', 'inv_valid_bm')));
    {
      const batch = writeBatch(strangerDb);
      batch.set(doc(strangerDb, 'staff', 'stranger_uid'), {
        uid: 'stranger_uid',
        email: 'stranger@manjaro.test',
        displayName: 'Stranger',
        role: 'BOOKING_MANAGER',
        permissions: PERMS.bookingManagerEnabled,
        status: 'active',
        inviteId: 'inv_valid_bm',
        authVersion: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(strangerDb, 'staffInvites', 'inv_valid_bm'), {
        status: 'claimed',
        claimedByUid: 'stranger_uid',
        claimedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await assertFails(batch.commit());
    }

    // Expired invite claim batch must fail
    {
      const batch = writeBatch(expiredClaimantDb);
      batch.set(doc(expiredClaimantDb, 'staff', 'expired_claimant_uid'), {
        uid: 'expired_claimant_uid',
        email: 'expired.claimant@manjaro.test',
        displayName: 'Expired Claimant',
        role: 'BOOKING_MANAGER',
        permissions: PERMS.bookingManagerEnabled,
        status: 'active',
        inviteId: 'inv_expired_claim',
        authVersion: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(expiredClaimantDb, 'staffInvites', 'inv_expired_claim'), {
        status: 'claimed',
        claimedByUid: 'expired_claimant_uid',
        claimedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await assertFails(batch.commit());
    }

    // Claimant attempting privilege escalation (wrong role) must fail
    {
      const batch = writeBatch(claimantDb);
      batch.set(doc(claimantDb, 'staff', 'claimant_uid'), {
        uid: 'claimant_uid',
        email: 'claimant@manjaro.test',
        displayName: 'Escalator',
        role: 'OWNER',
        permissions: PERMS.owner,
        status: 'active',
        inviteId: 'inv_valid_bm',
        authVersion: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(claimantDb, 'staffInvites', 'inv_valid_bm'), {
        status: 'claimed',
        claimedByUid: 'claimant_uid',
        claimedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await assertFails(batch.commit());
    }

    // Valid atomic single-use invite claim succeeds
    {
      const batch = writeBatch(claimantDb);
      batch.set(doc(claimantDb, 'staff', 'claimant_uid'), {
        uid: 'claimant_uid',
        email: 'claimant@manjaro.test',
        displayName: 'Claimant Manager',
        role: 'BOOKING_MANAGER',
        permissions: PERMS.bookingManagerEnabled,
        status: 'active',
        inviteId: 'inv_valid_bm',
        authVersion: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(claimantDb, 'staffInvites', 'inv_valid_bm'), {
        status: 'claimed',
        claimedByUid: 'claimant_uid',
        claimedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await assertSucceeds(batch.commit());
    }

    // Replay attempt of already-claimed invite must fail
    {
      const claimantSecondDb = asUser('claimant_uid_2', 'claimant@manjaro.test', true);
      const batch = writeBatch(claimantSecondDb);
      batch.set(doc(claimantSecondDb, 'staff', 'claimant_uid_2'), {
        uid: 'claimant_uid_2',
        email: 'claimant@manjaro.test',
        displayName: 'Replay Claimant',
        role: 'BOOKING_MANAGER',
        permissions: PERMS.bookingManagerEnabled,
        status: 'active',
        inviteId: 'inv_valid_bm',
        authVersion: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(claimantSecondDb, 'staffInvites', 'inv_valid_bm'), {
        status: 'claimed',
        claimedByUid: 'claimant_uid_2',
        claimedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await assertFails(batch.commit());
    }

    // Owner cannot reactivate an already-claimed invite back to active
    await assertFails(
      updateDoc(doc(ownerDb, 'staffInvites', 'inv_valid_bm'), {
        status: 'active',
        updatedAt: serverTimestamp(),
      })
    );
    console.log('✓ 10. Invite bounds, single-use claim, replay defense & escalation protection verified');

    // -------------------------------------------------------------------------
    // 11. Owner Non-Primary Staff Management & Atomic Delete + Invite Revocation
    // -------------------------------------------------------------------------
    await assertSucceeds(
      updateDoc(doc(ownerDb, 'staff', 'claimant_uid'), {
        status: 'suspended',
        authVersion: 2,
        updatedAt: serverTimestamp(),
      })
    );

    {
      const batch = writeBatch(ownerDb);
      batch.update(doc(ownerDb, 'staffInvites', 'inv_valid_bm'), {
        status: 'revoked',
        revokedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.delete(doc(ownerDb, 'staff', 'claimant_uid'));
      await assertSucceeds(batch.commit());

      const invSnap = await getDoc(doc(ownerDb, 'staffInvites', 'inv_valid_bm'));
      assert.equal(invSnap.data()?.status, 'revoked');
      const staffSnap = await getDoc(doc(ownerDb, 'staff', 'claimant_uid'));
      assert.equal(staffSnap.exists(), false);
    }
    await assertSucceeds(deleteDoc(doc(ownerDb, 'staffInvites', 'inv_valid_bm')));
    console.log('✓ 11. Owner staff updates & atomic staff deletion + invite revocation verified');

    // -------------------------------------------------------------------------
    // 12. Site Drafts Isolation, Wildlife Collection RBAC, & Expanded Site Keys
    // -------------------------------------------------------------------------
    await assertSucceeds(
      setDoc(doc(webAdminDb, 'siteContent', 'whoWeAre'), {
        sectionKey: 'whoWeAre',
        published: true,
        data: {
          heading: 'WHO WE ARE',
          body: "Amboseli Manjaro is a game lodge and camping site inside Amboseli National Park, just 3 km from the park's main gate.",
          imageUrl: 'https://cdn.example.com/who-we-are.jpg',
        },
        updatedAt: serverTimestamp(),
      })
    );
    await assertSucceeds(getDoc(doc(anonDb, 'siteContent', 'whoWeAre')));

    // Draft writes succeed for staff, stay completely invisible to anonymous public users
    await assertSucceeds(
      setDoc(doc(webAdminDb, 'siteDrafts', 'whyStay'), {
        sectionKey: 'whyStay',
        data: {
          heading: 'WHY STAY AT AMBOSELI MANJARO? (Draft)',
        },
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(getDoc(doc(anonDb, 'siteDrafts', 'whyStay')));
    await assertFails(getDocs(collection(anonDb, 'siteDrafts')));
    await assertFails(
      setDoc(doc(galleryMgrDb, 'siteDrafts', 'whyStay'), {
        sectionKey: 'whyStay',
        data: { heading: 'Gallery manager hijack' },
        updatedAt: serverTimestamp(),
      })
    );
    await assertSucceeds(getDoc(doc(webAdminDb, 'siteDrafts', 'whyStay')));
    await assertSucceeds(deleteDoc(doc(webAdminDb, 'siteDrafts', 'whyStay')));

    // Wildlife collection: content managers can CRUD; public can only read published == true
    await assertSucceeds(
      setDoc(doc(webAdminDb, 'wildlife', 'w_genet'), {
        name: 'Genet',
        description: 'Spotted nocturnal visitor.',
        imageUrl: 'https://cdn.example.com/genet.jpg',
        published: true,
        sortOrder: 2,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    await assertSucceeds(
      setDoc(doc(webAdminDb, 'wildlife', 'w_draft_owl'), {
        name: 'African barn owl',
        description: 'Draft sighting entry.',
        imageUrl: '',
        published: false,
        sortOrder: 5,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    await assertSucceeds(getDoc(doc(anonDb, 'wildlife', 'w_genet')));
    await assertFails(getDoc(doc(anonDb, 'wildlife', 'w_draft_owl')));
    await assertFails(getDocs(collection(anonDb, 'wildlife')));
    await assertSucceeds(
      getDocs(query(collection(anonDb, 'wildlife'), where('published', '==', true)))
    );
    await assertFails(deleteDoc(doc(anonDb, 'wildlife', 'w_genet')));
    await assertFails(deleteDoc(doc(galleryMgrDb, 'wildlife', 'w_genet')));
    await assertSucceeds(deleteDoc(doc(webAdminDb, 'wildlife', 'w_genet')));
    await assertSucceeds(deleteDoc(doc(webAdminDb, 'wildlife', 'w_draft_owl')));
    console.log('✓ 12. Site drafts isolation, wildlife CRUD/RBAC, & expanded siteContent keys verified');
    console.log(
      `All Firestore security rules tests passed against emulated database "${TARGET_DATABASE_ID}".`
    );
  } finally {
    await Promise.all(
      openedClients.map(async ({ app, db }) => {
        await terminate(db).catch(() => undefined);
        await deleteApp(app).catch(() => undefined);
      })
    );
    await testEnv.cleanup();
  }
}

void runFirestoreRulesTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
