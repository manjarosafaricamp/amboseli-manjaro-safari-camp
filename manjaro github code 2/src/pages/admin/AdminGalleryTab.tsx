import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Crop as CropIcon,
  Eye,
  EyeOff,
  Film,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useCampData } from '../../contexts/CampDataContext';
import { CAMP_ASSETS } from '../../lib/defaults';
import { deriveReadablePhotoTitle, nextBatchItemId } from '../../lib/imageUpload';
import {
  CAMP_SECTION_LABELS,
  CAMP_SECTION_OPTIONS,
  inferMediaTypeFromUrl,
  parseVideoSource,
  validateMediaUrl,
} from '../../lib/mediaUrls';
import {
  GALLERY_CATEGORIES,
  GalleryCategory,
  GalleryItem,
  MediaTargetSection,
  UploadedMediaMetadata,
} from '../../types/cms';
import { SafeImage } from '../../components/SafeImage';
import { MediaUploader } from '../../components/MediaUploader';
import { PhotoEditorModal } from '../../components/PhotoEditorModal';

interface StagedBatchGalleryItem {
  id: string;
  url: string;
  mediaType: 'image' | 'video';
  title: string;
  altText: string;
  caption: string;
  fileName?: string;
  mimeType?: string;
  fileSize?: number;
}

export const AdminGalleryTab: React.FC = () => {
  const {
    gallery,
    saveGalleryItem,
    deleteGalleryItem,
    canManageMedia,
    canManageContent,
    hero,
    welcome,
    about,
    dining,
    saveSiteSection,
  } = useCampData();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [caption, setCaption] = useState('');
  const [altText, setAltText] = useState('');
  const [targetSection, setTargetSection] = useState<MediaTargetSection>('gallery');
  const [category, setCategory] = useState<GalleryCategory>('Wildlife');
  const [mediaType, setMediaType] = useState<'image' | 'video'>('image');
  const [url, setUrl] = useState<string>(CAMP_ASSETS.heroElephants);
  const [aspectRatio, setAspectRatio] = useState<'landscape' | 'portrait' | 'square'>('landscape');
  const [floatingFeatured, setFloatingFeatured] = useState(true);
  const [published, setPublished] = useState(true);
  const [sortOrder, setSortOrder] = useState<number>(gallery.length + 1);

  const [stagedBatchItems, setStagedBatchItems] = useState<StagedBatchGalleryItem[]>([]);
  const [editingStagedId, setEditingStagedId] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [fileMeta, setFileMeta] = useState<{
    fileName?: string;
    mimeType?: string;
    fileSize?: number;
  }>({});
  const [cropTriggerNonce, setCropTriggerNonce] = useState(0);
  const [photoReplaced, setPhotoReplaced] = useState(false);

  const reset = () => {
    setEditingId(null);
    setTitle('');
    setCaption('');
    setAltText('');
    setTargetSection('gallery');
    setCategory('Wildlife');
    setMediaType('image');
    setUrl(CAMP_ASSETS.heroElephants);
    setFileMeta({});
    setAspectRatio('landscape');
    setFloatingFeatured(true);
    setPublished(true);
    setSortOrder(gallery.length + 1);
    setPhotoReplaced(false);
    setStagedBatchItems([]);
    setError(null);
  };

  const loadForEdit = (item: GalleryItem) => {
    setEditingId(item.id.startsWith('default-') ? null : item.id);
    setTitle(item.title);
    setCaption(item.caption || '');
    setAltText(item.altText || '');
    setTargetSection(item.targetSection || 'gallery');
    setCategory(item.category);
    setMediaType(item.mediaType);
    setUrl(item.url);
    setFileMeta({
      fileName: item.fileName,
      mimeType: item.mimeType,
      fileSize: item.fileSize,
    });
    setAspectRatio(item.aspectRatio || 'landscape');
    setFloatingFeatured(item.floatingFeatured);
    setPublished(item.published);
    setSortOrder(item.sortOrder ?? gallery.length + 1);
    setPhotoReplaced(false);
    setStagedBatchItems([]);
    setError(null);
    setNotice(null);
  };

  const openCropAndReplace = (item: GalleryItem) => {
    loadForEdit(item);
    setCropTriggerNonce((prev) => prev + 1);
  };

  const handleMediaSelected = (meta: UploadedMediaMetadata) => {
    const hadPreviousUrl = Boolean(url.trim()) && meta.url !== url.trim();
    setUrl(meta.url);
    setMediaType(meta.mediaType);
    setFileMeta({
      fileName: meta.fileName,
      mimeType: meta.mimeType,
      fileSize: meta.fileSize,
    });
    if (!editingId && !title.trim() && meta.fileName) {
      setTitle(deriveReadablePhotoTitle(meta.fileName));
    }
    setPhotoReplaced(Boolean(editingId && hadPreviousUrl));
    setError(null);

    if (
      meta.mediaType === 'video' &&
      targetSection !== 'hero-video' &&
      targetSection !== 'gallery' &&
      targetSection !== 'content'
    ) {
      setTargetSection('gallery');
    } else if (meta.mediaType === 'image' && targetSection === 'hero-video') {
      setTargetSection('gallery');
    }
  };

  const handleBatchUploaded = (uploadedItems: UploadedMediaMetadata[]) => {
    if (uploadedItems.length === 0) return;
    setError(null);

    if (editingId) {
      handleMediaSelected(uploadedItems[0]);
      return;
    }

    if (uploadedItems.length === 1 && stagedBatchItems.length === 0) {
      handleMediaSelected(uploadedItems[0]);
      setNotice('Photograph uploaded and ready below. Review details and publish.');
      return;
    }

    const baseOffset = stagedBatchItems.length;
    const prefix = title.trim() || undefined;
    const nextBatch: StagedBatchGalleryItem[] = uploadedItems.map((meta, idx) => {
      const derivedTitle = deriveReadablePhotoTitle(
        meta.fileName || '',
        prefix,
        baseOffset + idx
      );
      return {
        id: nextBatchItemId(),
        url: meta.url,
        mediaType: meta.mediaType,
        title: derivedTitle,
        altText: altText.trim() || derivedTitle,
        caption: caption.trim(),
        fileName: meta.fileName,
        mimeType: meta.mimeType,
        fileSize: meta.fileSize,
      };
    });

    setStagedBatchItems((prev) => [...prev, ...nextBatch]);
    const hasOnlyVideos = uploadedItems.every((i) => i.mediaType === 'video');
    setMediaType(hasOnlyVideos ? 'video' : 'image');
    if (!hasOnlyVideos && targetSection === 'hero-video') {
      setTargetSection('gallery');
    }
    setNotice(
      `${uploadedItems.length} media file${uploadedItems.length === 1 ? '' : 's'} uploaded and staged below. Click "Publish All" to save them to the website.`
    );
  };

  const syncSectionAssignment = async (
    section: MediaTargetSection,
    targetUrl: string,
    kind: 'image' | 'video'
  ): Promise<boolean> => {
    if (!canManageContent) return false;

    if (section === 'hero-video' && kind === 'video') {
      await saveSiteSection('hero', { ...hero, videoUrl: targetUrl }, true);
      return true;
    }
    if (section === 'hero-primary' && kind === 'image') {
      await saveSiteSection('hero', { ...hero, fallbackImageUrl: targetUrl }, true);
      return true;
    }
    if (section === 'hero-secondary' && kind === 'image') {
      await saveSiteSection('hero', { ...hero, secondaryImageUrl: targetUrl }, true);
      return true;
    }
    if (section === 'welcome' && kind === 'image') {
      await saveSiteSection('welcome', { ...welcome, imageUrl: targetUrl }, true);
      return true;
    }
    if (section === 'about-hero' && kind === 'image') {
      await saveSiteSection('about', { ...about, heroImageUrl: targetUrl }, true);
      return true;
    }
    if (section === 'about-editorial' && kind === 'image') {
      await saveSiteSection('about', { ...about, editorialImageUrl: targetUrl }, true);
      return true;
    }
    if (section === 'dining-hero' && kind === 'image') {
      await saveSiteSection('dining', { ...dining, heroImageUrl: targetUrl }, true);
      return true;
    }
    if (section === 'dining-secondary' && kind === 'image') {
      await saveSiteSection('dining', { ...dining, secondaryImageUrl: targetUrl }, true);
      return true;
    }
    return false;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (stagedBatchItems.length > 0 && !editingId) {
      for (const staged of stagedBatchItems) {
        const urlCheck = validateMediaUrl(staged.url, staged.mediaType);
        if (!urlCheck.valid) {
          setError(urlCheck.error || `Invalid URL for ${staged.title}.`);
          return;
        }
        if (staged.title.trim().length < 2) {
          setError('Every staged media item needs a title of at least 2 characters.');
          return;
        }
      }

      setSaving(true);
      let savedCount = 0;
      const baseSort = Number.isFinite(sortOrder) ? sortOrder : gallery.length + 1;
      const remaining: StagedBatchGalleryItem[] = [];

      try {
        for (let i = 0; i < stagedBatchItems.length; i += 1) {
          const item = stagedBatchItems[i];
          try {
            await saveGalleryItem({
              title: item.title.trim(),
              caption: item.caption || caption,
              altText: item.altText || item.title.trim(),
              targetSection,
              category,
              mediaType: item.mediaType,
              url: item.url,
              fileName: item.fileName,
              mimeType: item.mimeType,
              fileSize: item.fileSize,
              aspectRatio,
              floatingFeatured,
              published,
              sortOrder: Math.min(1000, baseSort + i),
            });
            savedCount += 1;
          } catch {
            remaining.push(item);
          }
        }

        if (remaining.length > 0) {
          setStagedBatchItems(remaining);
          setError(
            `${savedCount} items published, ${remaining.length} failed to save. Retry publishing the remaining items.`
          );
          return;
        }

        if (published && canManageContent && stagedBatchItems[0]) {
          await syncSectionAssignment(
            targetSection,
            stagedBatchItems[0].url,
            stagedBatchItems[0].mediaType
          );
        }

        setNotice(
          `${savedCount} photograph${savedCount === 1 ? '' : 's'} published live to ${category}.`
        );
        reset();
      } finally {
        setSaving(false);
      }
      return;
    }

    const urlCheck = validateMediaUrl(url, mediaType);
    if (!urlCheck.valid) {
      setError(urlCheck.error || 'Please provide a valid HTTPS media URL.');
      return;
    }

    if (title.trim().length < 2) {
      setError('Please provide a title of at least 2 characters.');
      return;
    }

    setSaving(true);
    try {
      const normalizedUrl = urlCheck.normalizedUrl;
      await saveGalleryItem(
        {
          title,
          caption,
          altText,
          targetSection,
          category,
          mediaType,
          url: normalizedUrl,
          fileName: fileMeta.fileName,
          mimeType: fileMeta.mimeType,
          fileSize: fileMeta.fileSize,
          aspectRatio,
          floatingFeatured,
          published,
          sortOrder: Number.isFinite(sortOrder) ? sortOrder : gallery.length + 1,
        },
        editingId || undefined
      );

      let syncedToPage = false;
      if (published && canManageContent) {
        syncedToPage = await syncSectionAssignment(targetSection, normalizedUrl, mediaType);
      }

      setNotice(
        syncedToPage
          ? `Media saved and applied live to ${CAMP_SECTION_LABELS[targetSection]}.`
          : editingId
          ? 'Gallery item updated on the website.'
          : 'Photograph or video published live to the website gallery.'
      );
      reset();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save media item.');
    } finally {
      setSaving(false);
    }
  };

  const nudgeOrder = async (item: GalleryItem, delta: number) => {
    const nextOrder = Math.max(0, Math.min(1000, (item.sortOrder ?? 1) + delta));
    await saveGalleryItem({ ...item, sortOrder: nextOrder }, item.id);
  };

  const editingStagedItem =
    editingStagedId !== null
      ? stagedBatchItems.find((s) => s.id === editingStagedId) || null
      : null;

  const isBatchMode = stagedBatchItems.length > 0 && !editingId;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      <form
        onSubmit={handleSubmit}
        className="lg:col-span-5 bg-white border border-[#1D201D]/12 p-6 space-y-4"
      >
        <div className="flex items-center justify-between pb-3 border-b border-[#1D201D]/10">
          <h3 className="font-serif text-2xl text-[#1B3328]">
            {editingId
              ? 'Edit Gallery Item'
              : isBatchMode
              ? `Batch Upload (${stagedBatchItems.length} Photos)`
              : 'Add Photographs or Video'}
          </h3>
          {(editingId || isBatchMode) && (
            <button
              type="button"
              onClick={reset}
              className="text-xs text-[#6C523B] underline cursor-pointer"
            >
              {editingId ? 'Cancel' : 'Clear Batch'}
            </button>
          )}
        </div>

        {error && (
          <div className="p-3 bg-red-50 border border-red-200 text-red-900 text-xs">{error}</div>
        )}

        {notice && (
          <div className="p-3 bg-[#1B3328]/10 border border-[#1B3328]/25 text-[#1B3328] text-xs font-medium">
            {notice}
          </div>
        )}

        <MediaUploader
          folder="gallery"
          acceptedKinds={editingId ? 'both' : 'both'}
          multiple={!editingId}
          hideCurrentUrlPreview={isBatchMode}
          label="Upload 1 or Many Photographs (or HTTPS Video/Image URL) *"
          helperText={
            editingId
              ? 'Upload or crop a replacement photograph while preserving existing metadata.'
              : 'Select 1, 5, 10, 20 or more photographs at once, review previews, and publish to the gallery.'
          }
          currentUrl={isBatchMode ? '' : url}
          currentMediaType={mediaType}
          canUpload={canManageMedia}
          openEditorSignal={cropTriggerNonce}
          onMediaReady={handleMediaSelected}
          onBatchComplete={handleBatchUploaded}
          onExternalUrlChange={(nextUrl) => {
            setUrl(nextUrl);
            if (nextUrl.trim()) {
              setMediaType(inferMediaTypeFromUrl(nextUrl, mediaType));
            }
          }}
          onRemove={() => {
            setUrl('');
            setFileMeta({});
            setPhotoReplaced(false);
          }}
        />

        {/* Multi-photo Batch Staging Panel */}
        {isBatchMode && (
          <div className="border border-[#1B3328]/20 bg-[#FAF8F3] p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2 text-xs text-[#1B3328] font-medium">
              <span>Uploaded Batch Ready to Publish ({stagedBatchItems.length})</span>
              <span className="text-[11px] font-normal text-[#6C523B]">
                Edit titles or crop individual photos below
              </span>
            </div>

            <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
              {stagedBatchItems.map((staged, idx) => (
                <div
                  key={staged.id}
                  className="bg-white border border-[#1D201D]/12 p-2.5 flex gap-3 items-start"
                >
                  <div className="w-20 h-16 bg-[#E8E1D3] overflow-hidden shrink-0">
                    {staged.mediaType === 'video' ? (
                      <video
                        src={staged.url}
                        muted
                        playsInline
                        preload="metadata"
                        className="w-full h-full object-cover bg-[#11211A]"
                      />
                    ) : (
                      <SafeImage
                        src={staged.url}
                        alt={staged.altText || staged.title}
                        className="w-full h-full object-cover"
                      />
                    )}
                  </div>
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[10px] font-mono text-[#6C523B]">#{idx + 1}</span>
                      <div className="flex items-center gap-1">
                        {staged.mediaType === 'image' && (
                          <button
                            type="button"
                            onClick={() => setEditingStagedId(staged.id)}
                            title="Enhance / Crop & replace"
                            className="p-1 text-[#1B3328] hover:bg-[#F6F3EC] cursor-pointer"
                          >
                            <CropIcon className="w-3 h-3" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setStagedBatchItems((prev) => prev.filter((s) => s.id !== staged.id))
                          }
                          title="Remove from batch"
                          className="p-1 text-red-700 hover:bg-red-50 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                    <input
                      type="text"
                      required
                      value={staged.title}
                      onChange={(e) =>
                        setStagedBatchItems((prev) =>
                          prev.map((s) => (s.id === staged.id ? { ...s, title: e.target.value } : s))
                        )
                      }
                      placeholder="Photo title *"
                      className="w-full px-2.5 py-1 bg-[#F6F3EC] border border-[#1D201D]/15 text-xs"
                    />
                    <input
                      type="text"
                      value={staged.altText}
                      onChange={(e) =>
                        setStagedBatchItems((prev) =>
                          prev.map((s) =>
                            s.id === staged.id ? { ...s, altText: e.target.value } : s
                          )
                        )
                      }
                      placeholder="Alt text (SEO & accessibility)"
                      className="w-full px-2.5 py-1 bg-[#F6F3EC] border border-[#1D201D]/15 text-[11px]"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {photoReplaced && editingId && (
          <div className="p-2.5 bg-[#1B3328]/10 border border-[#1B3328]/25 text-[#1B3328] text-xs">
            Edited photograph uploaded and ready. Click <strong>Update Gallery Item</strong> below
            to replace the existing photograph while keeping its title, category, and description.
          </div>
        )}

        {!isBatchMode && (
          <>
            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                Title *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Sunset Herd at Kilimanjaro"
                className="w-full px-3.5 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                Alternative Text (SEO &amp; Accessibility)
              </label>
              <input
                type="text"
                maxLength={240}
                value={altText}
                onChange={(e) => setAltText(e.target.value)}
                placeholder="Describe the scene for screen readers & search engines"
                className="w-full px-3.5 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>
          </>
        )}

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
              Category
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as GalleryCategory)}
              className="w-full px-3.5 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
            >
              {GALLERY_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
              Media Type
            </label>
            <select
              disabled={isBatchMode}
              value={isBatchMode ? 'image' : mediaType}
              onChange={(e) => {
                const nextType = e.target.value as 'image' | 'video';
                setMediaType(nextType);
                if (nextType === 'image' && targetSection === 'hero-video') {
                  setTargetSection('gallery');
                }
              }}
              className="w-full px-3.5 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm disabled:opacity-60"
            >
              <option value="image">Photograph</option>
              <option value="video">Video (MP4 / WebM / YouTube / Vimeo)</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
            Website Section
          </label>
          <select
            value={targetSection}
            onChange={(e) => setTargetSection(e.target.value as MediaTargetSection)}
            className="w-full px-3.5 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
          >
            {CAMP_SECTION_OPTIONS.filter(
              (opt) =>
                opt.supportedKinds === 'both' ||
                opt.supportedKinds === (isBatchMode ? 'image' : mediaType)
            ).map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          {!canManageContent &&
            targetSection !== 'gallery' &&
            targetSection !== 'accommodation' &&
            targetSection !== 'experiences' &&
            targetSection !== 'content' && (
              <p className="text-[11px] text-[#6C523B] mt-1">
                Saved with section tag for Website Admin or Owner approval on page hero slots.
              </p>
            )}
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
              Framing Aspect
            </label>
            <select
              value={aspectRatio}
              onChange={(e) =>
                setAspectRatio(e.target.value as 'landscape' | 'portrait' | 'square')
              }
              className="w-full px-3.5 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
            >
              <option value="landscape">Landscape (4:3)</option>
              <option value="portrait">Portrait (3:4)</option>
              <option value="square">Square (1:1)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
              {isBatchMode ? 'Starting Order' : 'Display Order'}
            </label>
            <input
              type="number"
              min={0}
              max={1000}
              value={sortOrder}
              onChange={(e) => setSortOrder(Number(e.target.value))}
              className="w-full px-3.5 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm tabular-nums"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-5 pt-1 text-xs">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={floatingFeatured}
              onChange={(e) => setFloatingFeatured(e.target.checked)}
            />
            <span>Homepage Floating Gallery</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={published}
              onChange={(e) => setPublished(e.target.checked)}
            />
            <span>Published on Website</span>
          </label>
        </div>

        <div>
          <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
            {isBatchMode ? 'Shared Caption (Optional)' : 'Description / Caption'}
          </label>
          <textarea
            rows={2}
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            className="w-full px-3.5 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
          />
        </div>

        <button
          type="submit"
          disabled={saving || (!isBatchMode && !url.trim())}
          className="w-full min-h-[44px] py-3 bg-[#1B3328] text-[#F6F3EC] text-xs tracking-[0.16em] uppercase hover:bg-[#11211A] disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2"
        >
          <Plus className="w-4 h-4" />
          <span>
            {saving
              ? 'Publishing...'
              : editingId
              ? 'Update Gallery Item'
              : isBatchMode
              ? `Publish All ${stagedBatchItems.length} Photographs`
              : 'Save & Publish to Website'}
          </span>
        </button>
      </form>

      <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
        {gallery.map((item) => {
          const isStarter = item.id.startsWith('default-');
          const parsedVideo = item.mediaType === 'video' ? parseVideoSource(item.url) : null;
          const sectionLabel =
            item.targetSection && CAMP_SECTION_LABELS[item.targetSection]
              ? CAMP_SECTION_LABELS[item.targetSection]
              : 'Gallery & Floating Showcase';

          return (
            <div
              key={item.id}
              className="bg-white border border-[#1D201D]/12 overflow-hidden flex flex-col"
            >
              <div className="aspect-[4/3] bg-[#E8E1D3] overflow-hidden relative">
                {item.mediaType === 'video' ? (
                  parsedVideo?.kind === 'embed' ? (
                    <div className="w-full h-full bg-[#11211A] text-[#F6F3EC] flex flex-col items-center justify-center p-4 text-center">
                      <Film className="w-8 h-8 text-[#C5A267] mb-2" />
                      <span className="text-xs uppercase tracking-[0.16em] text-[#C5A267]">
                        {parsedVideo.provider.toUpperCase()} Video Link
                      </span>
                    </div>
                  ) : parsedVideo?.kind === 'direct' && parsedVideo.src ? (
                    <video
                      src={parsedVideo.src}
                      muted
                      playsInline
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full bg-[#11211A] text-[#F6F3EC] flex flex-col items-center justify-center p-4 text-center">
                      <Film className="w-8 h-8 text-[#C5A267] mb-2" />
                      <span className="text-xs uppercase tracking-[0.16em] text-[#C5A267]">
                        Invalid Video URL
                      </span>
                    </div>
                  )
                ) : (
                  <SafeImage
                    src={item.url}
                    alt={item.altText || item.title}
                    className="w-full h-full object-cover"
                  />
                )}
              </div>
              <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                <div>
                  <div className="text-[11px] text-[#6C523B] mb-1 tabular-nums">
                    <span>{item.category}</span>
                    <span aria-hidden="true" className="mx-1.5">
                      ·
                    </span>
                    <span>{item.mediaType}</span>
                    {isStarter && (
                      <>
                        <span aria-hidden="true" className="mx-1.5">
                          ·
                        </span>
                        <span>Starter Asset</span>
                      </>
                    )}
                  </div>
                  <h4 className="font-serif text-lg text-[#1B3328] truncate">{item.title}</h4>
                  <p className="text-[11px] text-[#1D201D]/60 truncate mt-0.5">{sectionLabel}</p>
                </div>
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#1D201D]/10">
                  <div className="flex items-center gap-1.5">
                    {!isStarter && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            saveGalleryItem({ ...item, published: !item.published }, item.id)
                          }
                          title={item.published ? 'Unpublish' : 'Publish'}
                          className="p-1.5 border border-[#1D201D]/15 cursor-pointer"
                        >
                          {item.published ? (
                            <Eye className="w-3.5 h-3.5" />
                          ) : (
                            <EyeOff className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            saveGalleryItem(
                              { ...item, floatingFeatured: !item.floatingFeatured },
                              item.id
                            )
                          }
                          title="Toggle Homepage Floating Gallery"
                          className={`p-1.5 border cursor-pointer ${
                            item.floatingFeatured
                              ? 'border-[#1B3328] bg-[#1B3328] text-[#F6F3EC]'
                              : 'border-[#1D201D]/15'
                          }`}
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void nudgeOrder(item, -1)}
                          title="Move earlier in order"
                          className="p-1.5 border border-[#1D201D]/15 cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void nudgeOrder(item, 1)}
                          title="Move later in order"
                          className="p-1.5 border border-[#1D201D]/15 cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap justify-end">
                    {canManageMedia && item.mediaType === 'image' && (
                      <button
                        type="button"
                        onClick={() => openCropAndReplace(item)}
                        title={
                          isStarter
                            ? 'Enhance, crop & publish edited version'
                            : 'Enhance, crop & replace photograph'
                        }
                        className="px-2 py-1 border border-[#1B3328]/25 bg-[#F6F3EC] text-[#1B3328] text-xs uppercase tracking-wider hover:bg-[#E8E1D3] cursor-pointer inline-flex items-center gap-1"
                      >
                        <CropIcon className="w-3 h-3" />
                        <span>Enhance / Crop</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => loadForEdit(item)}
                      className="px-2.5 py-1 border border-[#1D201D]/15 text-xs uppercase tracking-wider cursor-pointer"
                    >
                      {isStarter ? 'Duplicate' : 'Edit'}
                    </button>
                    {!isStarter && (
                      <button
                        type="button"
                        onClick={() => void deleteGalleryItem(item.id)}
                        aria-label="Delete media"
                        className="p-1.5 text-red-700 hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {editingStagedItem && (
        <PhotoEditorModal
          isOpen
          sourceUrl={editingStagedItem.url}
          originalFileName={editingStagedItem.fileName || 'camp_photo.jpg'}
          folder="gallery"
          mode="edit-existing"
          onCancel={() => setEditingStagedId(null)}
          onCroppedReady={(meta) => {
            setStagedBatchItems((prev) =>
              prev.map((s) =>
                s.id === editingStagedItem.id
                  ? {
                      ...s,
                      url: meta.url,
                      fileName: meta.fileName,
                      mimeType: meta.mimeType,
                      fileSize: meta.fileSize,
                    }
                  : s
              )
            );
            setEditingStagedId(null);
          }}
        />
      )}
    </div>
  );
};
