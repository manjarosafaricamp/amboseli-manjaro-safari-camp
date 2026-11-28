import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ReactCrop, {
  centerCrop,
  makeAspectCrop,
  type PercentCrop,
} from 'react-image-crop';
import 'react-image-crop/dist/ReactCrop.css';
import {
  AlertCircle,
  Check,
  Crop as CropIcon,
  Loader2,
  Monitor,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Wand2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  CROP_ASPECT_OPTIONS,
  type CropAspectPreset,
  createRotatedImageSource,
  exportCroppedPhotoBlob,
  inferOutputDimensions,
  loadCorsSafeImageSource,
  renderCroppedPreviewToCanvas,
  resolveAspectRatioValue,
  sampleCroppedImagePixels,
  uploadEditedPhotoBlob,
} from '../lib/imageUpload';
import {
  DEFAULT_ENHANCEMENT_SETTINGS,
  PHOTO_STYLE_PRESETS,
  type PhotoEnhancementSettings,
  type PhotoStylePresetId,
  analyzeImageForAutoEnhance,
  getPresetSettings,
  hasActiveEnhancements,
} from '../lib/photoEnhancement';
import type { CampMediaFolder, UploadedMediaMetadata } from '../types/cms';

interface PhotoEditorModalProps {
  isOpen: boolean;
  sourceUrl: string;
  originalFileName?: string;
  folder: CampMediaFolder;
  mode: 'new-upload' | 'edit-existing';
  onCancel: () => void;
  onCroppedReady: (metadata: UploadedMediaMetadata) => void | Promise<void>;
}

interface LoadedImageSource {
  objectUrl: string;
  revokeOnCleanup: boolean;
  width: number;
  height: number;
  mimeType: string;
}

interface RotatedImageState {
  url: string;
  revoke: boolean;
  width: number;
  height: number;
}

type StudioStageView = 'crop' | 'compare' | 'responsive';

const DEFAULT_CROP: PercentCrop = {
  unit: '%',
  x: 3,
  y: 3,
  width: 94,
  height: 94,
};

const MAX_DIMENSION_CHOICES = [
  { value: 2200, label: 'High Resolution (2200px)' },
  { value: 1600, label: 'Web Optimized (1600px)' },
  { value: 1200, label: 'Fast Mobile (1200px)' },
] as const;

interface SliderFieldConfig {
  key: keyof Omit<PhotoEnhancementSettings, 'preset'>;
  label: string;
  min: number;
  max: number;
}

const ENHANCEMENT_SLIDERS: readonly SliderFieldConfig[] = [
  { key: 'exposure', label: 'Exposure', min: -50, max: 50 },
  { key: 'brightness', label: 'Brightness', min: -50, max: 50 },
  { key: 'contrast', label: 'Contrast', min: -50, max: 50 },
  { key: 'highlights', label: 'Highlights', min: -50, max: 50 },
  { key: 'shadows', label: 'Shadows', min: -50, max: 50 },
  { key: 'saturation', label: 'Saturation', min: -50, max: 50 },
  { key: 'temperature', label: 'Temperature', min: -50, max: 50 },
  { key: 'tint', label: 'Tint', min: -50, max: 50 },
  { key: 'sharpness', label: 'Sharpness', min: 0, max: 100 },
  { key: 'clarity', label: 'Clarity', min: 0, max: 100 },
  { key: 'noiseReduction', label: 'Noise Reduction', min: 0, max: 100 },
] as const;

function buildCenteredCropForRatio(
  aspectRatio: number | undefined,
  imgWidth: number,
  imgHeight: number
): PercentCrop {
  if (!aspectRatio || !imgWidth || !imgHeight) {
    return { ...DEFAULT_CROP };
  }

  const imageRatio = imgWidth / imgHeight;
  if (aspectRatio >= imageRatio) {
    return centerCrop(
      makeAspectCrop({ unit: '%', width: 92 }, aspectRatio, imgWidth, imgHeight),
      imgWidth,
      imgHeight
    );
  }

  const fittedWidthPct = Math.max(
    18,
    Math.min(92, Math.round(((imgHeight * 0.92 * aspectRatio) / imgWidth) * 1000) / 10)
  );
  return centerCrop(
    makeAspectCrop({ unit: '%', width: fittedWidthPct }, aspectRatio, imgWidth, imgHeight),
    imgWidth,
    imgHeight
  );
}

export const PhotoEditorModal: React.FC<PhotoEditorModalProps> = ({
  isOpen,
  sourceUrl,
  originalFileName = 'camp_photo.jpg',
  folder,
  mode,
  onCancel,
  onCroppedReady,
}) => {
  const stageBoxRef = useRef<HTMLDivElement>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const compareBeforeCanvasRef = useRef<HTMLCanvasElement>(null);
  const compareAfterCanvasRef = useRef<HTMLCanvasElement>(null);

  const [baseSource, setBaseSource] = useState<LoadedImageSource | null>(null);
  const [rotatedSource, setRotatedSource] = useState<RotatedImageState | null>(null);
  const [loadingSource, setLoadingSource] = useState(false);
  const [rotating, setRotating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [stageView, setStageView] = useState<StudioStageView>('crop');
  const [comparePosition, setComparePosition] = useState<number>(55);
  const [maxOutputDimension, setMaxOutputDimension] = useState<number>(2200);

  const [aspectPreset, setAspectPreset] = useState<CropAspectPreset>('original');
  const [zoom, setZoom] = useState<number>(1);
  const [baseRotation, setBaseRotation] = useState<number>(0);
  const [fineRotation, setFineRotation] = useState<number>(0);
  const [crop, setCrop] = useState<PercentCrop>({ ...DEFAULT_CROP });
  const [completedPercentCrop, setCompletedPercentCrop] = useState<PercentCrop>({
    ...DEFAULT_CROP,
  });

  const [enhancements, setEnhancements] = useState<PhotoEnhancementSettings>({
    ...DEFAULT_ENHANCEMENT_SETTINGS,
  });
  const [autoEnhancing, setAutoEnhancing] = useState(false);
  const [enhancedPreviewDataUrl, setEnhancedPreviewDataUrl] = useState<string>('');

  const [stageSize, setStageSize] = useState<{ width: number; height: number }>({
    width: 600,
    height: 400,
  });
  const [previewDimensions, setPreviewDimensions] = useState<{
    outputWidth: number;
    outputHeight: number;
  } | null>(null);

  const [applying, setApplying] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  const totalRotation = useMemo(() => {
    const raw = (baseRotation + fineRotation) % 360;
    return raw > 180 ? raw - 360 : raw <= -180 ? raw + 360 : raw;
  }, [baseRotation, fineRotation]);

  // Lock page scrolling while studio modal is open
  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen]);

  // Allow Escape key to cancel when not actively uploading
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !applying) {
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, applying, onCancel]);

  // Observe available stage dimensions for responsive zoom fit calculation
  useEffect(() => {
    if (!isOpen) return;
    const el = stageBoxRef.current;
    if (!el) return;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 40 && rect.height > 40) {
        setStageSize({
          width: Math.max(240, rect.width - 24),
          height: Math.max(220, rect.height - 24),
        });
      }
    };

    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    window.addEventListener('resize', updateSize);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', updateSize);
    };
  }, [isOpen]);

  // Load initial CORS-safe image source whenever modal opens
  useEffect(() => {
    if (!isOpen || !sourceUrl) return;

    let cancelled = false;
    let loadedRef: LoadedImageSource | null = null;

    setLoadingSource(true);
    setErrorMsg(null);
    setStageView('crop');
    setComparePosition(55);
    setMaxOutputDimension(2200);
    setAspectPreset('original');
    setZoom(1);
    setBaseRotation(0);
    setFineRotation(0);
    setCrop({ ...DEFAULT_CROP });
    setCompletedPercentCrop({ ...DEFAULT_CROP });
    setEnhancements({ ...DEFAULT_ENHANCEMENT_SETTINGS });
    setEnhancedPreviewDataUrl('');
    setPreviewDimensions(null);
    setBaseSource(null);
    setRotatedSource(null);

    loadCorsSafeImageSource(sourceUrl)
      .then((res) => {
        if (cancelled) {
          if (res.revokeOnCleanup) URL.revokeObjectURL(res.objectUrl);
          return;
        }
        loadedRef = res;
        setBaseSource(res);
        setLoadingSource(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setErrorMsg(err instanceof Error ? err.message : 'Could not open photograph for editing.');
        setLoadingSource(false);
      });

    return () => {
      cancelled = true;
      if (loadedRef?.revokeOnCleanup) {
        URL.revokeObjectURL(loadedRef.objectUrl);
      }
    };
  }, [isOpen, sourceUrl]);

  // Render rotated image source whenever baseSource or rotation angle changes
  useEffect(() => {
    if (!isOpen || !baseSource) return;

    let cancelled = false;
    let activeRotated: RotatedImageState | null = null;
    const delayMs = fineRotation !== 0 ? 75 : 0;

    const timer = window.setTimeout(() => {
      setRotating(true);
      createRotatedImageSource(baseSource.objectUrl, totalRotation, baseSource.mimeType)
        .then((next) => {
          if (cancelled) {
            if (next.revoke) URL.revokeObjectURL(next.url);
            return;
          }
          activeRotated = next;
          setRotatedSource(next);
          setRotating(false);
        })
        .catch((err) => {
          if (cancelled) return;
          setErrorMsg(err instanceof Error ? err.message : 'Unable to rotate photograph.');
          setRotating(false);
        });
    }, delayMs);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (activeRotated?.revoke) {
        URL.revokeObjectURL(activeRotated.url);
      }
    };
  }, [isOpen, baseSource, totalRotation, fineRotation]);

  const activeAspectNumber = useMemo(() => {
    if (!rotatedSource) return undefined;
    return resolveAspectRatioValue(aspectPreset, rotatedSource.width, rotatedSource.height);
  }, [aspectPreset, rotatedSource]);

  useEffect(() => {
    if (!rotatedSource) return;
    const initialCrop = buildCenteredCropForRatio(
      activeAspectNumber,
      rotatedSource.width,
      rotatedSource.height
    );
    setCrop(initialCrop);
    setCompletedPercentCrop(initialCrop);
    // Intentionally trigger only when rotated image source URL/dimensions update
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rotatedSource?.url]);

  const handleSelectAspectPreset = useCallback(
    (preset: CropAspectPreset) => {
      setAspectPreset(preset);
      if (!rotatedSource) return;
      const nextRatio = resolveAspectRatioValue(preset, rotatedSource.width, rotatedSource.height);
      const nextCrop = buildCenteredCropForRatio(
        nextRatio,
        rotatedSource.width,
        rotatedSource.height
      );
      setCrop(nextCrop);
      setCompletedPercentCrop(nextCrop);
    },
    [rotatedSource]
  );

  const handleSelectPreset = useCallback((presetId: PhotoStylePresetId) => {
    setEnhancements(getPresetSettings(presetId));
  }, []);

  const handleSliderChange = useCallback(
    (key: keyof Omit<PhotoEnhancementSettings, 'preset'>, val: number) => {
      setEnhancements((prev) => ({
        ...prev,
        preset: prev.preset === 'original' ? 'natural-elegant' : prev.preset,
        [key]: val,
      }));
    },
    []
  );

  const handleAutoEnhance = async () => {
    if (!rotatedSource || autoEnhancing) return;
    setAutoEnhancing(true);
    try {
      const sample = await sampleCroppedImagePixels(rotatedSource.url, completedPercentCrop);
      const recommended = analyzeImageForAutoEnhance(sample);
      setEnhancements(recommended);
      if (stageView === 'crop') {
        setStageView('compare');
      }
    } catch {
      setEnhancements(getPresetSettings('luxury-safari'));
    } finally {
      setAutoEnhancing(false);
    }
  };

  const handleResetAll = useCallback(() => {
    setErrorMsg(null);
    setAspectPreset('original');
    setMaxOutputDimension(2200);
    setZoom(1);
    setBaseRotation(0);
    setFineRotation(0);
    setEnhancements({ ...DEFAULT_ENHANCEMENT_SETTINGS });
    if (baseSource) {
      const ratio = resolveAspectRatioValue('original', baseSource.width, baseSource.height);
      const nextCrop = buildCenteredCropForRatio(ratio, baseSource.width, baseSource.height);
      setCrop(nextCrop);
      setCompletedPercentCrop(nextCrop);
    } else {
      setCrop({ ...DEFAULT_CROP });
      setCompletedPercentCrop({ ...DEFAULT_CROP });
    }
  }, [baseSource]);

  // Keep Final Enhanced Preview + Comparison Canvases + Responsive DataURL synchronized
  useEffect(() => {
    if (!isOpen || !rotatedSource || !previewCanvasRef.current) return;

    let cancelled = false;
    const sidebarCanvas = previewCanvasRef.current;

    const timer = window.setTimeout(() => {
      renderCroppedPreviewToCanvas(
        rotatedSource.url,
        completedPercentCrop,
        sidebarCanvas,
        460,
        enhancements
      )
        .then((dims) => {
          if (cancelled) return;
          const scaledOut = inferOutputDimensions(
            dims.outputWidth,
            dims.outputHeight,
            maxOutputDimension
          );
          setPreviewDimensions({
            outputWidth: scaledOut.width,
            outputHeight: scaledOut.height,
          });
          if (stageView === 'responsive') {
            try {
              setEnhancedPreviewDataUrl(sidebarCanvas.toDataURL('image/jpeg', 0.9));
            } catch {
              // Ignore taint issues
            }
          }
        })
        .catch(() => {
          // Ignore transient preview errors during slider drag
        });
    }, 45);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    isOpen,
    rotatedSource,
    completedPercentCrop,
    enhancements,
    maxOutputDimension,
    stageView,
  ]);

  // Render high-detail Before / After split canvases when in compare stage view
  useEffect(() => {
    if (!isOpen || stageView !== 'compare' || !rotatedSource) return;
    const beforeEl = compareBeforeCanvasRef.current;
    const afterEl = compareAfterCanvasRef.current;
    if (!beforeEl || !afterEl) return;

    let cancelled = false;
    const timer = window.setTimeout(() => {
      renderCroppedPreviewToCanvas(
        rotatedSource.url,
        completedPercentCrop,
        afterEl,
        880,
        enhancements,
        beforeEl
      ).catch(() => {
        // Ignore transient compare errors
      });
    }, 45);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isOpen, stageView, rotatedSource, completedPercentCrop, enhancements]);

  const fitDimensions = useMemo(() => {
    if (!rotatedSource) {
      return { width: 400, height: 300 };
    }
    const baseScale = Math.min(
      stageSize.width / rotatedSource.width,
      stageSize.height / rotatedSource.height
    );
    const safeScale = Number.isFinite(baseScale) && baseScale > 0 ? baseScale : 1;
    return {
      width: Math.max(120, Math.round(rotatedSource.width * safeScale * zoom)),
      height: Math.max(90, Math.round(rotatedSource.height * safeScale * zoom)),
    };
  }, [rotatedSource, stageSize, zoom]);

  const handleApplyAndUpload = async () => {
    if (!rotatedSource || !baseSource || applying) return;
    setErrorMsg(null);
    setApplying(true);
    setUploadProgress(5);

    try {
      const processed = await exportCroppedPhotoBlob(
        rotatedSource.url,
        completedPercentCrop,
        originalFileName,
        baseSource.mimeType,
        enhancements,
        maxOutputDimension
      );
      setUploadProgress(22);

      const uploaded = await uploadEditedPhotoBlob(
        processed.blob,
        processed.fileName,
        processed.mimeType,
        folder,
        (pct) => setUploadProgress(pct)
      );

      await onCroppedReady(uploaded);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to upload enhanced photograph.'
      );
    } finally {
      setApplying(false);
      setUploadProgress(0);
    }
  };

  if (!isOpen) return null;

  const isEnhanced = hasActiveEnhancements(enhancements);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Luxury Photo Enhancement Studio"
      className="fixed inset-0 z-50 bg-[#0B110D]/88 backdrop-blur-sm flex items-center justify-center p-0 sm:p-4"
    >
      <div className="w-full h-[100dvh] sm:h-auto sm:max-h-[95dvh] sm:max-w-7xl bg-[#F6F3EC] border border-[#1D201D]/20 shadow-2xl flex flex-col overflow-hidden">
        {/* Top Modal Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3 bg-white border-b border-[#1D201D]/12 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Sparkles className="w-4 h-4 text-[#C5A267] shrink-0" />
            <div className="min-w-0">
              <h3 className="font-serif text-lg sm:text-xl text-[#1B3328] leading-tight truncate">
                {mode === 'edit-existing'
                  ? 'Luxury Photo Enhancement Studio — Edit & Replace'
                  : 'Luxury Photo Enhancement Studio'}
              </h3>
              <p className="text-[11px] text-[#6C523B] truncate">
                Crop, straighten, apply natural luxury hospitality enhancements, compare Before/After, then publish.
              </p>
            </div>
          </div>

          {/* Workspace View Mode Switcher */}
          <div className="flex items-center gap-1 border border-[#1D201D]/15 bg-[#F6F3EC] p-0.5">
            <button
              type="button"
              onClick={() => setStageView('crop')}
              className={`min-h-[34px] px-3 text-[11px] uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                stageView === 'crop'
                  ? 'bg-[#1B3328] text-[#F6F3EC]'
                  : 'text-[#6C523B] hover:text-[#1B3328]'
              }`}
            >
              <CropIcon className="w-3.5 h-3.5" />
              <span>Crop &amp; Frame</span>
            </button>
            <button
              type="button"
              onClick={() => setStageView('compare')}
              className={`min-h-[34px] px-3 text-[11px] uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                stageView === 'compare'
                  ? 'bg-[#1B3328] text-[#F6F3EC]'
                  : 'text-[#6C523B] hover:text-[#1B3328]'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Before / After</span>
            </button>
            <button
              type="button"
              onClick={() => setStageView('responsive')}
              className={`min-h-[34px] px-3 text-[11px] uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                stageView === 'responsive'
                  ? 'bg-[#1B3328] text-[#F6F3EC]'
                  : 'text-[#6C523B] hover:text-[#1B3328]'
              }`}
            >
              <Monitor className="w-3.5 h-3.5" />
              <span>Desktop &amp; Mobile</span>
            </button>
          </div>

          <button
            type="button"
            disabled={applying}
            onClick={onCancel}
            aria-label="Close photo studio"
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center border border-[#1D201D]/15 text-[#1D201D] hover:bg-[#F6F3EC] disabled:opacity-45 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Main Studio Workspace Body */}
        <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 min-h-0">
          {/* Left Interactive Canvas Stage */}
          <div className="lg:col-span-7 xl:col-span-8 flex flex-col bg-[#111713] min-h-[300px] sm:min-h-[440px]">
            <div
              ref={stageBoxRef}
              className="flex-1 overflow-auto flex items-center justify-center p-3 sm:p-5 min-h-[280px] sm:min-h-[400px] relative"
            >
              {loadingSource ? (
                <div className="flex flex-col items-center gap-2 text-[#F6F3EC]/80 text-xs">
                  <Loader2 className="w-6 h-6 animate-spin text-[#C5A267]" />
                  <span>Loading photograph into studio...</span>
                </div>
              ) : rotatedSource ? (
                stageView === 'crop' ? (
                  <div className="relative inline-flex items-center justify-center">
                    <ReactCrop
                      crop={crop}
                      aspect={activeAspectNumber}
                      ruleOfThirds
                      keepSelection
                      minWidth={24}
                      minHeight={24}
                      onChange={(_, percentCrop) => {
                        setCrop(percentCrop);
                        setCompletedPercentCrop(percentCrop);
                      }}
                      onComplete={(_, percentCrop) => {
                        setCompletedPercentCrop(percentCrop);
                      }}
                      className="max-w-none shadow-lg"
                    >
                      <img
                        src={rotatedSource.url}
                        alt="Crop workspace"
                        draggable={false}
                        style={{
                          width: `${fitDimensions.width}px`,
                          height: `${fitDimensions.height}px`,
                          maxWidth: 'none',
                          maxHeight: 'none',
                        }}
                        className="block select-none"
                      />
                    </ReactCrop>
                    {rotating && (
                      <div className="absolute top-2 right-2 bg-[#11211A]/85 text-[#F6F3EC] px-2.5 py-1 text-[11px] flex items-center gap-1.5">
                        <Loader2 className="w-3 h-3 animate-spin text-[#C5A267]" />
                        <span>Rotating...</span>
                      </div>
                    )}
                  </div>
                ) : stageView === 'compare' ? (
                  <div className="w-full max-w-3xl flex flex-col items-center gap-4">
                    <div className="relative inline-block max-w-full overflow-hidden border border-white/15 bg-black shadow-2xl select-none">
                      {/* Enhanced Result Layer (Right / Full background) */}
                      <canvas
                        ref={compareAfterCanvasRef}
                        className="block max-w-full max-h-[54dvh] w-auto h-auto"
                      />
                      {/* Original Cropped Layer (Left Clipped Region) */}
                      <div
                        className="absolute inset-0 overflow-hidden pointer-events-none"
                        style={{
                          clipPath: `inset(0 ${Math.max(0, 100 - comparePosition)}% 0 0)`,
                        }}
                      >
                        <canvas
                          ref={compareBeforeCanvasRef}
                          className="block max-w-full max-h-[54dvh] w-auto h-auto"
                        />
                      </div>
                      {/* Vertical Divider Indicator */}
                      <div
                        className="absolute top-0 bottom-0 w-0.5 bg-[#C5A267] shadow pointer-events-none"
                        style={{ left: `${comparePosition}%` }}
                      />
                      <span className="absolute top-2.5 left-2.5 bg-[#11211A]/85 text-[#F6F3EC] text-[10px] uppercase tracking-[0.16em] px-2 py-1">
                        Original
                      </span>
                      <span className="absolute top-2.5 right-2.5 bg-[#C5A267] text-[#11211A] font-semibold text-[10px] uppercase tracking-[0.16em] px-2 py-1">
                        Enhanced
                      </span>
                    </div>

                    <div className="w-full max-w-md flex items-center gap-3 bg-[#18221C] border border-white/15 px-4 py-2.5 text-xs text-[#F6F3EC]">
                      <span className="uppercase tracking-[0.14em] text-[10px] text-[#C5A267] shrink-0">
                        Compare Split
                      </span>
                      <input
                        type="range"
                        aria-label="Before and after comparison position"
                        min={0}
                        max={100}
                        step={1}
                        value={comparePosition}
                        onChange={(e) => setComparePosition(Number(e.target.value))}
                        className="flex-1 accent-[#C5A267] cursor-pointer"
                      />
                      <span className="font-mono text-[11px] tabular-nums w-9 text-right">
                        {comparePosition}%
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="w-full max-w-4xl grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
                    <div className="md:col-span-8 space-y-2">
                      <div className="flex items-center justify-between text-[11px] text-[#E8DFCE] uppercase tracking-[0.14em]">
                        <span className="inline-flex items-center gap-1.5">
                          <Monitor className="w-3.5 h-3.5 text-[#C5A267]" />
                          <span>Desktop Frame (16:9)</span>
                        </span>
                        <span className="text-white/60">Web Hero / Gallery</span>
                      </div>
                      <div className="aspect-[16/9] bg-[#0B110D] border border-white/15 overflow-hidden relative">
                        {enhancedPreviewDataUrl && (
                          <img
                            src={enhancedPreviewDataUrl}
                            alt="Desktop responsive preview"
                            className="w-full h-full object-cover"
                          />
                        )}
                      </div>
                    </div>

                    <div className="md:col-span-4 space-y-2 max-w-[230px] mx-auto w-full">
                      <div className="flex items-center justify-between text-[11px] text-[#E8DFCE] uppercase tracking-[0.14em]">
                        <span className="inline-flex items-center gap-1.5">
                          <Smartphone className="w-3.5 h-3.5 text-[#C5A267]" />
                          <span>Mobile (9:16)</span>
                        </span>
                      </div>
                      <div className="aspect-[9/16] bg-[#0B110D] border border-white/20 overflow-hidden relative shadow-xl">
                        {enhancedPreviewDataUrl && (
                          <img
                            src={enhancedPreviewDataUrl}
                            alt="Mobile responsive preview"
                            className="w-full h-full object-cover"
                          />
                        )}
                      </div>
                    </div>
                  </div>
                )
              ) : (
                <div className="text-center text-xs text-[#F6F3EC]/70 p-6">
                  Unable to load photograph workspace.
                </div>
              )}
            </div>

            {/* Aspect Ratio Strip Under Stage */}
            <div className="px-3 sm:px-5 py-2.5 bg-[#18221C] border-t border-white/10 flex flex-wrap items-center gap-1.5 sm:gap-2">
              <span className="text-[10px] uppercase tracking-[0.16em] text-[#C5A267] mr-1">
                Aspect Ratio
              </span>
              {CROP_ASPECT_OPTIONS.map((opt) => {
                const isActive = aspectPreset === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={!rotatedSource || applying}
                    onClick={() => handleSelectAspectPreset(opt.id)}
                    className={`min-h-[32px] px-2.5 py-1 text-[11px] uppercase tracking-wider border transition-colors cursor-pointer disabled:opacity-45 ${
                      isActive
                        ? 'bg-[#C5A267] text-[#11211A] border-[#C5A267] font-semibold'
                        : 'bg-transparent text-[#F6F3EC]/85 border-white/20 hover:border-white/50'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Studio Control Panel */}
          <div className="lg:col-span-5 xl:col-span-4 bg-[#F6F3EC] border-t lg:border-t-0 lg:border-l border-[#1D201D]/12 p-4 sm:p-5 space-y-4 overflow-y-auto max-h-full">
            {errorMsg && (
              <div
                role="alert"
                className="p-3 bg-red-50 border border-red-200 text-red-900 text-xs flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Live Enhanced Output Preview Card */}
            <div className="bg-white border border-[#1D201D]/15 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="uppercase tracking-[0.14em] text-[#6C523B] font-medium">
                  Live Output Preview {isEnhanced ? '· Enhanced' : ''}
                </span>
                {previewDimensions && (
                  <span className="font-mono text-[#1B3328] tabular-nums">
                    {previewDimensions.outputWidth} × {previewDimensions.outputHeight}px
                  </span>
                )}
              </div>

              <div className="h-32 sm:h-40 w-full bg-[#11211A] flex items-center justify-center overflow-hidden p-2">
                <canvas
                  ref={previewCanvasRef}
                  className="max-w-full max-h-full object-contain shadow-sm"
                />
              </div>

              {/* Resize / Export Resolution Selector */}
              <div className="flex items-center justify-between gap-2 pt-1">
                <label
                  htmlFor="studio-export-resize"
                  className="text-[11px] uppercase tracking-wider text-[#6C523B]"
                >
                  Output Size
                </label>
                <select
                  id="studio-export-resize"
                  value={maxOutputDimension}
                  disabled={applying}
                  onChange={(e) => setMaxOutputDimension(Number(e.target.value))}
                  className="px-2.5 py-1 bg-[#F6F3EC] border border-[#1D201D]/15 text-[11px] text-[#1B3328]"
                >
                  {MAX_DIMENSION_CHOICES.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Enhance Image Quality: Auto Enhance + 8 Style Presets */}
            <div className="bg-white border border-[#1D201D]/15 p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs uppercase tracking-wider text-[#1B3328] font-medium inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#C5A267]" />
                  <span>Professional Photo Styles</span>
                </span>
                <button
                  type="button"
                  disabled={!rotatedSource || applying || autoEnhancing}
                  onClick={() => void handleAutoEnhance()}
                  className="px-2.5 py-1.5 bg-[#1B3328] text-[#F6F3EC] text-[10px] uppercase tracking-[0.14em] hover:bg-[#11211A] disabled:opacity-45 cursor-pointer inline-flex items-center gap-1"
                >
                  <Wand2 className="w-3 h-3 text-[#C5A267]" />
                  <span>{autoEnhancing ? 'Analyzing...' : 'Auto Enhance'}</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {PHOTO_STYLE_PRESETS.map((preset) => {
                  const selected = enhancements.preset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      disabled={!rotatedSource || applying}
                      onClick={() => handleSelectPreset(preset.id)}
                      title={preset.description}
                      className={`text-left px-2.5 py-2 border text-[11px] transition-colors cursor-pointer disabled:opacity-45 ${
                        selected
                          ? 'bg-[#1B3328] text-[#F6F3EC] border-[#1B3328] font-medium'
                          : 'bg-[#F6F3EC]/70 text-[#1B3328] border-[#1D201D]/15 hover:bg-[#E8E1D3]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Manual Enhancement Sliders */}
            <div className="bg-white border border-[#1D201D]/15 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2 pb-1 border-b border-[#1D201D]/10">
                <span className="text-xs uppercase tracking-wider text-[#1B3328] font-medium">
                  Image Quality Adjustments
                </span>
                {isEnhanced && (
                  <button
                    type="button"
                    disabled={applying}
                    onClick={() => setEnhancements({ ...DEFAULT_ENHANCEMENT_SETTINGS })}
                    className="text-[11px] text-[#6C523B] hover:text-[#1B3328] underline cursor-pointer"
                  >
                    Clear Adjustments
                  </button>
                )}
              </div>

              <div className="space-y-2.5">
                {ENHANCEMENT_SLIDERS.map((slider) => {
                  const value = enhancements[slider.key];
                  return (
                    <div key={slider.key} className="space-y-0.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <label
                          htmlFor={`slider-${slider.key}`}
                          className="text-[#6C523B] font-medium"
                        >
                          {slider.label}
                        </label>
                        <span className="font-mono text-[#1B3328] tabular-nums">
                          {value > 0 && slider.min < 0 ? `+${value}` : value}
                        </span>
                      </div>
                      <input
                        id={`slider-${slider.key}`}
                        type="range"
                        min={slider.min}
                        max={slider.max}
                        step={1}
                        value={value}
                        disabled={!rotatedSource || applying}
                        onChange={(e) => handleSliderChange(slider.key, Number(e.target.value))}
                        className="w-full accent-[#1B3328] cursor-pointer"
                      />
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Zoom & Rotate Controls */}
            <div className="bg-white border border-[#1D201D]/15 p-3.5 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="uppercase tracking-wider text-[#6C523B] font-medium">
                  Zoom &amp; Straighten
                </span>
                <span className="font-mono text-[#1B3328] tabular-nums">
                  {zoom.toFixed(2)}× · {totalRotation}°
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={!rotatedSource || applying || zoom <= 1}
                  onClick={() => setZoom((prev) => Math.max(1, Number((prev - 0.25).toFixed(2))))}
                  aria-label="Zoom out"
                  className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center border border-[#1D201D]/15 bg-[#F6F3EC] hover:bg-[#E8E1D3] disabled:opacity-40 cursor-pointer"
                >
                  <ZoomOut className="w-4 h-4 text-[#1B3328]" />
                </button>
                <input
                  type="range"
                  aria-label="Zoom level"
                  min={1}
                  max={3}
                  step={0.05}
                  value={zoom}
                  disabled={!rotatedSource || applying}
                  onChange={(e) => setZoom(Number(e.target.value))}
                  className="flex-1 accent-[#1B3328] cursor-pointer"
                />
                <button
                  type="button"
                  disabled={!rotatedSource || applying || zoom >= 3}
                  onClick={() => setZoom((prev) => Math.min(3, Number((prev + 0.25).toFixed(2))))}
                  aria-label="Zoom in"
                  className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center border border-[#1D201D]/15 bg-[#F6F3EC] hover:bg-[#E8E1D3] disabled:opacity-40 cursor-pointer"
                >
                  <ZoomIn className="w-4 h-4 text-[#1B3328]" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={!baseSource || applying}
                  onClick={() => setBaseRotation((prev) => (prev - 90 + 360) % 360)}
                  className="min-h-[38px] px-3 py-1.5 border border-[#1D201D]/15 bg-[#F6F3EC] hover:bg-[#E8E1D3] text-xs text-[#1B3328] inline-flex items-center justify-center gap-1.5 disabled:opacity-45 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Rotate -90°</span>
                </button>
                <button
                  type="button"
                  disabled={!baseSource || applying}
                  onClick={() => setBaseRotation((prev) => (prev + 90) % 360)}
                  className="min-h-[38px] px-3 py-1.5 border border-[#1D201D]/15 bg-[#F6F3EC] hover:bg-[#E8E1D3] text-xs text-[#1B3328] inline-flex items-center justify-center gap-1.5 disabled:opacity-45 cursor-pointer"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  <span>Rotate +90°</span>
                </button>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] text-[#6C523B]">
                  <span>Fine Straighten</span>
                  <span className="font-mono tabular-nums">
                    {fineRotation > 0 ? `+${fineRotation}°` : `${fineRotation}°`}
                  </span>
                </div>
                <input
                  type="range"
                  aria-label="Fine rotation angle"
                  min={-45}
                  max={45}
                  step={1}
                  value={fineRotation}
                  disabled={!baseSource || applying}
                  onChange={(e) => setFineRotation(Number(e.target.value))}
                  className="w-full accent-[#1B3328] cursor-pointer"
                />
              </div>
            </div>

            {applying && (
              <div className="space-y-1.5 bg-white border border-[#1B3328]/25 p-3">
                <div className="flex items-center justify-between text-xs text-[#1B3328]">
                  <span>Processing &amp; uploading studio photograph...</span>
                  <span className="font-mono tabular-nums">{uploadProgress}%</span>
                </div>
                <div className="w-full h-1.5 bg-[#E8E1D3] overflow-hidden">
                  <div
                    className="h-full bg-[#1B3328] transition-all duration-200"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Sticky Footer Action Buttons */}
        <div className="px-4 sm:px-6 py-3 bg-white border-t border-[#1D201D]/12 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <button
            type="button"
            disabled={!baseSource || applying}
            onClick={handleResetAll}
            className="min-h-[42px] px-4 py-2 border border-[#1D201D]/20 text-xs uppercase tracking-[0.14em] text-[#1D201D] hover:bg-[#F6F3EC] disabled:opacity-45 cursor-pointer"
          >
            Reset
          </button>

          <div className="flex items-center gap-2.5 ml-auto">
            <button
              type="button"
              disabled={applying}
              onClick={onCancel}
              className="min-h-[42px] px-4 py-2 border border-[#1D201D]/20 text-xs uppercase tracking-[0.14em] text-[#6C523B] hover:bg-[#F6F3EC] disabled:opacity-45 cursor-pointer"
            >
              Cancel
            </button>

            <button
              type="button"
              disabled={!rotatedSource || applying || rotating}
              onClick={() => void handleApplyAndUpload()}
              className="min-h-[42px] px-5 py-2 bg-[#1B3328] text-[#F6F3EC] text-xs uppercase tracking-[0.15em] hover:bg-[#11211A] disabled:opacity-50 cursor-pointer inline-flex items-center gap-2"
            >
              {applying ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Uploading ({uploadProgress}%)</span>
                </>
              ) : (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Apply &amp; Upload Photo</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
