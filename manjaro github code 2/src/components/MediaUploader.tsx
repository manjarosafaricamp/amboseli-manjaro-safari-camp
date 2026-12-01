import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Crop as CropIcon,
  Film,
  FolderOpen,
  Image as ImageIcon,
  Images,
  Link2,
  Loader2,
  RotateCcw,
  Settings,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useCampData } from '../contexts/CampDataContext';
import {
  BatchUploadQueueItem,
  clearLocalCloudinaryConfig,
  computeBatchProgressSummary,
  createBatchQueueItems,
  getCloudinaryUploadConfig,
  runControlledBatchUpload,
  saveLocalCloudinaryConfig,
} from '../lib/imageUpload';
import { parseVideoSource, validateMediaUrl } from '../lib/mediaUrls';
import { CampMediaFolder, UploadedMediaMetadata } from '../types/cms';
import { PhotoEditorModal } from './PhotoEditorModal';
import { SafeImage } from './SafeImage';

interface MediaUploaderProps {
  folder: CampMediaFolder;
  acceptedKinds: 'image' | 'video' | 'both';
  label: string;
  helperText?: string;
  currentUrl?: string;
  currentMediaType?: 'image' | 'video';
  canUpload?: boolean;
  multiple?: boolean;
  maxBatchItems?: number;
  hideCurrentUrlPreview?: boolean;
  onMediaReady: (metadata: UploadedMediaMetadata) => void | Promise<void>;
  onBatchComplete?: (items: UploadedMediaMetadata[]) => void | Promise<void>;
  onExternalUrlChange?: (url: string) => void;
  onRemove?: () => void | Promise<void>;
  openEditorSignal?: number;
}

const FOLDER_DISPLAY_LABELS: Record<CampMediaFolder, string> = {
  hero: 'Homepage Hero',
  gallery: 'Gallery & Archive',
  accommodation: 'Accommodation Suites',
  experiences: 'Our Camp & Experiences',
  dining: 'Dining Spaces',
  about: 'About Amboseli Manjaro',
  content: 'General Content',
};

function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export const MediaUploader: React.FC<MediaUploaderProps> = ({
  folder,
  acceptedKinds,
  label,
  helperText,
  currentUrl = '',
  currentMediaType = 'image',
  canUpload = true,
  multiple,
  maxBatchItems,
  hideCurrentUrlPreview = false,
  onMediaReady,
  onBatchComplete,
  onExternalUrlChange,
  onRemove,
  openEditorSignal,
}) => {
  const { gallery } = useCampData();
  const inputId = useId();
  const fileInputId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const allowsPhotoFileUpload = acceptedKinds !== 'video';
  const allowsDeviceFileUpload = true;
  const allowsMultipleUpload = allowsPhotoFileUpload && (multiple ?? true);
  const fileInputAccept =
    acceptedKinds === 'video'
      ? 'video/mp4,video/webm,.mp4,.webm'
      : acceptedKinds === 'both'
      ? 'image/jpeg,image/png,image/webp,image/avif,image/heic,video/mp4,video/webm,.mp4,.webm'
      : 'image/jpeg,image/png,image/webp,image/avif,image/heic';

  const [draftUrl, setDraftUrl] = useState(currentUrl);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [imageDimensions, setImageDimensions] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [showLibrary, setShowLibrary] = useState(false);
  const [selectedLibraryUrls, setSelectedLibraryUrls] = useState<string[]>([]);
  const [isDragActive, setIsDragActive] = useState(false);

  const [uploadConfig, setUploadConfig] = useState(() => getCloudinaryUploadConfig());
  const [showUploadSetup, setShowUploadSetup] = useState(false);
  const [cloudNameDraft, setCloudNameDraft] = useState(uploadConfig.cloudName);
  const [presetDraft, setPresetDraft] = useState(uploadConfig.uploadPreset);

  const [uploadQueue, setUploadQueue] = useState<BatchUploadQueueItem[]>([]);
  const [isBatchUploading, setIsBatchUploading] = useState(false);
  const uploadQueueRef = useRef<BatchUploadQueueItem[]>([]);
  uploadQueueRef.current = uploadQueue;
  const committedIdsRef = useRef<Set<string>>(new Set());
  const ownedBlobUrlsRef = useRef<Set<string>>(new Set());

  const [editorSession, setEditorSession] = useState<{
    sourceUrl: string;
    fileName: string;
    mode: 'new-upload' | 'edit-existing';
    revokeOnClose: boolean;
    queueItemId?: string;
  } | null>(null);
  const handledSignalRef = useRef<number>(openEditorSignal ?? 0);

  useEffect(() => {
    setDraftUrl(currentUrl);
    setPreviewError(null);
    setImageDimensions(null);
  }, [currentUrl]);

  useEffect(() => {
    return () => {
      if (editorSession?.revokeOnClose) {
        URL.revokeObjectURL(editorSession.sourceUrl);
      }
    };
  }, [editorSession]);

  useEffect(() => {
    const ownedSet = ownedBlobUrlsRef.current;
    return () => {
      ownedSet.forEach((blobUrl) => {
        try {
          URL.revokeObjectURL(blobUrl);
        } catch {
          // Ignore already revoked URLs
        }
      });
      ownedSet.clear();
    };
  }, []);

  const libraryChoices = useMemo(() => {
    return gallery.filter((item) => {
      if (acceptedKinds === 'both') return true;
      return item.mediaType === acceptedKinds;
    });
  }, [gallery, acceptedKinds]);

  const batchSummary = useMemo(
    () => computeBatchProgressSummary(uploadQueue),
    [uploadQueue]
  );

  const activeCandidateUrl = draftUrl.trim();
  const liveValidation = useMemo(() => {
    if (!activeCandidateUrl) return null;
    return validateMediaUrl(activeCandidateUrl, acceptedKinds);
  }, [activeCandidateUrl, acceptedKinds]);

  const previewUrl = liveValidation?.valid ? liveValidation.normalizedUrl : '';
  const previewMediaType: 'image' | 'video' =
    liveValidation?.mediaType ||
    currentMediaType ||
    (acceptedKinds === 'video' ? 'video' : 'image');

  const parsedPreviewVideo = useMemo(
    () => (previewMediaType === 'video' && previewUrl ? parseVideoSource(previewUrl) : null),
    [previewMediaType, previewUrl]
  );

  const handleDraftInputChange = (nextValue: string) => {
    setDraftUrl(nextValue);
    setErrorMsg(null);
    setSuccessMsg(null);
    setPreviewError(null);
    setImageDimensions(null);

    if (onExternalUrlChange) {
      const trimmed = nextValue.trim();
      if (!trimmed) {
        onExternalUrlChange('');
      } else {
        const res = validateMediaUrl(trimmed, acceptedKinds);
        if (res.valid) {
          onExternalUrlChange(res.normalizedUrl);
        }
      }
    }
  };

  const handleApplyUrl = async (urlToApply?: string) => {
    if (!canUpload) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    const target = (urlToApply ?? draftUrl).trim();
    const validation = validateMediaUrl(target, acceptedKinds);
    if (!validation.valid || !validation.mediaType) {
      setErrorMsg(validation.error || 'Enter a valid media URL.');
      return;
    }

    await onMediaReady({
      url: validation.normalizedUrl,
      mediaType: validation.mediaType,
    });

    if (onExternalUrlChange) {
      onExternalUrlChange(validation.normalizedUrl);
    } else {
      setDraftUrl('');
    }

    setSuccessMsg(
      currentUrl && onExternalUrlChange
        ? 'Media updated and ready to save.'
        : 'Media validated and applied.'
    );
  };

  const handleApplySelectedLibraryItems = async () => {
    if (!canUpload || selectedLibraryUrls.length === 0) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    const validItems: UploadedMediaMetadata[] = [];
    const seen = new Set<string>();
    const limit = typeof maxBatchItems === 'number' ? Math.max(0, maxBatchItems) : undefined;

    for (const url of selectedLibraryUrls) {
      if (limit !== undefined && validItems.length >= limit) break;
      const check = validateMediaUrl(url, acceptedKinds);
      if (check.valid && check.mediaType && !seen.has(check.normalizedUrl)) {
        seen.add(check.normalizedUrl);
        validItems.push({
          url: check.normalizedUrl,
          mediaType: check.mediaType,
        });
      }
    }

    if (validItems.length === 0) {
      setErrorMsg('No compatible media URLs selected from camp library.');
      return;
    }

    if (onBatchComplete) {
      await onBatchComplete(validItems);
    } else {
      for (const item of validItems) {
        await onMediaReady(item);
      }
    }

    setSelectedLibraryUrls([]);
    setShowLibrary(false);
    setSuccessMsg(
      `Added ${validItems.length} photograph${validItems.length === 1 ? '' : 's'} from camp library.`
    );
  };

  const closeEditorSession = () => {
    setEditorSession((prev) => {
      if (prev?.revokeOnClose) {
        URL.revokeObjectURL(prev.sourceUrl);
      }
      return null;
    });
  };

  const openCropEditorForUrl = (targetUrl: string) => {
    if (!canUpload || !targetUrl) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    const activeConfig = getCloudinaryUploadConfig();
    setUploadConfig(activeConfig);
    if (activeConfig.source === 'none') {
      setShowUploadSetup(true);
      setErrorMsg(
        'Enter your free Cloudinary Cloud Name and Unsigned Upload Preset below before saving cropped photographs.'
      );
      return;
    }

    const derivedName = targetUrl.split('/').pop()?.split('?')[0] || 'camp_photo.jpg';
    setEditorSession({
      sourceUrl: targetUrl,
      fileName: derivedName,
      mode: 'edit-existing',
      revokeOnClose: false,
    });
  };

  const openCropEditorForQueueItem = (item: BatchUploadQueueItem) => {
    if (!canUpload || isBatchUploading || item.status === 'uploading') return;
    setErrorMsg(null);
    setSuccessMsg(null);

    const activeConfig = getCloudinaryUploadConfig();
    setUploadConfig(activeConfig);
    if (activeConfig.source === 'none') {
      setShowUploadSetup(true);
      setErrorMsg(
        'Enter your free Cloudinary Cloud Name and Unsigned Upload Preset below before cropping and uploading.'
      );
      return;
    }

    setEditorSession({
      sourceUrl: item.previewUrl,
      fileName: item.fileName,
      mode: 'new-upload',
      revokeOnClose: false,
      queueItemId: item.id,
    });
  };

  useEffect(() => {
    if (!openEditorSignal || openEditorSignal === handledSignalRef.current) return;
    handledSignalRef.current = openEditorSignal;
    const candidate = currentUrl.trim() || previewUrl;
    const check = candidate ? validateMediaUrl(candidate, acceptedKinds) : null;
    if (check?.valid && check.mediaType === 'image' && canUpload) {
      openCropEditorForUrl(check.normalizedUrl);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openEditorSignal, currentUrl, previewUrl, acceptedKinds, canUpload]);

  const enqueueSelectedFiles = (rawFiles: File[]) => {
    if (!canUpload || rawFiles.length === 0) return;

    setErrorMsg(null);
    setSuccessMsg(null);

    const activeConfig = getCloudinaryUploadConfig();
    setUploadConfig(activeConfig);
    if (activeConfig.source === 'none') {
      setShowUploadSetup(true);
      setErrorMsg(
        acceptedKinds === 'video'
          ? 'Enter your free Cloudinary Cloud Name and Unsigned Upload Preset below to upload MP4/WebM videos directly, or paste an HTTPS video URL.'
          : 'Enter your free Cloudinary Cloud Name and Unsigned Upload Preset below to upload photographs or videos from your device, or paste an HTTPS URL.'
      );
      return;
    }

    const existingPendingOrUploaded = uploadQueueRef.current.filter(
      (q) => q.status === 'queued' || q.status === 'uploading' || q.status === 'failed'
    ).length;

    const remainingCapacity =
      typeof maxBatchItems === 'number'
        ? Math.max(0, maxBatchItems - existingPendingOrUploaded)
        : undefined;

    if (remainingCapacity !== undefined && remainingCapacity <= 0) {
      setErrorMsg(
        `This section is already at its limit (${maxBatchItems} slots). Remove an item or upload a single replacement.`
      );
      return;
    }

    const filesToQueue = allowsMultipleUpload ? rawFiles : rawFiles.slice(0, 1);

    const { accepted, rejected } = createBatchQueueItems(filesToQueue, {
      acceptedKinds,
      maxSelectable: remainingCapacity,
      createPreviewUrl: (file) => {
        const objectUrl = URL.createObjectURL(file);
        ownedBlobUrlsRef.current.add(objectUrl);
        return objectUrl;
      },
    });

    if (accepted.length > 0) {
      setUploadQueue((prev) =>
        allowsMultipleUpload ? [...prev, ...accepted] : [...accepted]
      );
    }

    if (rejected.length > 0) {
      const firstFew = rejected
        .slice(0, 3)
        .map((r) => `${r.fileName}: ${r.error}`)
        .join(' ');
      setErrorMsg(
        rejected.length > 3
          ? `${firstFew} (+${rejected.length - 3} more skipped)`
          : firstFew
      );
    }
  };

  const handleDevicePhotoSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    enqueueSelectedFiles(fileList);
  };

  const handleRemoveQueueItem = (itemId: string) => {
    setUploadQueue((prev) => {
      const target = prev.find((q) => q.id === itemId);
      if (target && target.status === 'uploading') return prev;
      if (target?.previewUrl && ownedBlobUrlsRef.current.has(target.previewUrl)) {
        URL.revokeObjectURL(target.previewUrl);
        ownedBlobUrlsRef.current.delete(target.previewUrl);
      }
      committedIdsRef.current.delete(itemId);
      return prev.filter((q) => q.id !== itemId);
    });
  };

  const handleClearQueue = (onlyUploaded = false) => {
    setUploadQueue((prev) => {
      const next: BatchUploadQueueItem[] = [];
      for (const item of prev) {
        const shouldKeep = onlyUploaded
          ? item.status !== 'uploaded'
          : item.status === 'uploading';
        if (shouldKeep) {
          next.push(item);
        } else {
          if (item.previewUrl && ownedBlobUrlsRef.current.has(item.previewUrl)) {
            URL.revokeObjectURL(item.previewUrl);
            ownedBlobUrlsRef.current.delete(item.previewUrl);
          }
          committedIdsRef.current.delete(item.id);
        }
      }
      return next;
    });
  };

  const commitUploadedItems = async (itemsWithMeta: Array<{ id: string; meta: UploadedMediaMetadata }>) => {
    const fresh: UploadedMediaMetadata[] = [];
    for (const entry of itemsWithMeta) {
      if (committedIdsRef.current.has(entry.id)) continue;
      committedIdsRef.current.add(entry.id);
      fresh.push(entry.meta);
    }
    if (fresh.length === 0) return;

    if (onBatchComplete) {
      await onBatchComplete(fresh);
    } else {
      for (const meta of fresh) {
        await onMediaReady(meta);
      }
      const last = fresh[fresh.length - 1];
      if (onExternalUrlChange && last) {
        setDraftUrl(last.url);
        onExternalUrlChange(last.url);
      }
    }
  };

  const runBatchUpload = async (
    targetStatuses: Array<'queued' | 'failed'>,
    singleItemId?: string
  ) => {
    if (!canUpload || isBatchUploading) return;

    const activeConfig = getCloudinaryUploadConfig();
    setUploadConfig(activeConfig);
    if (activeConfig.source === 'none') {
      setShowUploadSetup(true);
      setErrorMsg(
        'Enter your free Cloudinary Cloud Name and Unsigned Upload Preset before uploading.'
      );
      return;
    }

    const sourceItems = singleItemId
      ? uploadQueueRef.current.filter((item) => item.id === singleItemId)
      : uploadQueueRef.current;

    const candidates = sourceItems.filter((item) =>
      targetStatuses.includes(item.status as 'queued' | 'failed')
    );
    if (candidates.length === 0) return;

    setErrorMsg(null);
    setSuccessMsg(null);
    setIsBatchUploading(true);

    const newlyUploaded: Array<{ id: string; meta: UploadedMediaMetadata }> = [];

    try {
      const result = await runControlledBatchUpload({
        items: candidates,
        folder,
        targetStatuses,
        concurrency: 3,
        onItemPatch: (id, patch) => {
          setUploadQueue((prev) =>
            prev.map((q) => (q.id === id ? { ...q, ...patch } : q))
          );
        },
        onItemSuccess: (id, meta) => {
          newlyUploaded.push({ id, meta });
        },
      });

      if (newlyUploaded.length > 0) {
        await commitUploadedItems(newlyUploaded);
      }

      if (result.failedIds.length === 0 && newlyUploaded.length > 0) {
        const allVideos = newlyUploaded.every((item) => item.meta.mediaType === 'video');
        const allImages = newlyUploaded.every((item) => item.meta.mediaType === 'image');
        const noun = allVideos
          ? newlyUploaded.length === 1
            ? 'video'
            : 'videos'
          : allImages
          ? newlyUploaded.length === 1
            ? 'photograph'
            : 'photographs'
          : newlyUploaded.length === 1
          ? 'media file'
          : 'media files';
        setSuccessMsg(
          `${newlyUploaded.length} ${noun} uploaded successfully. Preview below and save to publish live.`
        );
      } else if (result.failedIds.length > 0 && newlyUploaded.length > 0) {
        setSuccessMsg(
          `${newlyUploaded.length} file${newlyUploaded.length === 1 ? '' : 's'} uploaded safely. ${result.failedIds.length} failed and can be retried without re-uploading completed files.`
        );
      } else if (result.failedIds.length > 0) {
        setErrorMsg(
          `${result.failedIds.length} file${result.failedIds.length === 1 ? '' : 's'} failed to upload. Check your connection or Cloudinary preset and click Retry.`
        );
      }
    } finally {
      setIsBatchUploading(false);
    }
  };

  const handleCroppedUploadComplete = async (meta: UploadedMediaMetadata) => {
    const queueItemId = editorSession?.queueItemId;
    const wasEditingExisting = editorSession?.mode === 'edit-existing';
    closeEditorSession();

    if (queueItemId) {
      setUploadQueue((prev) =>
        prev.map((q) =>
          q.id === queueItemId
            ? { ...q, status: 'uploaded', progress: 100, error: undefined, uploadedMeta: meta }
            : q
        )
      );
      await commitUploadedItems([{ id: queueItemId, meta }]);
      setSuccessMsg('Cropped photograph uploaded and added cleanly.');
      return;
    }

    await onMediaReady(meta);
    if (onExternalUrlChange) {
      setDraftUrl(meta.url);
      onExternalUrlChange(meta.url);
    } else {
      setDraftUrl('');
    }
    setPreviewError(null);
    setSuccessMsg(
      wasEditingExisting
        ? 'Edited photograph uploaded to replace the previous image. Save the form to publish changes.'
        : 'Cropped photograph uploaded and ready. Save the form to publish changes.'
    );
  };

  const handleSaveUploadSetup = () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const next = saveLocalCloudinaryConfig(cloudNameDraft, presetDraft);
      setUploadConfig(next);
      setShowUploadSetup(false);
      setSuccessMsg('Direct photo upload configured for this browser.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Invalid upload configuration.');
    }
  };

  const handleClearCurrent = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setPreviewError(null);
    setImageDimensions(null);
    setDraftUrl('');
    if (onRemove) {
      await onRemove();
    } else if (onExternalUrlChange) {
      onExternalUrlChange('');
    }
    setSuccessMsg('Media cleared from this slot.');
  };

  const queuedOrFailedCount = batchSummary.queued + batchSummary.failed;

  return (
    <div className="space-y-3 border border-[#1D201D]/15 bg-[#F6F3EC]/70 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <label
            htmlFor={inputId}
            className="block text-xs uppercase tracking-wider text-[#6C523B] font-medium"
          >
            {label}
          </label>
          <p className="text-[11px] text-[#1D201D]/60 mt-0.5">
            {helperText ||
              (acceptedKinds === 'image'
                ? 'Select 1 or many photographs (5, 10, 20+) from your device, paste an HTTPS image URL, or pick from the camp library.'
                : acceptedKinds === 'video'
                ? 'Upload an MP4 or WebM video from your computer, paste a direct HTTPS video / YouTube / Vimeo link, or pick a saved camp video.'
                : 'Select photographs or MP4/WebM videos from your device, paste an HTTPS media URL, or pick from the camp library.')}
          </p>
        </div>

        <span className="text-[11px] font-mono text-[#6C523B]">
          {FOLDER_DISPLAY_LABELS[folder]}
        </span>
      </div>

      {canUpload ? (
        <div className="space-y-3">
          {/* Direct Device Upload Dropzone (Images and/or MP4/WebM Video) */}
          {allowsDeviceFileUpload && (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                if (!isDragActive) setIsDragActive(true);
              }}
              onDragLeave={() => setIsDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragActive(false);
                const droppedFiles = Array.from(e.dataTransfer.files || []);
                enqueueSelectedFiles(droppedFiles);
              }}
              className={`flex flex-wrap items-center justify-between gap-2 bg-white border p-2.5 transition-colors ${
                isDragActive ? 'border-[#1B3328] bg-[#EFEAE0]/60' : 'border-[#1D201D]/12'
              }`}
            >
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  id={fileInputId}
                  type="file"
                  multiple={allowsMultipleUpload}
                  accept={fileInputAccept}
                  onChange={(e) => void handleDevicePhotoSelected(e)}
                  className="sr-only"
                />
                <button
                  type="button"
                  disabled={Boolean(editorSession) || isBatchUploading}
                  onClick={() => {
                    const freshConfig = getCloudinaryUploadConfig();
                    setUploadConfig(freshConfig);
                    if (freshConfig.source === 'none') {
                      setShowUploadSetup((prev) => !prev);
                    } else {
                      fileInputRef.current?.click();
                    }
                  }}
                  className="inline-flex items-center gap-2 px-3.5 py-2 bg-[#1B3328] text-[#F6F3EC] text-xs tracking-[0.12em] uppercase hover:bg-[#11211A] disabled:opacity-50 cursor-pointer"
                >
                  {acceptedKinds === 'video' ? (
                    <Film className="w-3.5 h-3.5" />
                  ) : allowsMultipleUpload ? (
                    <Images className="w-3.5 h-3.5" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {uploadConfig.source === 'none'
                      ? acceptedKinds === 'video'
                        ? 'Set Up Device Video Upload'
                        : 'Set Up Device Upload'
                      : acceptedKinds === 'video'
                      ? 'Select MP4 / WebM Video'
                      : acceptedKinds === 'both'
                      ? 'Select Photos or Videos'
                      : allowsMultipleUpload
                      ? 'Select Photos (1 or Many)'
                      : 'Upload & Enhance Photo'}
                  </span>
                </button>

                <span className="text-[11px] text-[#1D201D]/65">
                  {uploadConfig.source !== 'none'
                    ? acceptedKinds === 'video'
                      ? `MP4 or WebM up to 100 MB (${uploadConfig.cloudName})`
                      : allowsMultipleUpload
                      ? `Drag & drop or multi-select (${uploadConfig.cloudName})`
                      : `Ready (${uploadConfig.cloudName})`
                    : 'Free Cloudinary unsigned preset'}
                </span>
              </div>

              {uploadConfig.source !== 'env' && (
                <button
                  type="button"
                  onClick={() => setShowUploadSetup((prev) => !prev)}
                  className="inline-flex items-center gap-1 text-[11px] text-[#6C523B] hover:text-[#1B3328] cursor-pointer"
                >
                  <Settings className="w-3.5 h-3.5" />
                  <span>{showUploadSetup ? 'Hide Setup' : 'Configure'}</span>
                </button>
              )}
            </div>
          )}

          {/* Optional Browser Cloudinary Unsigned Preset Configuration */}
          {showUploadSetup && allowsDeviceFileUpload && uploadConfig.source !== 'env' && (
            <div className="bg-white border border-[#1B3328]/20 p-3.5 space-y-3 text-xs">
              <p className="font-medium text-[#1B3328]">
                Direct Phone &amp; Computer Media Upload Setup (No Paid Firebase Plan Needed)
              </p>
              <p className="text-[11px] text-[#1D201D]/75 leading-relaxed">
                To upload original photos or MP4/WebM videos directly while staying on the free
                Firebase Spark plan, enter a free Cloudinary Cloud Name and Unsigned Upload Preset
                (Cloudinary Dashboard → Settings → Upload → Add Upload Preset → Signing Mode:
                Unsigned). You can also set <code>VITE_CLOUDINARY_CLOUD_NAME</code> and{' '}
                <code>VITE_CLOUDINARY_UPLOAD_PRESET</code> permanently in hosting settings.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={cloudNameDraft}
                  onChange={(e) => setCloudNameDraft(e.target.value)}
                  placeholder="Cloudinary Cloud Name"
                  className="px-3 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-xs font-mono"
                />
                <input
                  type="text"
                  value={presetDraft}
                  onChange={(e) => setPresetDraft(e.target.value)}
                  placeholder="Unsigned Upload Preset"
                  className="px-3 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-xs font-mono"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleSaveUploadSetup}
                  className="px-3.5 py-1.5 bg-[#1B3328] text-[#F6F3EC] text-[11px] tracking-[0.12em] uppercase cursor-pointer"
                >
                  Save Upload Settings
                </button>
                {uploadConfig.source === 'local' && (
                  <button
                    type="button"
                    onClick={() => {
                      clearLocalCloudinaryConfig();
                      setCloudNameDraft('');
                      setPresetDraft('');
                      setUploadConfig(getCloudinaryUploadConfig());
                    }}
                    className="px-3 py-1.5 border border-[#1D201D]/20 text-[11px] uppercase tracking-wider cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Batch Queue Previews, Controlled Upload & Failure Retry */}
          {uploadQueue.length > 0 && (
            <div className="bg-white border border-[#1B3328]/20 p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#1D201D]/10">
                <div>
                  <p className="text-xs font-medium text-[#1B3328] tabular-nums">
                    Upload Queue: {batchSummary.uploaded} / {batchSummary.total} Uploaded
                    {batchSummary.failed > 0 ? ` · ${batchSummary.failed} Failed` : ''}
                  </p>
                    <p className="text-[11px] text-[#6C523B]">
                      {acceptedKinds === 'video'
                        ? 'Preview your selected video below, then upload it to preview on the hero before publishing.'
                        : 'Review or remove selected items before uploading, or enhance individual shots.'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {batchSummary.queued > 0 && (
                      <button
                        type="button"
                        disabled={isBatchUploading}
                        onClick={() => void runBatchUpload(['queued', 'failed'])}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#1B3328] text-[#F6F3EC] text-[11px] uppercase tracking-wider hover:bg-[#11211A] disabled:opacity-50 cursor-pointer"
                      >
                        {isBatchUploading ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Upload className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {isBatchUploading
                            ? 'Uploading...'
                            : uploadQueue.every((q) => q.mediaKind === 'video')
                            ? queuedOrFailedCount === 1
                              ? 'Upload Video'
                              : `Upload ${queuedOrFailedCount} Videos`
                            : `Upload ${queuedOrFailedCount} ${
                                uploadQueue.some((q) => q.mediaKind === 'video')
                                  ? queuedOrFailedCount === 1
                                    ? 'File'
                                    : 'Files'
                                  : queuedOrFailedCount === 1
                                  ? 'Photo'
                                  : 'Photos'
                              }`}
                        </span>
                      </button>
                    )}

                    {batchSummary.failed > 0 && batchSummary.queued === 0 && (
                      <button
                        type="button"
                        disabled={isBatchUploading}
                        onClick={() => void runBatchUpload(['failed'])}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-700 text-white text-[11px] uppercase tracking-wider hover:bg-amber-800 disabled:opacity-50 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Retry Failed ({batchSummary.failed})</span>
                      </button>
                    )}

                    {batchSummary.uploaded > 0 && !isBatchUploading && (
                      <button
                        type="button"
                        onClick={() => handleClearQueue(true)}
                        className="px-2.5 py-1.5 border border-[#1D201D]/15 text-[11px] uppercase tracking-wider text-[#6C523B] hover:text-[#1B3328] cursor-pointer"
                      >
                        Clear Done
                      </button>
                    )}

                    {!isBatchUploading && (
                      <button
                        type="button"
                        onClick={() => handleClearQueue(false)}
                        className="px-2.5 py-1.5 border border-[#1D201D]/15 text-[11px] uppercase tracking-wider text-[#6C523B] hover:text-red-700 cursor-pointer"
                      >
                        Clear All
                      </button>
                    )}
                  </div>
                </div>

                {/* Overall Batch Progress Bar */}
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] text-[#6C523B] tabular-nums">
                    <span>
                      {uploadQueue.every((q) => q.mediaKind === 'video')
                        ? 'Video Upload Progress'
                        : 'Overall Batch Progress'}
                    </span>
                    <span className="font-mono text-[#1B3328]">{batchSummary.overallPercent}%</span>
                  </div>
                  <div className="w-full h-2 bg-[#EFEAE0] overflow-hidden">
                    <div
                      className={`h-full transition-all duration-300 ${
                        batchSummary.failed > 0 && !batchSummary.isRunning
                          ? 'bg-amber-600'
                          : 'bg-[#1B3328]'
                      }`}
                      style={{ width: `${batchSummary.overallPercent}%` }}
                    />
                  </div>
                </div>

                {/* Individual Queue Cards */}
                <div
                  className={
                    uploadQueue.length === 1 && uploadQueue[0].mediaKind === 'video'
                      ? 'grid grid-cols-1 max-w-md gap-2.5'
                      : 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5 max-h-72 overflow-y-auto pr-1'
                  }
                >
                  {uploadQueue.map((item) => {
                    const isVideoItem = item.mediaKind === 'video';
                    return (
                      <div
                        key={item.id}
                        className={`border p-1.5 flex flex-col justify-between bg-[#F6F3EC] ${
                          item.status === 'failed'
                            ? 'border-red-300 bg-red-50/40'
                            : item.status === 'uploaded'
                            ? 'border-[#1B3328]/35'
                            : 'border-[#1D201D]/15'
                        }`}
                      >
                        <div
                          className={`relative bg-[#11211A] overflow-hidden mb-1.5 ${
                            isVideoItem ? 'aspect-[16/9]' : 'aspect-[4/3] bg-[#E8E1D3]'
                          }`}
                        >
                          {isVideoItem ? (
                            <video
                              src={item.previewUrl}
                              controls
                              muted
                              playsInline
                              preload="metadata"
                              className="w-full h-full object-contain"
                            />
                          ) : (
                            <img
                              src={item.previewUrl}
                              alt={item.fileName}
                              className="w-full h-full object-cover"
                            />
                          )}
                          {item.status !== 'uploading' && (
                            <button
                              type="button"
                              onClick={() => handleRemoveQueueItem(item.id)}
                              aria-label={`Remove ${item.fileName}`}
                              className="absolute top-1 right-1 w-5 h-5 bg-[#11211A]/80 text-[#F6F3EC] flex items-center justify-center hover:bg-red-700 cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          )}
                          {item.status === 'uploaded' && (
                            <span className="absolute bottom-1 left-1 px-1.5 py-0.5 bg-[#1B3328]/90 text-[#F6F3EC] text-[9px] uppercase tracking-wider inline-flex items-center gap-1">
                              <Check className="w-2.5 h-2.5 text-[#C5A267]" />
                              <span>Uploaded</span>
                            </span>
                          )}
                        </div>

                        <div className="space-y-1">
                          <p className="text-[11px] font-medium text-[#1B3328] truncate" title={item.fileName}>
                            {item.fileName}
                          </p>
                          <div className="flex items-center justify-between gap-1 text-[10px] text-[#6C523B] tabular-nums">
                            <span>{formatFileSize(item.fileSize)}</span>
                            <span>
                              {item.status === 'uploading'
                                ? `${item.progress}%`
                                : item.status === 'uploaded'
                                ? '100%'
                                : item.status === 'failed'
                                ? 'Failed'
                                : 'Ready to Upload'}
                            </span>
                          </div>

                          {/* Individual Progress Bar */}
                          <div className="w-full h-1 bg-[#E8E1D3] overflow-hidden">
                            <div
                              className={`h-full transition-all duration-200 ${
                                item.status === 'failed'
                                  ? 'bg-red-600'
                                  : item.status === 'uploaded'
                                  ? 'bg-[#1B3328]'
                                  : 'bg-[#C5A267]'
                              }`}
                              style={{
                                width: `${
                                  item.status === 'uploaded'
                                    ? 100
                                    : item.status === 'uploading'
                                    ? item.progress
                                    : 0
                                }%`,
                              }}
                            />
                          </div>

                          {item.error && (
                            <p className="text-[10px] text-red-700 line-clamp-2 leading-tight">
                              {item.error}
                            </p>
                          )}

                          <div className="flex items-center gap-1 pt-0.5">
                            {item.status === 'queued' && !isVideoItem && (
                              <button
                                type="button"
                                disabled={isBatchUploading}
                                onClick={() => openCropEditorForQueueItem(item)}
                                className="flex-1 px-1.5 py-1 border border-[#1D201D]/15 bg-white hover:border-[#1B3328] text-[10px] uppercase tracking-wider text-[#1B3328] inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                              >
                                <CropIcon className="w-2.5 h-2.5" />
                                <span>Crop / Edit</span>
                              </button>
                            )}
                            {item.status === 'failed' && (
                              <button
                                type="button"
                                disabled={isBatchUploading}
                                onClick={() => void runBatchUpload(['failed'], item.id)}
                                className="flex-1 px-1.5 py-1 bg-amber-700 text-white text-[10px] uppercase tracking-wider inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                              >
                                <RotateCcw className="w-2.5 h-2.5" />
                                <span>Retry</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

          {/* URL Input Row */}
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Link2 className="w-3.5 h-3.5 text-[#6C523B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id={inputId}
                type="text"
                value={draftUrl}
                onChange={(e) => handleDraftInputChange(e.target.value)}
                placeholder={
                  acceptedKinds === 'video'
                    ? 'https://example.com/safari-film.mp4 or https://youtu.be/...'
                    : 'Or paste an HTTPS image URL: https://example.com/amboseli-photo.jpg'
                }
                className="w-full pl-8 pr-3.5 py-2.5 bg-white border border-[#1D201D]/20 text-xs font-mono text-[#1D201D] focus:outline-none focus:border-[#1B3328]"
              />
            </div>

            <button
              type="button"
              onClick={() => void handleApplyUrl()}
              disabled={!activeCandidateUrl || Boolean(editorSession)}
              className="min-h-[40px] px-4 py-2 bg-[#1B3328] text-[#F6F3EC] text-xs tracking-[0.14em] uppercase hover:bg-[#11211A] disabled:opacity-45 cursor-pointer shrink-0"
            >
              {onExternalUrlChange
                ? currentUrl
                  ? 'Replace URL'
                  : 'Apply URL'
                : 'Add Photo URL'}
            </button>

            {(onRemove || onExternalUrlChange) && currentUrl && (
              <button
                type="button"
                onClick={() => void handleClearCurrent()}
                title="Clear media"
                className="min-h-[40px] px-3 py-2 border border-red-700/25 text-red-700 text-xs tracking-[0.12em] uppercase hover:bg-red-50 transition-colors cursor-pointer inline-flex items-center justify-center gap-1 shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear</span>
              </button>
            )}
          </div>

          {libraryChoices.length > 0 && (
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowLibrary((prev) => !prev);
                  setSelectedLibraryUrls([]);
                }}
                className="inline-flex items-center gap-1.5 text-[11px] tracking-[0.1em] uppercase text-[#6C523B] hover:text-[#1B3328] cursor-pointer"
              >
                <FolderOpen className="w-3.5 h-3.5" />
                <span>
                  {showLibrary ? 'Hide Camp Media Library' : 'Select from Saved Camp Media Library'}
                </span>
              </button>
              {imageDimensions && (
                <span className="text-[11px] font-mono text-[#1B3328]">{imageDimensions}</span>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="border border-[#1D201D]/15 bg-[#EFEAE0]/50 p-3 text-xs text-[#6C523B]">
          Your account role does not include media editing permissions for this section.
        </div>
      )}

      {/* Saved Camp Media Library Quick-Picker (Supports multi-select when onBatchComplete is provided) */}
      {showLibrary && canUpload && libraryChoices.length > 0 && (
        <div className="bg-white border border-[#1D201D]/15 p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] uppercase tracking-wider text-[#6C523B]">
              Saved Camp Media ({libraryChoices.length})
            </p>
            {allowsMultipleUpload && onBatchComplete && selectedLibraryUrls.length > 0 && (
              <button
                type="button"
                onClick={() => void handleApplySelectedLibraryItems()}
                className="px-3 py-1 bg-[#1B3328] text-[#F6F3EC] text-[10px] uppercase tracking-wider cursor-pointer"
              >
                Add Selected ({selectedLibraryUrls.length})
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-56 overflow-y-auto pr-1">
            {libraryChoices.slice(0, 24).map((item) => {
              const isSelected = selectedLibraryUrls.includes(item.url);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (allowsMultipleUpload && onBatchComplete) {
                      setSelectedLibraryUrls((prev) =>
                        prev.includes(item.url)
                          ? prev.filter((u) => u !== item.url)
                          : [...prev, item.url]
                      );
                    } else {
                      setDraftUrl(item.url);
                      setShowLibrary(false);
                      void handleApplyUrl(item.url);
                    }
                  }}
                  className={`text-left border p-1.5 transition-colors cursor-pointer group relative ${
                    isSelected
                      ? 'border-[#1B3328] ring-1 ring-[#1B3328] bg-[#EFEAE0]'
                      : 'border-[#1D201D]/12 hover:border-[#1B3328] bg-[#F6F3EC]'
                  }`}
                >
                  <div className="aspect-[16/10] bg-[#E8E1D3] overflow-hidden mb-1 flex items-center justify-center relative">
                    {item.mediaType === 'video' ? (
                      parseVideoSource(item.url).kind === 'direct' ? (
                        <video
                          src={item.url}
                          muted
                          playsInline
                          preload="metadata"
                          className="w-full h-full object-cover bg-[#11211A]"
                        />
                      ) : (
                        <Film className="w-5 h-5 text-[#1B3328]/70" />
                      )
                    ) : (
                      <SafeImage
                        src={item.url}
                        alt={item.altText || item.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                      />
                    )}
                    {isSelected && (
                      <span className="absolute top-1 right-1 w-4 h-4 bg-[#1B3328] text-[#C5A267] flex items-center justify-center">
                        <Check className="w-3 h-3" />
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] font-medium text-[#1B3328] truncate">{item.title}</p>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Live Pre-Save Preview */}
      {!hideCurrentUrlPreview && previewUrl && (
        <div className="bg-white border border-[#1B3328]/20 p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6C523B]">
            <span className="inline-flex items-center gap-1.5 font-medium text-[#1B3328]">
              {previewMediaType === 'video' ? (
                <Film className="w-3.5 h-3.5" />
              ) : (
                <ImageIcon className="w-3.5 h-3.5" />
              )}
              <span>Live Media Preview</span>
            </span>
            <div className="flex items-center gap-2 max-w-full">
              <span className="font-mono truncate max-w-[180px] sm:max-w-[240px]">
                {previewUrl.startsWith('/src/assets/')
                  ? 'Bundled Camp Asset'
                  : parsedPreviewVideo?.kind === 'embed'
                  ? `${parsedPreviewVideo.provider.toUpperCase()} Embed`
                  : 'External HTTPS Media'}
              </span>
              {canUpload && allowsPhotoFileUpload && previewMediaType === 'image' && (
                <button
                  type="button"
                  onClick={() => openCropEditorForUrl(previewUrl)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#1B3328] text-[#F6F3EC] text-[10px] uppercase tracking-[0.12em] hover:bg-[#11211A] cursor-pointer shrink-0"
                >
                  <CropIcon className="w-3 h-3" />
                  <span>Enhance / Crop</span>
                </button>
              )}
            </div>
          </div>

          <div className="aspect-[16/9] max-h-56 w-full bg-[#11211A] overflow-hidden flex items-center justify-center">
            {previewMediaType === 'video' ? (
              parsedPreviewVideo?.kind === 'embed' ? (
                <iframe
                  key={parsedPreviewVideo.src}
                  src={parsedPreviewVideo.src}
                  title="Video URL preview"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  className="w-full h-full border-0"
                />
              ) : (
                <video
                  key={previewUrl}
                  src={previewUrl}
                  controls
                  muted
                  playsInline
                  onLoadedMetadata={() => setPreviewError(null)}
                  onError={() =>
                    setPreviewError(
                      'This video URL could not be loaded in the browser preview. Confirm it is a direct public MP4/WebM URL or a YouTube/Vimeo link.'
                    )
                  }
                  className="w-full h-full object-contain"
                />
              )
            ) : (
              <img
                key={previewUrl}
                src={previewUrl}
                alt="Media preview"
                onLoad={(e) => {
                  setPreviewError(null);
                  const img = e.currentTarget;
                  if (img.naturalWidth && img.naturalHeight) {
                    setImageDimensions(`${img.naturalWidth} × ${img.naturalHeight}px`);
                  }
                }}
                onError={() =>
                  setPreviewError(
                    'Image preview failed to load. Check that the URL points directly to a public image.'
                  )
                }
                className="w-full h-full object-contain"
              />
            )}
          </div>
        </div>
      )}

      {liveValidation && !liveValidation.valid && !errorMsg && (
        <div
          role="alert"
          className="p-2.5 bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{liveValidation.error}</span>
        </div>
      )}

      {previewError && (
        <div
          role="alert"
          className="p-2.5 bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{previewError}</span>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="p-3 bg-red-50 border border-red-200 text-red-900 text-xs flex items-start gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div className="p-3 bg-[#1B3328]/10 border border-[#1B3328]/25 text-[#1B3328] text-xs flex items-start gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{successMsg}</span>
        </div>
      )}

      {editorSession && (
        <PhotoEditorModal
          isOpen
          sourceUrl={editorSession.sourceUrl}
          originalFileName={editorSession.fileName}
          folder={folder}
          mode={editorSession.mode}
          onCancel={closeEditorSession}
          onCroppedReady={handleCroppedUploadComplete}
        />
      )}
    </div>
  );
};
