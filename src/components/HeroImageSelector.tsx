import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  Crosshair,
  Film,
  Image as ImageIcon,
  Monitor,
  Smartphone,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useCampData } from '../contexts/CampDataContext';
import { CAMP_ASSETS, isIllustrativeWildlifeAssetUrl } from '../lib/defaults';
import { mergeUniquePhotoUrls } from '../lib/imageUpload';
import { parseVideoSource } from '../lib/mediaUrls';
import { HeroContent } from '../types/cms';
import { MediaUploader } from './MediaUploader';
import { MultiPhotoListEditor } from './MultiPhotoListEditor';
import { SafeImage } from './SafeImage';

interface HeroImageSelectorProps {
  heroDraft: HeroContent;
  canManageContent: boolean;
  saving: boolean;
  onChangeHero: (updater: (prev: HeroContent) => HeroContent) => void;
  onQuickPublishHero: () => Promise<void>;
}

const FOCAL_PRESETS = [
  { label: 'Center', x: 50, y: 50 },
  { label: 'Upper', x: 50, y: 28 },
  { label: 'Lower', x: 50, y: 72 },
  { label: 'Left', x: 25, y: 50 },
  { label: 'Right', x: 75, y: 50 },
] as const;

export const HeroImageSelector: React.FC<HeroImageSelectorProps> = ({
  heroDraft,
  canManageContent,
  saving,
  onChangeHero,
  onQuickPublishHero,
}) => {
  const { gallery, accommodations } = useCampData();
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [focalTargetDevice, setFocalTargetDevice] = useState<'desktop' | 'mobile'>('desktop');
  const focalStageRef = useRef<HTMLDivElement>(null);

  const selectableCampPhotos = useMemo(() => {
    const seen = new Set<string>();
    const results: {
      url: string;
      title: string;
      sourceLabel: string;
      isOwnerUploaded: boolean;
      isIllustrative: boolean;
    }[] = [];

    const pushPhoto = (
      url: string | undefined,
      title: string,
      sourceLabel: string,
      isOwnerUploaded: boolean
    ) => {
      const clean = (url || '').trim();
      if (!clean || seen.has(clean)) return;
      seen.add(clean);
      results.push({
        url: clean,
        title,
        sourceLabel,
        isOwnerUploaded,
        isIllustrative: isIllustrativeWildlifeAssetUrl(clean),
      });
    };

    // 1. Owner-uploaded gallery items (prioritized)
    for (const item of gallery) {
      if (item.mediaType !== 'image' || item.id.startsWith('default-')) continue;
      pushPhoto(item.url, item.title || 'Camp Photograph', item.category, true);
    }

    // 2. Owner-uploaded suite photos
    for (const suite of accommodations) {
      for (const imgUrl of suite.imageUrls || []) {
        pushPhoto(imgUrl, suite.name, 'Accommodation Suite', true);
      }
    }

    // 3. Starter assets as transparent fallbacks
    pushPhoto(
      CAMP_ASSETS.luxuryTent,
      'Starter Camp Veranda',
      'Default Camp Asset',
      false
    );
    pushPhoto(
      CAMP_ASSETS.bushDining,
      'Starter Bush Dining',
      'Default Camp Asset',
      false
    );
    pushPhoto(
      CAMP_ASSETS.heroElephants,
      'Amboseli Elephants & Kilimanjaro',
      'Illustrative Wildlife Asset',
      false
    );
    pushPhoto(
      CAMP_ASSETS.acaciaKilimanjaro,
      'Amboseli Acacia Landscape',
      'Illustrative Landscape Asset',
      false
    );

    return results;
  }, [gallery, accommodations]);

  const activeHeroUrl = (heroDraft.fallbackImageUrl || '').trim();
  const heroGalleryUrls = useMemo(
    () =>
      mergeUniquePhotoUrls(
        activeHeroUrl ? [activeHeroUrl] : [],
        heroDraft.imageUrls || [],
        20
      ),
    [activeHeroUrl, heroDraft.imageUrls]
  );

  const parsedHeroVideo = useMemo(
    () => parseVideoSource(heroDraft.videoUrl),
    [heroDraft.videoUrl]
  );
  const hasActiveHeroVideo = parsedHeroVideo.kind !== 'invalid';

  const desktopX = heroDraft.desktopFocalX ?? 50;
  const desktopY = heroDraft.desktopFocalY ?? 50;
  const mobileX = heroDraft.mobileFocalX ?? 50;
  const mobileY = heroDraft.mobileFocalY ?? 50;

  const activeFocalX = focalTargetDevice === 'desktop' ? desktopX : mobileX;
  const activeFocalY = focalTargetDevice === 'desktop' ? desktopY : mobileY;

  const handleSetFocal = (device: 'desktop' | 'mobile', x: number, y: number) => {
    const cleanX = Math.max(0, Math.min(100, Math.round(x)));
    const cleanY = Math.max(0, Math.min(100, Math.round(y)));
    onChangeHero((prev) =>
      device === 'desktop'
        ? { ...prev, desktopFocalX: cleanX, desktopFocalY: cleanY }
        : { ...prev, mobileFocalX: cleanX, mobileFocalY: cleanY }
    );
  };

  const handleFocalStageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const box = focalStageRef.current?.getBoundingClientRect();
    if (!box || box.width <= 0 || box.height <= 0) return;
    const x = ((e.clientX - box.left) / box.width) * 100;
    const y = ((e.clientY - box.top) / box.height) * 100;
    handleSetFocal(focalTargetDevice, x, y);
  };

  return (
    <div className="border border-[#1B3328]/20 bg-[#FAF8F3] p-5 md:p-6 space-y-6">
      {/* Section Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[#1D201D]/10">
        <div className="space-y-1 max-w-2xl">
          <p className="text-[11px] uppercase tracking-[0.2em] text-[#6C523B] font-medium">
            Owner-Controlled Hero Showcase
          </p>
          <h4 className="font-serif text-xl md:text-2xl text-[#1B3328]">
            Homepage Hero Photograph, Poster &amp; Focal Point Studio
          </h4>
          <p className="text-xs text-[#1D201D]/70 leading-relaxed">
            Choose an authentic camp photograph from your uploads or upload new hero images directly.
            When a hero background video is active, the chosen hero photo acts as its loading poster
            and reduced-motion fallback.
          </p>
        </div>

        <button
          type="button"
          disabled={!canManageContent || saving || (!activeHeroUrl && !hasActiveHeroVideo)}
          onClick={() => void onQuickPublishHero()}
          className="min-h-[42px] px-5 py-2.5 bg-[#1B3328] text-[#F6F3EC] text-xs uppercase tracking-[0.15em] hover:bg-[#11211A] disabled:opacity-50 cursor-pointer shrink-0 inline-flex items-center gap-2"
        >
          <Sparkles className="w-3.5 h-3.5 text-[#C5A267]" />
          <span>{saving ? 'Publishing...' : 'Save & Publish Homepage Hero'}</span>
        </button>
      </div>

      {/* Step 1: Direct Hero Upload + Select from Uploaded Camp Photos */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-6 space-y-4">
          <MediaUploader
            folder="hero"
            acceptedKinds="image"
            multiple
            label="Upload Hero Photograph(s) or Paste HTTPS URL"
            helperText="Select 1 or multiple camp photographs for the homepage hero slideshow, or crop/enhance a single photo."
            currentUrl={heroDraft.fallbackImageUrl}
            currentMediaType="image"
            canUpload={canManageContent}
            onMediaReady={(meta) =>
              onChangeHero((prev) => {
                const nextList = mergeUniquePhotoUrls(
                  [meta.url],
                  prev.imageUrls || [],
                  20
                );
                return {
                  ...prev,
                  fallbackImageUrl: meta.url,
                  imageUrls: nextList,
                  heroPhotoLabel: meta.fileName || prev.heroPhotoLabel || 'Owner Hero Photograph',
                };
              })
            }
            onBatchComplete={(items) =>
              onChangeHero((prev) => {
                const addedUrls = items.map((i) => i.url);
                const existingReal =
                  prev.fallbackImageUrl && prev.fallbackImageUrl !== CAMP_ASSETS.luxuryTent
                    ? [prev.fallbackImageUrl]
                    : [];
                const nextList = mergeUniquePhotoUrls(
                  [...existingReal, ...(prev.imageUrls || [])],
                  addedUrls,
                  20
                );
                return {
                  ...prev,
                  fallbackImageUrl: nextList[0] || addedUrls[0] || prev.fallbackImageUrl,
                  imageUrls: nextList,
                  heroPhotoLabel: items[0]?.fileName || prev.heroPhotoLabel || 'Owner Hero Photograph',
                };
              })
            }
            onExternalUrlChange={(nextUrl) =>
              onChangeHero((prev) => ({ ...prev, fallbackImageUrl: nextUrl }))
            }
            onRemove={() =>
              onChangeHero((prev) => ({
                ...prev,
                fallbackImageUrl: '',
                imageUrls: (prev.imageUrls || []).filter((u) => u !== prev.fallbackImageUrl),
                heroPhotoLabel: '',
              }))
            }
          />

          <MultiPhotoListEditor
            title="Homepage Hero Photographs"
            imageUrls={heroGalleryUrls}
            folder="hero"
            canEdit={canManageContent}
            coverLabel="Active Hero"
            emptyMessage="Upload one or many homepage hero photographs above."
            onChange={(nextUrls) =>
              onChangeHero((prev) => ({
                ...prev,
                fallbackImageUrl: nextUrls[0] || '',
                imageUrls: nextUrls,
              }))
            }
          />

          {/* Existing Uploaded Camp Photographs Picker */}
          <div className="bg-white border border-[#1D201D]/12 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs uppercase tracking-wider text-[#6C523B] font-medium inline-flex items-center gap-1.5">
                <ImageIcon className="w-3.5 h-3.5" />
                <span>Select From Camp Photographs ({selectableCampPhotos.length})</span>
              </span>
              {activeHeroUrl && (
                <span className="text-[11px] font-mono text-[#1B3328]">
                  Active Hero Selected
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-64 overflow-y-auto pr-1">
              {selectableCampPhotos.map((photo) => {
                const isSelected = activeHeroUrl === photo.url;
                return (
                  <button
                    key={photo.url}
                    type="button"
                    disabled={!canManageContent}
                    onClick={() =>
                      onChangeHero((prev) => ({
                        ...prev,
                        fallbackImageUrl: photo.url,
                        heroPhotoLabel: photo.title,
                      }))
                    }
                    className={`text-left border transition-colors cursor-pointer group ${
                      isSelected
                        ? 'border-[#1B3328] ring-2 ring-[#C5A267]/60 bg-[#F6F3EC]'
                        : 'border-[#1D201D]/12 hover:border-[#1B3328]/60 bg-white'
                    }`}
                  >
                    <div className="aspect-[16/10] bg-[#E8DFCE] overflow-hidden relative">
                      <SafeImage
                        src={photo.url}
                        alt={photo.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                      {isSelected && (
                        <span className="absolute top-1.5 right-1.5 w-5 h-5 bg-[#1B3328] text-[#C5A267] flex items-center justify-center shadow">
                          <Check className="w-3 h-3" />
                        </span>
                      )}
                    </div>
                    <div className="p-2">
                      <p className="text-[11px] font-medium text-[#1B3328] truncate">
                        {photo.title}
                      </p>
                      <p className="text-[10px] text-[#6C523B] truncate">
                        {photo.isOwnerUploaded ? 'Your Upload' : photo.sourceLabel}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Step 2: Independent Desktop & Mobile Focal Point + Live Homepage Hero Appearance Preview */}
        <div className="xl:col-span-6 space-y-5">
          {/* Interactive Focal Point Selector */}
          <div className="bg-white border border-[#1D201D]/12 p-4 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs uppercase tracking-wider text-[#1B3328] font-medium inline-flex items-center gap-1.5">
                  <Crosshair className="w-3.5 h-3.5 text-[#C5A267]" />
                  <span>Hero Framing &amp; Focal Point</span>
                </p>
                <p className="text-[11px] text-[#1D201D]/65 mt-0.5">
                  Click anywhere on the photograph to anchor the key subject separately on desktop and mobile.
                </p>
              </div>

              <div className="flex border border-[#1D201D]/15 bg-[#F6F3EC] p-0.5">
                <button
                  type="button"
                  onClick={() => setFocalTargetDevice('desktop')}
                  className={`px-2.5 py-1 text-[11px] uppercase tracking-wider inline-flex items-center gap-1 cursor-pointer ${
                    focalTargetDevice === 'desktop'
                      ? 'bg-[#1B3328] text-[#F6F3EC]'
                      : 'text-[#6C523B]'
                  }`}
                >
                  <Monitor className="w-3 h-3" />
                  <span>Desktop ({desktopX}%, {desktopY}%)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFocalTargetDevice('mobile')}
                  className={`px-2.5 py-1 text-[11px] uppercase tracking-wider inline-flex items-center gap-1 cursor-pointer ${
                    focalTargetDevice === 'mobile'
                      ? 'bg-[#1B3328] text-[#F6F3EC]'
                      : 'text-[#6C523B]'
                  }`}
                >
                  <Smartphone className="w-3 h-3" />
                  <span>Mobile ({mobileX}%, {mobileY}%)</span>
                </button>
              </div>
            </div>

            {activeHeroUrl ? (
              <>
                <div
                  ref={focalStageRef}
                  role="button"
                  tabIndex={0}
                  onClick={handleFocalStageClick}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowLeft') handleSetFocal(focalTargetDevice, activeFocalX - 4, activeFocalY);
                    if (e.key === 'ArrowRight') handleSetFocal(focalTargetDevice, activeFocalX + 4, activeFocalY);
                    if (e.key === 'ArrowUp') handleSetFocal(focalTargetDevice, activeFocalX, activeFocalY - 4);
                    if (e.key === 'ArrowDown') handleSetFocal(focalTargetDevice, activeFocalX, activeFocalY + 4);
                  }}
                  aria-label="Click to set hero focal point"
                  className="relative aspect-[16/9] bg-[#11211A] overflow-hidden border border-[#1D201D]/15 cursor-crosshair select-none"
                >
                  <SafeImage
                    src={activeHeroUrl}
                    alt="Hero focal point canvas"
                    className="w-full h-full object-cover"
                  />
                  {/* Focal Crosshair Pin */}
                  <div
                    className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none"
                    style={{ left: `${activeFocalX}%`, top: `${activeFocalY}%` }}
                  >
                    <div className="w-7 h-7 rounded-full border-2 border-[#C5A267] bg-[#11211A]/65 flex items-center justify-center shadow-lg">
                      <div className="w-2 h-2 rounded-full bg-[#F6F3EC]" />
                    </div>
                  </div>
                </div>

                {/* Quick Presets & Fine X / Y Sliders */}
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] uppercase tracking-[0.14em] text-[#6C523B] mr-1">
                      Quick Position
                    </span>
                    {FOCAL_PRESETS.map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => handleSetFocal(focalTargetDevice, preset.x, preset.y)}
                        className="px-2.5 py-1 border border-[#1D201D]/15 bg-[#F6F3EC] hover:bg-[#E8DFCE] text-[11px] text-[#1B3328] cursor-pointer"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-[11px]">
                    <div className="space-y-1">
                      <div className="flex justify-between text-[#6C523B]">
                        <span>Horizontal (X)</span>
                        <span className="font-mono text-[#1B3328] tabular-nums">{activeFocalX}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={activeFocalX}
                        onChange={(e) =>
                          handleSetFocal(focalTargetDevice, Number(e.target.value), activeFocalY)
                        }
                        className="w-full accent-[#1B3328] cursor-pointer"
                      />
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between text-[#6C523B]">
                        <span>Vertical (Y)</span>
                        <span className="font-mono text-[#1B3328] tabular-nums">{activeFocalY}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={activeFocalY}
                        onChange={(e) =>
                          handleSetFocal(focalTargetDevice, activeFocalX, Number(e.target.value))
                        }
                        className="w-full accent-[#1B3328] cursor-pointer"
                      />
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <div className="p-6 text-center bg-[#F6F3EC] border border-[#1D201D]/10 text-xs text-[#6C523B]">
                Select or upload a camp photograph first to position desktop and mobile framing.
              </div>
            )}
          </div>

          {/* Live Homepage Appearance Preview (Actual Headline, Copy, Buttons, Video or Photo & Focal Framing) */}
          <div className="bg-white border border-[#1D201D]/12 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs uppercase tracking-wider text-[#1B3328] font-medium inline-flex items-center gap-1.5">
                {hasActiveHeroVideo && <Film className="w-3.5 h-3.5 text-[#C5A267]" />}
                <span>
                  {hasActiveHeroVideo ? 'Live Homepage Hero Video Preview' : 'Live Homepage Hero Preview'}
                </span>
              </span>
              <div className="flex border border-[#1D201D]/15 bg-[#F6F3EC] p-0.5">
                <button
                  type="button"
                  onClick={() => setPreviewDevice('desktop')}
                  className={`px-2.5 py-1 text-[11px] uppercase tracking-wider inline-flex items-center gap-1 cursor-pointer ${
                    previewDevice === 'desktop'
                      ? 'bg-[#1B3328] text-[#F6F3EC]'
                      : 'text-[#6C523B]'
                  }`}
                >
                  <Monitor className="w-3 h-3" />
                  <span>Desktop</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewDevice('mobile')}
                  className={`px-2.5 py-1 text-[11px] uppercase tracking-wider inline-flex items-center gap-1 cursor-pointer ${
                    previewDevice === 'mobile'
                      ? 'bg-[#1B3328] text-[#F6F3EC]'
                      : 'text-[#6C523B]'
                  }`}
                >
                  <Smartphone className="w-3 h-3" />
                  <span>Mobile</span>
                </button>
              </div>
            </div>

            {hasActiveHeroVideo && (
              <div className="flex flex-wrap items-center justify-between gap-2 bg-[#1B3328]/8 border border-[#1B3328]/20 px-3 py-2 text-[11px]">
                <span className="text-[#1B3328] font-medium">
                  Hero video background active · Selected hero photograph is used as poster/fallback.
                </span>
                {canManageContent && (
                  <button
                    type="button"
                    onClick={() => onChangeHero((prev) => ({ ...prev, videoUrl: '' }))}
                    className="inline-flex items-center gap-1 px-2.5 py-1 border border-red-700/30 text-red-800 bg-white hover:bg-red-50 text-[10px] uppercase tracking-wider cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Remove Video &amp; Restore Static Photo</span>
                  </button>
                )}
              </div>
            )}

            {previewDevice === 'desktop' ? (
              <div className="relative aspect-[16/9] bg-[#11211A] overflow-hidden border border-[#1D201D]/20">
                {hasActiveHeroVideo ? (
                  parsedHeroVideo.kind === 'embed' ? (
                    <iframe
                      key={parsedHeroVideo.backgroundSrc}
                      src={parsedHeroVideo.backgroundSrc}
                      title="Homepage desktop hero video preview"
                      allow="autoplay; fullscreen; picture-in-picture"
                      className="absolute inset-0 w-full h-full border-0 pointer-events-none scale-110"
                    />
                  ) : (
                    <video
                      key={parsedHeroVideo.src}
                      src={parsedHeroVideo.src}
                      poster={activeHeroUrl || undefined}
                      autoPlay
                      muted
                      loop
                      playsInline
                      className="absolute inset-0 w-full h-full object-cover"
                      style={{ objectPosition: `${desktopX}% ${desktopY}%` }}
                    />
                  )
                ) : (
                  activeHeroUrl && (
                    <SafeImage
                      src={activeHeroUrl}
                      alt="Homepage desktop hero preview"
                      className="absolute inset-0 w-full h-full object-cover"
                      style={{ objectPosition: `${desktopX}% ${desktopY}%` }}
                    />
                  )
                )}
                <div
                  className={`absolute inset-0 ${
                    hasActiveHeroVideo
                      ? 'bg-gradient-to-t from-[#11211A]/92 via-[#11211A]/48 to-[#11211A]/55'
                      : 'bg-gradient-to-t from-[#11211A]/90 via-[#11211A]/40 to-[#11211A]/45'
                  }`}
                />
                <div className="relative z-10 h-full flex flex-col justify-end p-5 text-[#F6F3EC]">
                  <p className="text-[9px] tracking-[0.22em] uppercase text-[#C5A267] mb-1">
                    GAME LODGE &amp; CAMPING SITE
                  </p>
                  <p className="font-serif text-xl lg:text-2xl leading-tight mb-1.5 max-w-lg">
                    {heroDraft.headline || 'AMBOSELI MANJARO'}
                  </p>
                  <p className="text-[11px] text-[#E8DFCE]/90 line-clamp-2 max-w-md mb-1">
                    {heroDraft.subheadline || 'Inside Amboseli. Kilimanjaro in view.'}
                  </p>
                  <p className="text-[9px] text-[#E8DFCE]/80 mb-3">
                    {heroDraft.tagline || "INSIDE AMBOSELI NATIONAL PARK · APPROXIMATELY 7 MINUTES' DRIVE FROM AMBOSELI NATIONAL PARK GATE"}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    <span className="px-3 py-1 bg-[#C5A267] text-[#11211A] text-[9px] uppercase tracking-[0.14em] font-semibold">
                      {heroDraft.primaryCtaLabel || 'Book Your Stay'}
                    </span>
                    <span className="px-3 py-1 border border-[#F6F3EC]/60 text-[#F6F3EC] text-[9px] uppercase tracking-[0.14em]">
                      {heroDraft.secondaryCtaLabel || 'Explore Our Camp'}
                    </span>
                    <span className="px-3 py-1 border border-[#C5A267]/70 text-[#E8DFCE] text-[9px] uppercase tracking-[0.14em]">
                      {heroDraft.tertiaryCtaLabel || 'Wildlife & Experiences'}
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="mx-auto max-w-[230px] relative aspect-[9/16] bg-[#11211A] overflow-hidden border-2 border-[#11211A] shadow-xl">
                {hasActiveHeroVideo ? (
                  parsedHeroVideo.kind === 'embed' ? (
                    <iframe
                      key={parsedHeroVideo.backgroundSrc}
                      src={parsedHeroVideo.backgroundSrc}
                      title="Homepage mobile hero video preview"
                      allow="autoplay; fullscreen; picture-in-picture"
                      className="absolute inset-0 w-full h-full border-0 pointer-events-none scale-125"
                    />
                  ) : (
                    <video
                      key={parsedHeroVideo.src}
                      src={parsedHeroVideo.src}
                      poster={activeHeroUrl || undefined}
                      autoPlay
                      muted
                      loop
                      playsInline
                      className="absolute inset-0 w-full h-full object-cover"
                      style={{ objectPosition: `${mobileX}% ${mobileY}%` }}
                    />
                  )
                ) : (
                  activeHeroUrl && (
                    <SafeImage
                      src={activeHeroUrl}
                      alt="Homepage mobile hero preview"
                      className="absolute inset-0 w-full h-full object-cover"
                      style={{ objectPosition: `${mobileX}% ${mobileY}%` }}
                    />
                  )
                )}
                <div
                  className={`absolute inset-0 ${
                    hasActiveHeroVideo
                      ? 'bg-gradient-to-t from-[#11211A]/94 via-[#11211A]/50 to-[#11211A]/55'
                      : 'bg-gradient-to-t from-[#11211A]/92 via-[#11211A]/42 to-[#11211A]/45'
                  }`}
                />
                <div className="relative z-10 h-full flex flex-col justify-end p-4 text-[#F6F3EC]">
                  <p className="text-[8px] tracking-[0.2em] uppercase text-[#C5A267] mb-1">
                    GAME LODGE &amp; CAMPING SITE
                  </p>
                  <p className="font-serif text-base leading-tight mb-1">
                    {heroDraft.headline || 'AMBOSELI MANJARO'}
                  </p>
                  <p className="text-[10px] text-[#E8DFCE]/90 line-clamp-2 mb-1">
                    {heroDraft.subheadline || 'Inside Amboseli. Kilimanjaro in view.'}
                  </p>
                  <p className="text-[8px] text-[#E8DFCE]/80 mb-3">
                    {heroDraft.tagline || "INSIDE AMBOSELI NATIONAL PARK · APPROXIMATELY 7 MINUTES' DRIVE FROM AMBOSELI NATIONAL PARK GATE"}
                  </p>
                  <div className="flex flex-col gap-1.5">
                    <span className="px-2.5 py-1.5 bg-[#C5A267] text-[#11211A] text-[8px] uppercase tracking-[0.14em] font-semibold text-center">
                      {heroDraft.primaryCtaLabel || 'Book Your Stay'}
                    </span>
                    <span className="px-2.5 py-1.5 border border-[#F6F3EC]/60 text-[#F6F3EC] text-[8px] uppercase tracking-[0.14em] text-center">
                      {heroDraft.secondaryCtaLabel || 'Explore Our Camp'}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
