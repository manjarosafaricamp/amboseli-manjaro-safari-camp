import { validateMediaUrl } from './mediaUrls';
import {
  PhotoEnhancementSettings,
  applyEnhancementsToImageData,
  hasActiveEnhancements,
} from './photoEnhancement';
import { CampMediaFolder, UploadedMediaMetadata } from '../types/cms';

export interface CloudinaryUploadConfig {
  cloudName: string;
  uploadPreset: string;
  source: 'env' | 'local' | 'none';
}

const LOCAL_STORAGE_KEY = 'manjaro_cloudinary_config';
const CLOUDINARY_TOKEN_REGEX = /^[a-zA-Z0-9_-]{2,80}$/;
const MAX_RAW_FILE_BYTES = 25 * 1024 * 1024;
const MAX_RAW_VIDEO_BYTES = 100 * 1024 * 1024;
const MAX_IMAGE_DIMENSION = 2200;
const MAX_EDITOR_CANVAS_DIMENSION = 2600;
const ALLOWED_IMAGE_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
  'image/heic',
  'image/heif',
];
const ALLOWED_IMAGE_EXT = /\.(jpe?g|png|webp|avif|heic|heif)$/i;
const ALLOWED_VIDEO_TYPES = ['video/mp4', 'video/webm'];
const ALLOWED_VIDEO_EXT = /\.(mp4|webm)$/i;

export type CropAspectPreset = 'original' | '16:9' | '4:3' | '1:1' | '3:2' | '9:16' | 'free';

export interface CropAspectOption {
  id: CropAspectPreset;
  label: string;
  ratio: number | null;
}

export const CROP_ASPECT_OPTIONS: readonly CropAspectOption[] = [
  { id: 'original', label: 'Original', ratio: null },
  { id: '16:9', label: '16:9', ratio: 16 / 9 },
  { id: '4:3', label: '4:3', ratio: 4 / 3 },
  { id: '1:1', label: '1:1', ratio: 1 },
  { id: '3:2', label: '3:2', ratio: 3 / 2 },
  { id: '9:16', label: '9:16', ratio: 9 / 16 },
  { id: 'free', label: 'Free', ratio: null },
] as const;

export interface PercentCropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function resolveAspectRatioValue(
  preset: CropAspectPreset,
  naturalWidth: number,
  naturalHeight: number
): number | undefined {
  if (preset === 'free') return undefined;
  if (preset === 'original') {
    if (naturalWidth > 0 && naturalHeight > 0) {
      return naturalWidth / naturalHeight;
    }
    return undefined;
  }
  const found = CROP_ASPECT_OPTIONS.find((opt) => opt.id === preset);
  return found?.ratio ?? undefined;
}

export function computeRotatedDimensions(
  width: number,
  height: number,
  rotationDeg: number
): { width: number; height: number } {
  const safeW = Math.max(1, width);
  const safeH = Math.max(1, height);
  const normalized = ((rotationDeg % 360) + 360) % 360;
  if (normalized === 0) {
    return { width: safeW, height: safeH };
  }
  const rad = (normalized * Math.PI) / 180;
  const cos = Math.abs(Math.cos(rad));
  const sin = Math.abs(Math.sin(rad));
  return {
    width: Math.max(1, Math.round(safeW * cos + safeH * sin)),
    height: Math.max(1, Math.round(safeW * sin + safeH * cos)),
  };
}

export function computePercentCropToPixelRect(
  percentCrop: PercentCropRect,
  imageWidth: number,
  imageHeight: number
): { x: number; y: number; width: number; height: number } {
  const safeW = Math.max(1, imageWidth);
  const safeH = Math.max(1, imageHeight);

  const clampedX = Math.max(0, Math.min(100, Number.isFinite(percentCrop.x) ? percentCrop.x : 0));
  const clampedY = Math.max(0, Math.min(100, Number.isFinite(percentCrop.y) ? percentCrop.y : 0));
  const clampedW = Math.max(
    0.5,
    Math.min(100 - clampedX, Number.isFinite(percentCrop.width) ? percentCrop.width : 100)
  );
  const clampedH = Math.max(
    0.5,
    Math.min(100 - clampedY, Number.isFinite(percentCrop.height) ? percentCrop.height : 100)
  );

  const x = Math.min(safeW - 1, Math.max(0, Math.round((clampedX / 100) * safeW)));
  const y = Math.min(safeH - 1, Math.max(0, Math.round((clampedY / 100) * safeH)));
  const width = Math.max(1, Math.min(safeW - x, Math.round((clampedW / 100) * safeW)));
  const height = Math.max(1, Math.min(safeH - y, Math.round((clampedH / 100) * safeH)));

  return { x, y, width, height };
}

export function inferOutputDimensions(
  cropWidth: number,
  cropHeight: number,
  maxDimension: number = MAX_IMAGE_DIMENSION
): { width: number; height: number } {
  const safeW = Math.max(1, cropWidth);
  const safeH = Math.max(1, cropHeight);
  const scale = Math.min(1, maxDimension / Math.max(safeW, safeH));
  return {
    width: Math.max(1, Math.round(safeW * scale)),
    height: Math.max(1, Math.round(safeH * scale)),
  };
}

export function isVideoFile(file: Pick<File, 'type' | 'name'>): boolean {
  const mime = (file.type || '').toLowerCase();
  if (ALLOWED_VIDEO_TYPES.includes(mime)) return true;
  return ALLOWED_VIDEO_EXT.test(file.name || '');
}

export function validateDevicePhotoFile(file: File): void {
  if (file.size > MAX_RAW_FILE_BYTES) {
    throw new Error('Photograph file size must be 25 MB or smaller.');
  }
  if (
    file.type &&
    !ALLOWED_IMAGE_TYPES.includes(file.type.toLowerCase()) &&
    !ALLOWED_IMAGE_EXT.test(file.name)
  ) {
    throw new Error('Select a valid photograph file (JPEG, PNG, WebP, AVIF, or HEIC).');
  }
}

export function validateDeviceVideoFile(file: File): void {
  if (!file || file.size <= 0) {
    throw new Error('Selected video file appears empty.');
  }
  if (file.size > MAX_RAW_VIDEO_BYTES) {
    throw new Error('Video file size must be 100 MB or smaller for direct upload.');
  }
  const mime = (file.type || '').toLowerCase();
  const hasAllowedMime = mime ? ALLOWED_VIDEO_TYPES.includes(mime) : false;
  const hasAllowedExt = ALLOWED_VIDEO_EXT.test(file.name || '');
  if (!hasAllowedMime && !hasAllowedExt) {
    throw new Error('Select a valid MP4 or WebM video file (.mp4 or .webm).');
  }
}

export function getCloudinaryUploadConfig(): CloudinaryUploadConfig {
  const envCloud = (import.meta.env.VITE_CLOUDINARY_CLOUD_NAME as string | undefined)?.trim() || '';
  const envPreset = (import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET as string | undefined)?.trim() || '';

  if (CLOUDINARY_TOKEN_REGEX.test(envCloud) && CLOUDINARY_TOKEN_REGEX.test(envPreset)) {
    return {
      cloudName: envCloud,
      uploadPreset: envPreset,
      source: 'env',
    };
  }

  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { cloudName?: string; uploadPreset?: string };
        const localCloud = (parsed.cloudName || '').trim();
        const localPreset = (parsed.uploadPreset || '').trim();
        if (CLOUDINARY_TOKEN_REGEX.test(localCloud) && CLOUDINARY_TOKEN_REGEX.test(localPreset)) {
          return {
            cloudName: localCloud,
            uploadPreset: localPreset,
            source: 'local',
          };
        }
      }
    } catch {
      // Ignore malformed local storage
    }
  }

  return {
    cloudName: '',
    uploadPreset: '',
    source: 'none',
  };
}

export function saveLocalCloudinaryConfig(cloudName: string, uploadPreset: string): CloudinaryUploadConfig {
  const cleanCloud = cloudName.trim();
  const cleanPreset = uploadPreset.trim();

  if (!CLOUDINARY_TOKEN_REGEX.test(cleanCloud)) {
    throw new Error('Enter a valid Cloudinary Cloud Name (letters, numbers, hyphens, or underscores).');
  }
  if (!CLOUDINARY_TOKEN_REGEX.test(cleanPreset)) {
    throw new Error('Enter a valid Cloudinary Unsigned Upload Preset name.');
  }

  if (typeof window !== 'undefined') {
    window.localStorage.setItem(
      LOCAL_STORAGE_KEY,
      JSON.stringify({ cloudName: cleanCloud, uploadPreset: cleanPreset })
    );
  }

  return {
    cloudName: cleanCloud,
    uploadPreset: cleanPreset,
    source: 'local',
  };
}

export function clearLocalCloudinaryConfig(): void {
  if (typeof window !== 'undefined') {
    window.localStorage.removeItem(LOCAL_STORAGE_KEY);
  }
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Unable to decode photograph in this browser.'));
    img.src = src;
  });
}

export async function loadCorsSafeImageSource(sourceUrl: string): Promise<{
  objectUrl: string;
  revokeOnCleanup: boolean;
  width: number;
  height: number;
  mimeType: string;
}> {
  const trimmed = sourceUrl.trim();
  if (!trimmed) {
    throw new Error('No photograph source was provided to edit.');
  }

  if (trimmed.startsWith('blob:') || trimmed.startsWith('data:')) {
    const img = await loadHtmlImage(trimmed);
    const width = img.naturalWidth || img.width;
    const height = img.naturalHeight || img.height;
    if (!width || !height) {
      throw new Error('This image could not be decoded for cropping.');
    }
    return {
      objectUrl: trimmed,
      revokeOnCleanup: false,
      width,
      height,
      mimeType: 'image/jpeg',
    };
  }

  let response: Response;
  try {
    response = await fetch(
      trimmed,
      trimmed.startsWith('http://') || trimmed.startsWith('https://')
        ? { mode: 'cors', cache: 'no-store' }
        : undefined
    );
  } catch {
    throw new Error(
      'This external image host blocks browser editing (CORS). Download the photograph to your device and upload it directly to crop or rotate it.'
    );
  }

  if (!response.ok) {
    throw new Error(`Could not load photograph for editing (HTTP ${response.status}).`);
  }

  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  try {
    const img = await loadHtmlImage(objectUrl);
    const width = img.naturalWidth || img.width;
    const height = img.naturalHeight || img.height;
    if (!width || !height) {
      URL.revokeObjectURL(objectUrl);
      throw new Error('This image could not be decoded for cropping.');
    }
    return {
      objectUrl,
      revokeOnCleanup: true,
      width,
      height,
      mimeType: blob.type || 'image/jpeg',
    };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
}

export async function createRotatedImageSource(
  localObjectUrl: string,
  rotationDeg: number,
  preferredMimeType: string = 'image/jpeg'
): Promise<{ url: string; revoke: boolean; width: number; height: number }> {
  const img = await loadHtmlImage(localObjectUrl);
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  const normalized = ((rotationDeg % 360) + 360) % 360;

  if (normalized === 0) {
    return {
      url: localObjectUrl,
      revoke: false,
      width: srcW,
      height: srcH,
    };
  }

  const rawRotated = computeRotatedDimensions(srcW, srcH, normalized);
  const scale = Math.min(1, MAX_EDITOR_CANVAS_DIMENSION / Math.max(rawRotated.width, rawRotated.height));
  const canvasW = Math.max(1, Math.round(rawRotated.width * scale));
  const canvasH = Math.max(1, Math.round(rawRotated.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = canvasW;
  canvas.height = canvasH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser canvas rendering is unavailable.');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.translate(canvasW / 2, canvasH / 2);
  ctx.rotate((normalized * Math.PI) / 180);
  ctx.drawImage(
    img,
    (-srcW * scale) / 2,
    (-srcH * scale) / 2,
    srcW * scale,
    srcH * scale
  );

  const outputMime = preferredMimeType === 'image/png' ? 'image/png' : 'image/jpeg';
  const rotatedBlob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), outputMime, 0.92)
  );

  if (!rotatedBlob) {
    throw new Error('Unable to render rotated photograph.');
  }

  return {
    url: URL.createObjectURL(rotatedBlob),
    revoke: true,
    width: canvasW,
    height: canvasH,
  };
}

export async function sampleCroppedImagePixels(
  rotatedImageUrl: string,
  percentCrop: PercentCropRect,
  maxSampleDimension: number = 220
): Promise<Uint8ClampedArray> {
  const img = await loadHtmlImage(rotatedImageUrl);
  const natW = img.naturalWidth || img.width;
  const natH = img.naturalHeight || img.height;
  const rect = computePercentCropToPixelRect(percentCrop, natW, natH);

  const scale = Math.min(1, maxSampleDimension / Math.max(rect.width, rect.height));
  const sampleW = Math.max(1, Math.round(rect.width * scale));
  const sampleH = Math.max(1, Math.round(rect.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = sampleW;
  canvas.height = sampleH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return new Uint8ClampedArray(0);
  }
  ctx.drawImage(img, rect.x, rect.y, rect.width, rect.height, 0, 0, sampleW, sampleH);
  return ctx.getImageData(0, 0, sampleW, sampleH).data;
}

export async function renderCroppedPreviewToCanvas(
  rotatedImageUrl: string,
  percentCrop: PercentCropRect,
  targetCanvas: HTMLCanvasElement,
  maxPreviewDimension: number = 480,
  enhancementSettings?: PhotoEnhancementSettings,
  beforeCanvas?: HTMLCanvasElement | null
): Promise<{ outputWidth: number; outputHeight: number }> {
  const img = await loadHtmlImage(rotatedImageUrl);
  const natW = img.naturalWidth || img.width;
  const natH = img.naturalHeight || img.height;
  const rect = computePercentCropToPixelRect(percentCrop, natW, natH);
  const fullOut = inferOutputDimensions(rect.width, rect.height, MAX_IMAGE_DIMENSION);

  const previewScale = Math.min(1, maxPreviewDimension / Math.max(rect.width, rect.height));
  const previewW = Math.max(1, Math.round(rect.width * previewScale));
  const previewH = Math.max(1, Math.round(rect.height * previewScale));

  targetCanvas.width = previewW;
  targetCanvas.height = previewH;
  const ctx = targetCanvas.getContext('2d');
  if (!ctx) {
    return { outputWidth: fullOut.width, outputHeight: fullOut.height };
  }

  ctx.clearRect(0, 0, previewW, previewH);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(
    img,
    rect.x,
    rect.y,
    rect.width,
    rect.height,
    0,
    0,
    previewW,
    previewH
  );

  if (beforeCanvas) {
    beforeCanvas.width = previewW;
    beforeCanvas.height = previewH;
    const beforeCtx = beforeCanvas.getContext('2d');
    if (beforeCtx) {
      beforeCtx.clearRect(0, 0, previewW, previewH);
      beforeCtx.drawImage(targetCanvas, 0, 0);
    }
  }

  if (enhancementSettings && hasActiveEnhancements(enhancementSettings)) {
    const imgData = ctx.getImageData(0, 0, previewW, previewH);
    const enhancedPixels = applyEnhancementsToImageData(imgData, enhancementSettings);
    const outImageData = ctx.createImageData(previewW, previewH);
    outImageData.data.set(enhancedPixels);
    ctx.putImageData(outImageData, 0, 0);
  }

  return {
    outputWidth: fullOut.width,
    outputHeight: fullOut.height,
  };
}

export async function exportCroppedPhotoBlob(
  rotatedImageUrl: string,
  percentCrop: PercentCropRect,
  originalFileName: string = 'camp_photo.jpg',
  preferredMimeType: string = 'image/jpeg',
  enhancementSettings?: PhotoEnhancementSettings,
  maxOutputDimension: number = MAX_IMAGE_DIMENSION
): Promise<{ blob: Blob; fileName: string; mimeType: string; width: number; height: number }> {
  const img = await loadHtmlImage(rotatedImageUrl);
  const natW = img.naturalWidth || img.width;
  const natH = img.naturalHeight || img.height;
  const rect = computePercentCropToPixelRect(percentCrop, natW, natH);
  const out = inferOutputDimensions(
    rect.width,
    rect.height,
    Math.max(480, Math.min(2600, Math.round(maxOutputDimension)))
  );

  const canvas = document.createElement('canvas');
  canvas.width = out.width;
  canvas.height = out.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser canvas rendering is unavailable.');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(
    img,
    rect.x,
    rect.y,
    rect.width,
    rect.height,
    0,
    0,
    out.width,
    out.height
  );

  if (enhancementSettings && hasActiveEnhancements(enhancementSettings)) {
    const imgData = ctx.getImageData(0, 0, out.width, out.height);
    const enhancedPixels = applyEnhancementsToImageData(imgData, enhancementSettings);
    const outImageData = ctx.createImageData(out.width, out.height);
    outImageData.data.set(enhancedPixels);
    ctx.putImageData(outImageData, 0, 0);
  }

  const outputMime = preferredMimeType === 'image/png' ? 'image/png' : 'image/jpeg';
  const ext = outputMime === 'image/png' ? '.png' : '.jpg';
  const safeBaseName = (
    originalFileName
      .replace(/\.[^.]+$/, '')
      .replace(/[^a-zA-Z0-9_-]/g, '_') || 'camp_photo'
  ).slice(0, 72);

  let blob: Blob | null = null;
  try {
    blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), outputMime, 0.92)
    );
  } catch {
    throw new Error(
      'Unable to export cropped image due to cross-origin restrictions on the source URL.'
    );
  }

  if (!blob) {
    throw new Error('Unable to encode edited photograph.');
  }

  return {
    blob,
    fileName: `${safeBaseName}_studio${ext}`,
    mimeType: outputMime,
    width: out.width,
    height: out.height,
  };
}

async function optimizeImageForWeb(file: File): Promise<{ blob: Blob; fileName: string; mimeType: string }> {
  const lowerName = file.name.toLowerCase();
  const safeBaseName = (file.name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]/g, '_') || 'camp_photo').slice(0, 80);

  // Skip canvas re-encoding for small already-web-ready JPEGs/WebPs under 600KB
  if (file.size <= 600 * 1024 && (file.type === 'image/jpeg' || file.type === 'image/webp')) {
    return {
      blob: file,
      fileName: `${safeBaseName}${file.type === 'image/webp' ? '.webp' : '.jpg'}`,
      mimeType: file.type,
    };
  }

  // Decode image cleanly in browser; fall back to original file if browser cannot decode (e.g., HEIC)
  try {
    const objectUrl = URL.createObjectURL(file);
    try {
      const img = await loadHtmlImage(objectUrl);

      const width = img.naturalWidth || img.width;
      const height = img.naturalHeight || img.height;
      if (!width || !height) {
        return { blob: file, fileName: file.name, mimeType: file.type || 'image/jpeg' };
      }

      const scale = Math.min(1, MAX_IMAGE_DIMENSION / Math.max(width, height));
      const targetWidth = Math.max(1, Math.round(width * scale));
      const targetHeight = Math.max(1, Math.round(height * scale));

      const canvas = document.createElement('canvas');
      canvas.width = targetWidth;
      canvas.height = targetHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        return { blob: file, fileName: file.name, mimeType: file.type || 'image/jpeg' };
      }

      ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
      const outputMime = lowerName.endsWith('.png') && file.size < 2 * 1024 * 1024 ? 'image/png' : 'image/jpeg';
      const ext = outputMime === 'image/png' ? '.png' : '.jpg';

      const encodedBlob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), outputMime, 0.86)
      );

      if (!encodedBlob || encodedBlob.size >= file.size * 1.1) {
        return { blob: file, fileName: file.name, mimeType: file.type || 'image/jpeg' };
      }

      return {
        blob: encodedBlob,
        fileName: `${safeBaseName}${ext}`,
        mimeType: outputMime,
      };
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  } catch {
    return {
      blob: file,
      fileName: file.name,
      mimeType: file.type || 'image/jpeg',
    };
  }
}

async function uploadPreparedBlobToCloudinary(
  blob: Blob,
  fileName: string,
  mimeType: string,
  folder: CampMediaFolder,
  onProgress?: (percent: number) => void,
  resourceType: 'image' | 'video' = 'image'
): Promise<UploadedMediaMetadata> {
  const config = getCloudinaryUploadConfig();
  if (config.source === 'none') {
    throw new Error(
      'Direct device upload requires a free Cloudinary Cloud Name and Unsigned Upload Preset.'
    );
  }

  const formData = new FormData();
  formData.append('file', blob, fileName);
  formData.append('upload_preset', config.uploadPreset);
  formData.append('folder', `manjaro-wildlife-eco-camp/${folder}`);

  const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(config.cloudName)}/${resourceType}/upload`;
  const baseProgress = resourceType === 'video' ? 5 : 25;
  const mediaLabel = resourceType === 'video' ? 'video' : 'photograph';

  const responsePayload = await new Promise<{
    secure_url?: string;
    bytes?: number;
    format?: string;
    error?: { message?: string };
  }>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', endpoint);

    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable && evt.total > 0) {
        const pct = Math.min(95, Math.round(baseProgress + (evt.loaded / evt.total) * (95 - baseProgress)));
        onProgress?.(pct);
      }
    };

    xhr.onload = () => {
      try {
        const parsed = JSON.parse(xhr.responseText || '{}') as {
          secure_url?: string;
          bytes?: number;
          format?: string;
          error?: { message?: string };
        };
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(parsed);
        } else {
          reject(
            new Error(
              parsed.error?.message ||
                `${resourceType === 'video' ? 'Video' : 'Image'} upload failed (HTTP ${xhr.status}). Check your Cloudinary Cloud Name and Unsigned Upload Preset.`
            )
          );
        }
      } catch {
        reject(new Error(`${resourceType === 'video' ? 'Video' : 'Image'} upload failed (HTTP ${xhr.status}).`));
      }
    };

    xhr.onerror = () => {
      reject(
        new Error(
          `Network error while uploading ${mediaLabel}. Check your connection and try again.`
        )
      );
    };

    xhr.send(formData);
  });

  const rawUrl = responsePayload.secure_url || '';
  const check = validateMediaUrl(rawUrl, resourceType);
  if (!check.valid) {
    throw new Error(
      check.error || `Upload service returned an invalid HTTPS ${mediaLabel} URL.`
    );
  }

  onProgress?.(100);

  return {
    url: check.normalizedUrl,
    mediaType: resourceType,
    fileName,
    mimeType,
    fileSize: typeof responsePayload.bytes === 'number' ? responsePayload.bytes : blob.size,
  };
}

export async function uploadEditedPhotoBlob(
  blob: Blob,
  fileName: string,
  mimeType: string,
  folder: CampMediaFolder,
  onProgress?: (percent: number) => void
): Promise<UploadedMediaMetadata> {
  onProgress?.(20);
  return uploadPreparedBlobToCloudinary(blob, fileName, mimeType, folder, onProgress, 'image');
}

export async function uploadCampPhotoFile(
  file: File,
  folder: CampMediaFolder,
  onProgress?: (percent: number) => void
): Promise<UploadedMediaMetadata> {
  const config = getCloudinaryUploadConfig();
  if (config.source === 'none') {
    throw new Error(
      'Direct device upload requires a free Cloudinary Cloud Name and Unsigned Upload Preset.'
    );
  }

  validateDevicePhotoFile(file);

  onProgress?.(10);
  const optimized = await optimizeImageForWeb(file);
  onProgress?.(25);

  return uploadPreparedBlobToCloudinary(
    optimized.blob,
    optimized.fileName,
    optimized.mimeType,
    folder,
    onProgress,
    'image'
  );
}

export async function uploadCampVideoFile(
  file: File,
  folder: CampMediaFolder,
  onProgress?: (percent: number) => void
): Promise<UploadedMediaMetadata> {
  const config = getCloudinaryUploadConfig();
  if (config.source === 'none') {
    throw new Error(
      'Direct video upload requires a free Cloudinary Cloud Name and Unsigned Upload Preset.'
    );
  }

  validateDeviceVideoFile(file);

  const lowerName = (file.name || '').toLowerCase();
  const isWebm = file.type.toLowerCase() === 'video/webm' || lowerName.endsWith('.webm');
  const ext = isWebm ? '.webm' : '.mp4';
  const safeBase = (
    (file.name || 'camp_hero_video')
      .replace(/\.[^.]+$/, '')
      .replace(/[^a-zA-Z0-9_-]/g, '_') || 'camp_hero_video'
  ).slice(0, 80);
  const resolvedMime = file.type || (isWebm ? 'video/webm' : 'video/mp4');

  onProgress?.(5);
  return uploadPreparedBlobToCloudinary(
    file,
    `${safeBase}${ext}`,
    resolvedMime,
    folder,
    onProgress,
    'video'
  );
}

export type BatchUploadItemStatus = 'queued' | 'uploading' | 'uploaded' | 'failed';

export interface BatchUploadQueueItem {
  id: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  mediaKind?: 'image' | 'video';
  previewUrl: string;
  file?: File;
  editedBlob?: {
    blob: Blob;
    fileName: string;
    mimeType: string;
  };
  status: BatchUploadItemStatus;
  progress: number;
  error?: string;
  uploadedMeta?: UploadedMediaMetadata;
}

export interface BatchProgressSummary {
  total: number;
  queued: number;
  uploading: number;
  uploaded: number;
  failed: number;
  overallPercent: number;
  isRunning: boolean;
}

export function deriveReadablePhotoTitle(
  fileName: string,
  fallbackPrefix?: string,
  index?: number
): string {
  const prefix = (fallbackPrefix || '').trim();
  if (prefix) {
    if (typeof index === 'number') {
      const seq = String(index + 1).padStart(2, '0');
      return `${prefix} ${seq}`.slice(0, 140);
    }
    return prefix.slice(0, 140);
  }
  const stem = fileName
    .replace(/\.[^.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (stem.length >= 2) {
    return (stem.charAt(0).toUpperCase() + stem.slice(1)).slice(0, 140);
  }
  return typeof index === 'number' ? `Camp Photograph ${index + 1}` : 'Camp Photograph';
}

export function reorderPhotoList<T>(items: T[], index: number, delta: -1 | 1): T[] {
  const target = index + delta;
  if (index < 0 || index >= items.length || target < 0 || target >= items.length) {
    return items;
  }
  const copy = [...items];
  const [moved] = copy.splice(index, 1);
  copy.splice(target, 0, moved);
  return copy;
}

export function setPrimaryPhoto<T>(items: T[], index: number): T[] {
  if (index <= 0 || index >= items.length) return items;
  const copy = [...items];
  const [chosen] = copy.splice(index, 1);
  return [chosen, ...copy];
}

export function replacePhotoAt<T>(items: T[], index: number, replacement: T): T[] {
  if (index < 0 || index >= items.length) return items;
  return items.map((item, idx) => (idx === index ? replacement : item));
}

export function removePhotoAt<T>(items: T[], index: number): T[] {
  if (index < 0 || index >= items.length) return items;
  return items.filter((_, idx) => idx !== index);
}

export function mergeUniquePhotoUrls(
  existing: string[],
  additions: string[],
  maxItems?: number
): string[] {
  const seen = new Set<string>();
  const merged: string[] = [];
  for (const url of [...existing, ...additions]) {
    const clean = url.trim();
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    merged.push(clean);
    if (typeof maxItems === 'number' && merged.length >= maxItems) break;
  }
  return merged;
}

export function computeBatchProgressSummary(items: BatchUploadQueueItem[]): BatchProgressSummary {
  const total = items.length;
  if (total === 0) {
    return {
      total: 0,
      queued: 0,
      uploading: 0,
      uploaded: 0,
      failed: 0,
      overallPercent: 0,
      isRunning: false,
    };
  }

  let queued = 0;
  let uploading = 0;
  let uploaded = 0;
  let failed = 0;
  let progressSum = 0;

  for (const item of items) {
    if (item.status === 'queued') queued += 1;
    else if (item.status === 'uploading') uploading += 1;
    else if (item.status === 'uploaded') uploaded += 1;
    else if (item.status === 'failed') failed += 1;

    if (item.status === 'uploaded') {
      progressSum += 100;
    } else if (item.status === 'uploading') {
      progressSum += Math.max(0, Math.min(99, item.progress));
    }
  }

  return {
    total,
    queued,
    uploading,
    uploaded,
    failed,
    overallPercent: Math.round(progressSum / total),
    isRunning: uploading > 0,
  };
}

let queueSeq = 0;
export function nextBatchItemId(): string {
  queueSeq += 1;
  return `q_${Date.now()}_${queueSeq}`;
}

export function createBatchQueueItems(
  files: File[],
  options: {
    acceptedKinds?: 'image' | 'video' | 'both';
    maxSelectable?: number;
    createPreviewUrl?: (file: File) => string;
    idFactory?: () => string;
  } = {}
): {
  accepted: BatchUploadQueueItem[];
  rejected: Array<{ fileName: string; error: string }>;
} {
  const accepted: BatchUploadQueueItem[] = [];
  const rejected: Array<{ fileName: string; error: string }> = [];
  const createPreview =
    options.createPreviewUrl ||
    ((file: File) => (typeof URL !== 'undefined' ? URL.createObjectURL(file) : ''));
  const makeId = options.idFactory || nextBatchItemId;
  const acceptedKinds = options.acceptedKinds ?? 'image';

  for (const file of files) {
    if (
      typeof options.maxSelectable === 'number' &&
      accepted.length >= options.maxSelectable
    ) {
      rejected.push({
        fileName: file.name,
        error: `Maximum ${options.maxSelectable} additional media slot${
          options.maxSelectable === 1 ? '' : 's'
        } available in this section.`,
      });
      continue;
    }

    try {
      const treatAsVideo =
        acceptedKinds === 'video' || (acceptedKinds === 'both' && isVideoFile(file));

      if (treatAsVideo) {
        validateDeviceVideoFile(file);
        accepted.push({
          id: makeId(),
          fileName: file.name,
          fileSize: file.size,
          mimeType: file.type || (file.name.toLowerCase().endsWith('.webm') ? 'video/webm' : 'video/mp4'),
          mediaKind: 'video',
          previewUrl: createPreview(file),
          file,
          status: 'queued',
          progress: 0,
        });
      } else {
        validateDevicePhotoFile(file);
        accepted.push({
          id: makeId(),
          fileName: file.name,
          fileSize: file.size,
          mimeType: file.type || 'image/jpeg',
          mediaKind: 'image',
          previewUrl: createPreview(file),
          file,
          status: 'queued',
          progress: 0,
        });
      }
    } catch (err) {
      rejected.push({
        fileName: file.name,
        error: err instanceof Error ? err.message : 'Unsupported media file.',
      });
    }
  }

  return { accepted, rejected };
}

export interface ControlledBatchUploadOptions {
  items: BatchUploadQueueItem[];
  folder: CampMediaFolder;
  targetStatuses?: Array<'queued' | 'failed'>;
  concurrency?: number;
  uploadFileFn?: (
    file: File,
    folder: CampMediaFolder,
    onProgress?: (percent: number) => void
  ) => Promise<UploadedMediaMetadata>;
  uploadVideoFn?: (
    file: File,
    folder: CampMediaFolder,
    onProgress?: (percent: number) => void
  ) => Promise<UploadedMediaMetadata>;
  uploadBlobFn?: (
    blob: Blob,
    fileName: string,
    mimeType: string,
    folder: CampMediaFolder,
    onProgress?: (percent: number) => void
  ) => Promise<UploadedMediaMetadata>;
  onItemPatch: (id: string, patch: Partial<BatchUploadQueueItem>) => void;
  onItemSuccess?: (id: string, meta: UploadedMediaMetadata) => void | Promise<void>;
}

export async function runControlledBatchUpload({
  items,
  folder,
  targetStatuses = ['queued', 'failed'],
  concurrency = 3,
  uploadFileFn = uploadCampPhotoFile,
  uploadVideoFn = uploadCampVideoFile,
  uploadBlobFn = uploadEditedPhotoBlob,
  onItemPatch,
  onItemSuccess,
}: ControlledBatchUploadOptions): Promise<{
  succeeded: UploadedMediaMetadata[];
  failedIds: string[];
}> {
  const candidates = items.filter((item) =>
    targetStatuses.includes(item.status as 'queued' | 'failed')
  );
  if (candidates.length === 0) {
    return { succeeded: [], failedIds: [] };
  }

  const workerCount = Math.max(1, Math.min(4, Math.floor(concurrency)));
  const succeeded: UploadedMediaMetadata[] = [];
  const failedIds: string[] = [];
  let cursor = 0;

  const runWorker = async () => {
    while (true) {
      const idx = cursor;
      cursor += 1;
      if (idx >= candidates.length) break;

      const item = candidates[idx];
      onItemPatch(item.id, {
        status: 'uploading',
        progress: 5,
        error: undefined,
      });

      try {
        const handleProgress = (pct: number) => {
          onItemPatch(item.id, { progress: pct, status: 'uploading' });
        };

        let meta: UploadedMediaMetadata;
        if (item.editedBlob) {
          meta = await uploadBlobFn(
            item.editedBlob.blob,
            item.editedBlob.fileName,
            item.editedBlob.mimeType,
            folder,
            handleProgress
          );
        } else if (item.file) {
          const isVid = item.mediaKind === 'video' || isVideoFile(item.file);
          meta = isVid
            ? await uploadVideoFn(item.file, folder, handleProgress)
            : await uploadFileFn(item.file, folder, handleProgress);
        } else {
          throw new Error('Selected media file is no longer available in memory.');
        }

        succeeded.push(meta);
        onItemPatch(item.id, {
          status: 'uploaded',
          progress: 100,
          error: undefined,
          uploadedMeta: meta,
        });
        await onItemSuccess?.(item.id, meta);
      } catch (err) {
        failedIds.push(item.id);
        onItemPatch(item.id, {
          status: 'failed',
          progress: 0,
          error: err instanceof Error ? err.message : 'Upload failed. Retry this file.',
        });
      }
    }
  };

  await Promise.all(Array.from({ length: Math.min(workerCount, candidates.length) }, runWorker));

  return { succeeded, failedIds };
}

