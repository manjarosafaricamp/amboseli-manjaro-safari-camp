import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  CAMP_SECTION_LABELS,
  CAMP_SECTION_OPTIONS,
  inferMediaTypeFromUrl,
  parseVideoSource,
  sanitizeImageUrlList,
  validateCanonicalUrl,
  validateImageUrlArray,
  validateMediaUrl,
  validateOptionalMediaUrl,
} from '../src/lib/mediaUrls';
import {
  BatchUploadQueueItem,
  CROP_ASPECT_OPTIONS,
  computeBatchProgressSummary,
  computePercentCropToPixelRect,
  computeRotatedDimensions,
  createBatchQueueItems,
  deriveReadablePhotoTitle,
  inferOutputDimensions,
  isVideoFile,
  mergeUniquePhotoUrls,
  removePhotoAt,
  reorderPhotoList,
  replacePhotoAt,
  resolveAspectRatioValue,
  runControlledBatchUpload,
  setPrimaryPhoto,
  validateDeviceVideoFile,
} from '../src/lib/imageUpload';
import {
  DEFAULT_ENHANCEMENT_SETTINGS,
  PHOTO_STYLE_PRESETS,
  analyzeImageForAutoEnhance,
  applyEnhancementsToImageData,
  getPresetSettings,
  hasActiveEnhancements,
} from '../src/lib/photoEnhancement';
import {
  CAMP_ASSETS,
  DEFAULT_ABOUT,
  DEFAULT_CONTACT,
  DEFAULT_DINING,
  DEFAULT_FOOTER,
  DEFAULT_HERO,
  DEFAULT_LOCATION,
  DEFAULT_NAVIGATION,
  DEFAULT_OUR_CAMP,
  DEFAULT_PAGE_COPY,
  DEFAULT_SEO,
  DEFAULT_SPECIAL_WILDLIFE,
  DEFAULT_WELCOME,
  DEFAULT_WHO_WE_ARE,
  DEFAULT_WHY_STAY,
  isIllustrativeWildlifeAssetUrl,
} from '../src/lib/defaults';
import {
  normalizeGateDistanceCopy,
  normalizeSectionData,
  sanitizeSectionPayloadForWrite,
} from '../src/lib/cmsNormalization';
import { AccommodationItem, VALIDATION_LIMITS } from '../src/types/cms';

// 1. Valid HTTPS image & starter asset URLs
{
  const okImg = validateMediaUrl('https://cdn.example.com/amboseli/elephants.jpg', 'image');
  assert.equal(okImg.valid, true);
  assert.equal(okImg.mediaType, 'image');
  assert.equal(okImg.normalizedUrl, 'https://cdn.example.com/amboseli/elephants.jpg');

  const okAsset = validateMediaUrl('/src/assets/images/hero_amboseli_elephants.jpg', 'image');
  assert.equal(okAsset.valid, true);
  assert.equal(okAsset.mediaType, 'image');
}

// 2. Direct video & YouTube/Vimeo embed parsing
{
  const mp4 = validateMediaUrl('https://cdn.example.com/films/dawn-amboseli.mp4', 'video');
  assert.equal(mp4.valid, true);
  assert.equal(mp4.mediaType, 'video');
  assert.equal(mp4.isEmbedVideo, false);

  const ytWatch = parseVideoSource('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  assert.equal(ytWatch.kind, 'embed');
  if (ytWatch.kind === 'embed') {
    assert.equal(ytWatch.provider, 'youtube');
    assert.equal(ytWatch.src, 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0');
  }

  const ytShort = parseVideoSource('https://youtu.be/dQw4w9WgXcQ?si=test');
  assert.equal(ytShort.kind, 'embed');

  const vimeo = parseVideoSource('https://vimeo.com/76979871');
  assert.equal(vimeo.kind, 'embed');
  if (vimeo.kind === 'embed') {
    assert.equal(vimeo.provider, 'vimeo');
    assert.equal(vimeo.src, 'https://player.vimeo.com/video/76979871');
  }
}

// 3. Reject unsafe schemes, insecure http://, path traversal, HTML chars, and slot mismatches
{
  for (const unsafe of [
    '',
    '   ',
    'http://cdn.example.com/insecure.jpg',
    'javascript:alert(1)',
    'data:image/png;base64,iVBORw0KGgo=',
    'blob:https://example.com/123',
    'file:///etc/passwd',
    'https://cdn.example.com/../secret.jpg',
    '/src/assets/../secret.jpg',
    'https://cdn.example.com/<script>alert(1)</script>.jpg',
    'https://cdn.example.com/photo"onerror=alert(1).jpg',
    'not a url',
    `https://example.com/${'a'.repeat(VALIDATION_LIMITS.URL_MAX)}.jpg`,
  ]) {
    assert.equal(validateMediaUrl(unsafe, 'both').valid, false, `Expected rejection for: ${unsafe}`);
  }

  assert.equal(parseVideoSource('http://cdn.example.com/video.mp4').kind, 'invalid');
  assert.equal(parseVideoSource('javascript:alert(1)').kind, 'invalid');

  assert.equal(validateOptionalMediaUrl('', 'image').valid, true);
  assert.equal(validateOptionalMediaUrl('http://cdn.example.com/a.jpg', 'image').valid, false);
  assert.equal(validateOptionalMediaUrl('https://cdn.example.com/a.jpg', 'image').valid, true);

  assert.equal(validateCanonicalUrl('').valid, true);
  assert.equal(validateCanonicalUrl('https://manjarowildlife.com').valid, true);
  assert.equal(validateCanonicalUrl('http://manjarowildlife.com').valid, false);
  assert.equal(validateCanonicalUrl('javascript:alert(1)').valid, false);

  assert.equal(
    validateMediaUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'image').valid,
    false,
    'Expected YouTube link to be rejected for image-only slot'
  );
  assert.equal(
    validateMediaUrl('https://cdn.example.com/camp-photo.webp', 'video').valid,
    false,
    'Expected WEBP image URL to be rejected for video-only slot'
  );
  assert.equal(inferMediaTypeFromUrl('https://youtu.be/dQw4w9WgXcQ'), 'video');
  assert.equal(inferMediaTypeFromUrl('https://cdn.example.com/suite.png'), 'image');
}

// 4. All required website sections are registered
{
  const requiredSections = [
    'gallery',
    'hero-primary',
    'hero-secondary',
    'hero-video',
    'welcome',
    'accommodation',
    'experiences',
    'dining-hero',
    'dining-secondary',
    'about-hero',
    'about-editorial',
    'content',
  ] as const;

  for (const key of requiredSections) {
    assert.ok(CAMP_SECTION_LABELS[key], `Missing section label for ${key}`);
    assert.ok(
      CAMP_SECTION_OPTIONS.some((opt) => opt.value === key),
      `Missing section option for ${key}`
    );
  }
}

// 5. Client-side photo cropper presets & geometry helpers
{
  const presetIds = CROP_ASPECT_OPTIONS.map((o) => o.id);
  for (const required of ['original', '16:9', '4:3', '1:1', '3:2', '9:16'] as const) {
    assert.ok(presetIds.includes(required), `Missing aspect preset: ${required}`);
  }

  assert.equal(resolveAspectRatioValue('original', 2000, 1000), 2);
  assert.equal(resolveAspectRatioValue('16:9', 2000, 1000), 16 / 9);
  assert.equal(resolveAspectRatioValue('4:3', 2000, 1000), 4 / 3);
  assert.equal(resolveAspectRatioValue('1:1', 2000, 1000), 1);
  assert.equal(resolveAspectRatioValue('3:2', 2000, 1000), 3 / 2);
  assert.equal(resolveAspectRatioValue('9:16', 2000, 1000), 9 / 16);
  assert.equal(resolveAspectRatioValue('free', 2000, 1000), undefined);

  assert.deepEqual(computeRotatedDimensions(1600, 900, 90), { width: 900, height: 1600 });
  assert.deepEqual(computeRotatedDimensions(1600, 900, 270), { width: 900, height: 1600 });
  assert.deepEqual(computeRotatedDimensions(1600, 900, 180), { width: 1600, height: 900 });

  assert.deepEqual(
    computePercentCropToPixelRect({ x: 10, y: 20, width: 50, height: 50 }, 2000, 1000),
    { x: 200, y: 200, width: 1000, height: 500 }
  );

  assert.deepEqual(inferOutputDimensions(4400, 2200, 2200), { width: 2200, height: 1100 });
  assert.deepEqual(inferOutputDimensions(1200, 800, 2200), { width: 1200, height: 800 });
}

// 6. Static check: zero firebase/storage or getStorage imports anywhere in src/
{
  const srcRoot = path.resolve(process.cwd(), 'src');
  const walk = (dir: string): string[] => {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    return entries.flatMap((entry) => {
      const full = path.join(dir, entry.name);
      return entry.isDirectory() ? walk(full) : [full];
    });
  };
  const files = walk(srcRoot).filter((f) => /\.(ts|tsx)$/.test(f));
  for (const file of files) {
    const content = fs.readFileSync(file, 'utf8');
    assert.equal(
      /firebase\/storage|\bgetStorage\b|FIREBASE_STORAGE_BUCKET/.test(content),
      false,
      `Forbidden Firebase Storage reference found in ${file}`
    );
  }
}

// 7. Luxury Photo Enhancement Studio presets, pixel engine & auto-enhance
{
  assert.equal(PHOTO_STYLE_PRESETS.length, 8);
  const presetLabels = PHOTO_STYLE_PRESETS.map((p) => p.label);
  for (const label of [
    'Luxury Safari',
    'Natural & Elegant',
    'Warm Golden Hour',
    'Professional Hospitality',
    'Vibrant Wildlife',
    'Soft Natural Light',
    'Clean & Bright',
    'Original Photo',
  ]) {
    assert.ok(presetLabels.includes(label), `Missing style preset: ${label}`);
  }

  assert.equal(hasActiveEnhancements(DEFAULT_ENHANCEMENT_SETTINGS), false);
  assert.equal(hasActiveEnhancements(getPresetSettings('luxury-safari')), true);

  // 4x4 RGBA test buffer (dark camp interior)
  const width = 4;
  const height = 4;
  const darkPixels = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < darkPixels.length; i += 4) {
    darkPixels[i] = 60;
    darkPixels[i + 1] = 55;
    darkPixels[i + 2] = 50;
    darkPixels[i + 3] = 255;
  }
  // Introduce subtle edge detail for sharpness + denoise pass
  darkPixels[(1 * width + 1) * 4] = 90;
  darkPixels[(1 * width + 1) * 4 + 1] = 85;
  darkPixels[(1 * width + 1) * 4 + 2] = 80;

  const originalOut = applyEnhancementsToImageData(
    { data: darkPixels, width, height },
    DEFAULT_ENHANCEMENT_SETTINGS
  );
  assert.deepEqual(originalOut, darkPixels);

  const autoSettings = analyzeImageForAutoEnhance(darkPixels);
  assert.ok(autoSettings.exposure > 0, 'Auto enhance should brighten underexposed pixels');
  assert.ok(autoSettings.sharpness > 0, 'Auto enhance should apply crispness');

  const enhancedOut = applyEnhancementsToImageData(
    { data: darkPixels, width, height },
    getPresetSettings('luxury-safari')
  );
  assert.equal(enhancedOut.length, darkPixels.length);
  assert.ok(enhancedOut[0] > darkPixels[0], 'Luxury Safari should lift dark pixels cleanly');
  assert.equal(enhancedOut[3], 255, 'Alpha channel must be preserved');
}

// 8. Brand hero defaults & illustrative wildlife asset classification
{
  assert.equal(DEFAULT_HERO.headline, 'AMBOSELI MANJARO');
  assert.equal(DEFAULT_HERO.subheadline, 'Inside Amboseli. Kilimanjaro in view.');
  assert.equal(
    DEFAULT_HERO.tagline,
    "INSIDE AMBOSELI NATIONAL PARK · APPROXIMATELY 7 MINUTES' DRIVE FROM AMBOSELI NATIONAL PARK GATE"
  );
  assert.equal(DEFAULT_HERO.desktopFocalX, 50);
  assert.equal(DEFAULT_HERO.desktopFocalY, 50);
  assert.equal(DEFAULT_HERO.mobileFocalX, 50);
  assert.equal(DEFAULT_HERO.mobileFocalY, 50);
  assert.equal(isIllustrativeWildlifeAssetUrl(CAMP_ASSETS.heroElephants), true);
  assert.equal(isIllustrativeWildlifeAssetUrl(CAMP_ASSETS.luxuryTent), false);
}

// 9. Multi-photo list manipulation & readable title helpers
{
  const list = ['https://cdn.example.com/1.jpg', 'https://cdn.example.com/2.jpg', 'https://cdn.example.com/3.jpg'];

  assert.deepEqual(reorderPhotoList(list, 0, 1), [
    'https://cdn.example.com/2.jpg',
    'https://cdn.example.com/1.jpg',
    'https://cdn.example.com/3.jpg',
  ]);
  assert.deepEqual(reorderPhotoList(list, 0, -1), list);
  assert.deepEqual(setPrimaryPhoto(list, 2), [
    'https://cdn.example.com/3.jpg',
    'https://cdn.example.com/1.jpg',
    'https://cdn.example.com/2.jpg',
  ]);
  assert.deepEqual(replacePhotoAt(list, 1, 'https://cdn.example.com/2-edited.jpg'), [
    'https://cdn.example.com/1.jpg',
    'https://cdn.example.com/2-edited.jpg',
    'https://cdn.example.com/3.jpg',
  ]);
  assert.deepEqual(removePhotoAt(list, 1), [
    'https://cdn.example.com/1.jpg',
    'https://cdn.example.com/3.jpg',
  ]);

  assert.deepEqual(
    mergeUniquePhotoUrls(
      ['https://cdn.example.com/1.jpg', 'https://cdn.example.com/2.jpg'],
      ['https://cdn.example.com/2.jpg', 'https://cdn.example.com/3.jpg', 'https://cdn.example.com/4.jpg'],
      3
    ),
    [
      'https://cdn.example.com/1.jpg',
      'https://cdn.example.com/2.jpg',
      'https://cdn.example.com/3.jpg',
    ]
  );

  assert.equal(deriveReadablePhotoTitle('amboseli_sunset-suite_01.jpg'), 'Amboseli sunset suite 01');
  assert.equal(deriveReadablePhotoTitle('IMG_1234.jpg', 'Kilimanjaro Suite', 2), 'Kilimanjaro Suite 03');
}

// 10. sanitizeImageUrlList & validateImageUrlArray
{
  const sanitized = sanitizeImageUrlList(
    [
      'https://cdn.example.com/a.jpg',
      'http://insecure.example.com/b.jpg',
      'javascript:alert(1)',
      'https://cdn.example.com/a.jpg',
      'https://cdn.example.com/c.webp',
    ],
    12
  );
  assert.deepEqual(sanitized, ['https://cdn.example.com/a.jpg', 'https://cdn.example.com/c.webp']);

  assert.throws(() =>
    validateImageUrlArray(['http://insecure.example.com/bad.jpg'], 'Room Photos')
  );
  assert.deepEqual(
    validateImageUrlArray(
      ['https://cdn.example.com/room1.jpg', 'https://cdn.example.com/room2.jpg'],
      'Room Photos',
      12
    ),
    ['https://cdn.example.com/room1.jpg', 'https://cdn.example.com/room2.jpg']
  );
}

// 11. Site section Firestore rule key-count limit check (<= 40 keys per siteContent / siteDrafts section) & CMS schema normalization
{
  for (const [name, obj] of [
    ['hero', DEFAULT_HERO],
    ['welcome', DEFAULT_WELCOME],
    ['whoWeAre', DEFAULT_WHO_WE_ARE],
    ['whyStay', DEFAULT_WHY_STAY],
    ['about', DEFAULT_ABOUT],
    ['dining', DEFAULT_DINING],
    ['ourCamp', DEFAULT_OUR_CAMP],
    ['location', DEFAULT_LOCATION],
    ['contact', DEFAULT_CONTACT],
    ['navigation', DEFAULT_NAVIGATION],
    ['footer', DEFAULT_FOOTER],
    ['pageCopy', DEFAULT_PAGE_COPY],
    ['seo', DEFAULT_SEO],
  ] as const) {
    assert.ok(
      Object.keys(obj).length <= 40,
      `Section "${name}" exceeds firestore.rules 40-key limit (${Object.keys(obj).length})`
    );
  }

  // Verify WHO WE ARE & WHY STAY homepage copy
  assert.equal(DEFAULT_WHO_WE_ARE.heading, 'WHO WE ARE');
  assert.equal(
    DEFAULT_WHO_WE_ARE.body,
    "Amboseli Manjaro is a game lodge and camping site inside Amboseli National Park, approximately 7 minutes' drive from Amboseli National Park Gate."
  );
  assert.equal(
    normalizeGateDistanceCopy(
      "Amboseli Manjaro is inside Amboseli National Park, just 3 kilometres from the park's main gate."
    ),
    "Amboseli Manjaro is inside Amboseli National Park, approximately 7 minutes' drive from Amboseli National Park Gate."
  );
  const upgradedLocation = normalizeSectionData('location', {
    regionDescription: 'Inside Amboseli National Park · 3 km from the park main gate.',
    directionsText: 'Located 3 km from the Amboseli National Park main gate.',
  });
  assert.ok(
    !upgradedLocation.regionDescription.includes('3 km') &&
      upgradedLocation.regionDescription.includes("7 minutes' drive from Amboseli National Park Gate")
  );
  assert.ok(
    !upgradedLocation.directionsText.includes('3 km') &&
      upgradedLocation.directionsText.includes("7 minutes' drive from Amboseli National Park Gate")
  );
  assert.equal(
    DEFAULT_WHO_WE_ARE.supportingLine,
    'A place within the park, with Kilimanjaro in view.'
  );
  assert.equal(DEFAULT_WHY_STAY.heading, 'WHY STAY AT AMBOSELI MANJARO?');
  assert.equal(DEFAULT_WHY_STAY.attractions.length, 3);

  // Verify Special Wildlife strict 5-species policy (no elephants, zebras, giraffes, lions, or monkeys)
  assert.equal(DEFAULT_SPECIAL_WILDLIFE.length, 5);
  assert.deepEqual(
    DEFAULT_SPECIAL_WILDLIFE.map((w) => w.name),
    [
      'Slender mongoose (black-tailed mongoose)',
      'Genet',
      'Serval',
      'African wildcat',
      'African barn owl',
    ]
  );
  for (const w of DEFAULT_SPECIAL_WILDLIFE) {
    assert.equal(w.imageUrl, '', 'Default special wildlife should have empty imageUrl until owner uploads real species photos');
    assert.doesNotMatch(
      w.name.toLowerCase(),
      /elephant|zebra|giraffe|lion|monkey/
    );
  }

  // Verify normalizeSectionData & sanitizeSectionPayloadForWrite for new sections
  const normalizedWho = normalizeSectionData('whoWeAre', { heading: 'WHO WE ARE (Updated)' });
  assert.equal(normalizedWho.heading, 'WHO WE ARE (Updated)');
  assert.equal(normalizedWho.supportingLine, DEFAULT_WHO_WE_ARE.supportingLine);

  assert.throws(() =>
    sanitizeSectionPayloadForWrite('whyStay', {
      attractions: [
        { id: 'bad', title: 'Bad', description: 'Bad', imageUrl: 'http://insecure.example.com/x.jpg' },
      ],
    })
  );
  const sanitizedNav = sanitizeSectionPayloadForWrite('navigation', {
    brandWordmark: 'AMBOSELI MANJARO',
    links: [
      { label: 'About', to: '/about' },
      { label: 'Unsafe', to: 'javascript:alert(1)' },
    ],
  });
  assert.equal((sanitizedNav.links as Array<{ label: string }>).length, 1);
}

// 12. Room-specific photo isolation model check
{
  const roomA: AccommodationItem = {
    id: 'suite-kilimanjaro',
    name: 'Kilimanjaro Tent',
    description: 'View of Mount Kilimanjaro',
    capacityAdults: 2,
    capacityChildren: 0,
    facilities: [],
    amenities: [],
    imageUrls: ['https://cdn.example.com/room-a-1.jpg', 'https://cdn.example.com/room-a-2.jpg'],
    featured: true,
    published: true,
    sortOrder: 1,
  };
  const roomB: AccommodationItem = {
    id: 'suite-acacia',
    name: 'Acacia Tent',
    description: 'Shaded acacia suite',
    capacityAdults: 2,
    capacityChildren: 1,
    facilities: [],
    amenities: [],
    imageUrls: ['https://cdn.example.com/room-b-1.jpg'],
    featured: false,
    published: true,
    sortOrder: 2,
  };
  assert.equal(roomA.imageUrls.some((u: string) => roomB.imageUrls.includes(u)), false);
}

// 13. Controlled batch upload queue: multi-file cap, partial failure preservation, & retry without losing successes
async function runBatchQueueTests(): Promise<void> {
  const makeFakeFile = (name: string, type = 'image/jpeg', size = 1024): File =>
    ({ name, type, size } as unknown as File);

  const files = [
    makeFakeFile('suite_01.jpg'),
    makeFakeFile('suite_02.jpg'),
    makeFakeFile('bad.exe', 'application/octet-stream'),
    makeFakeFile('suite_03.jpg'),
    makeFakeFile('suite_04.jpg'),
    makeFakeFile('suite_05.jpg'),
  ];

  let idSeq = 0;
  const { accepted, rejected } = createBatchQueueItems(files, {
    maxSelectable: 4,
    createPreviewUrl: (f) => `blob:preview/${f.name}`,
    idFactory: () => `test_id_${++idSeq}`,
  });

  assert.equal(accepted.length, 4);
  assert.equal(rejected.length, 2); // bad.exe + suite_05 over maxSelectable=4

  let queueState: BatchUploadQueueItem[] = accepted;
  const patchItem = (id: string, patch: Partial<BatchUploadQueueItem>) => {
    queueState = queueState.map((item) => (item.id === id ? { ...item, ...patch } : item));
  };

  let failSecondOnce = true;
  const deliveredUrls: string[] = [];

  // Run batch with concurrency 2; 2nd file intentionally fails once
  const firstRun = await runControlledBatchUpload({
    items: queueState,
    folder: 'accommodation',
    concurrency: 2,
    uploadFileFn: async (file, _folder, onProgress) => {
      onProgress?.(50);
      if (file.name === 'suite_02.jpg' && failSecondOnce) {
        failSecondOnce = false;
        throw new Error('Simulated transient network drop');
      }
      onProgress?.(100);
      return {
        url: `https://res.cloudinary.com/demo/image/upload/${file.name}`,
        mediaType: 'image',
        fileName: file.name,
        mimeType: 'image/jpeg',
        fileSize: file.size,
      };
    },
    onItemPatch: patchItem,
    onItemSuccess: (_id, meta) => {
      deliveredUrls.push(meta.url);
    },
  });

  assert.equal(firstRun.succeeded.length, 3);
  assert.equal(firstRun.failedIds.length, 1);
  assert.equal(deliveredUrls.length, 3);

  const midSummary = computeBatchProgressSummary(queueState);
  assert.equal(midSummary.uploaded, 3);
  assert.equal(midSummary.failed, 1);
  assert.equal(midSummary.overallPercent, 75);

  // Retry only failed items — must NOT re-upload the 3 already succeeded photos
  let uploadCallsOnRetry = 0;
  const retryRun = await runControlledBatchUpload({
    items: queueState,
    folder: 'accommodation',
    targetStatuses: ['failed'],
    concurrency: 3,
    uploadFileFn: async (file) => {
      uploadCallsOnRetry += 1;
      return {
        url: `https://res.cloudinary.com/demo/image/upload/${file.name}`,
        mediaType: 'image',
        fileName: file.name,
        mimeType: 'image/jpeg',
        fileSize: file.size,
      };
    },
    onItemPatch: patchItem,
    onItemSuccess: (_id, meta) => {
      deliveredUrls.push(meta.url);
    },
  });

  assert.equal(uploadCallsOnRetry, 1, 'Retry must upload only failed items');
  assert.equal(retryRun.succeeded.length, 1);
  assert.equal(retryRun.failedIds.length, 0);
  assert.equal(deliveredUrls.length, 4);

  const finalSummary = computeBatchProgressSummary(queueState);
  assert.equal(finalSummary.uploaded, 4);
  assert.equal(finalSummary.failed, 0);
  assert.equal(finalSummary.overallPercent, 100);
}

// 14. Direct MP4 / WebM video validation & Cloudinary /video/upload queue routing
async function runVideoUploadTests(): Promise<void> {
  const makeFakeFile = (name: string, type: string, size = 4 * 1024 * 1024): File =>
    ({ name, type, size } as unknown as File);

  const mp4File = makeFakeFile('amboseli_dawn.mp4', 'video/mp4');
  const webmFile = makeFakeFile('kilimanjaro_drift.webm', 'video/webm');
  const badVideo = makeFakeFile('legacy_clip.avi', 'video/x-msvideo');
  const oversizedMp4 = makeFakeFile('huge_4k.mp4', 'video/mp4', 105 * 1024 * 1024);

  assert.equal(isVideoFile(mp4File), true);
  assert.equal(isVideoFile(webmFile), true);
  assert.equal(isVideoFile(badVideo), false);

  validateDeviceVideoFile(mp4File);
  validateDeviceVideoFile(webmFile);
  assert.throws(() => validateDeviceVideoFile(badVideo));
  assert.throws(() => validateDeviceVideoFile(oversizedMp4));

  // Verify acceptedKinds: 'video' routes to uploadVideoFn and rejects non-video files
  const { accepted: vidAccepted, rejected: vidRejected } = createBatchQueueItems(
    [mp4File, makeFakeFile('photo.jpg', 'image/jpeg')],
    {
      acceptedKinds: 'video',
      createPreviewUrl: (f) => `blob:video/${f.name}`,
    }
  );
  assert.equal(vidAccepted.length, 1);
  assert.equal(vidAccepted[0].mediaKind, 'video');
  assert.equal(vidRejected.length, 1);

  // Verify acceptedKinds: 'both' mixes photos & MP4/WebM cleanly and routes each to the right uploader
  const photoFile = makeFakeFile('suite.jpg', 'image/jpeg');
  const { accepted: mixedAccepted } = createBatchQueueItems([photoFile, webmFile], {
    acceptedKinds: 'both',
    createPreviewUrl: (f) => `blob:mixed/${f.name}`,
  });
  assert.equal(mixedAccepted.length, 2);
  assert.equal(mixedAccepted[0].mediaKind, 'image');
  assert.equal(mixedAccepted[1].mediaKind, 'video');

  let imageUploads = 0;
  let videoUploads = 0;
  const mixedResult = await runControlledBatchUpload({
    items: mixedAccepted,
    folder: 'hero',
    concurrency: 2,
    uploadFileFn: async (file) => {
      imageUploads += 1;
      return {
        url: `https://res.cloudinary.com/demo/image/upload/manjaro-wildlife-eco-camp/hero/${file.name}`,
        mediaType: 'image',
        fileName: file.name,
        mimeType: file.type,
        fileSize: file.size,
      };
    },
    uploadVideoFn: async (file) => {
      videoUploads += 1;
      return {
        url: `https://res.cloudinary.com/demo/video/upload/manjaro-wildlife-eco-camp/hero/${file.name}`,
        mediaType: 'video',
        fileName: file.name,
        mimeType: file.type,
        fileSize: file.size,
      };
    },
    onItemPatch: () => {},
  });

  assert.equal(imageUploads, 1);
  assert.equal(videoUploads, 1);
  assert.equal(mixedResult.succeeded.length, 2);

  const cloudinaryVideoCheck = validateMediaUrl(
    'https://res.cloudinary.com/demo/video/upload/v1730000000/manjaro-wildlife-eco-camp/hero/amboseli_dawn.mp4',
    'video'
  );
  assert.equal(cloudinaryVideoCheck.valid, true);
  assert.equal(cloudinaryVideoCheck.mediaType, 'video');
  assert.equal(parseVideoSource(cloudinaryVideoCheck.normalizedUrl).kind, 'direct');
}

Promise.all([runBatchQueueTests(), runVideoUploadTests()])
  .then(() => {
    console.log('All storage-free URL, enhancement studio, video upload, multi-photo batch, and brand tests passed.');
  })
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  });
