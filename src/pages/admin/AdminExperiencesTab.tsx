import React, { useMemo, useState } from 'react';
import { CheckCircle2, Plus, Trash2 } from 'lucide-react';
import { useCampData } from '../../contexts/CampDataContext';
import { CAMP_ASSETS, EXPERIENCE_CATEGORIES } from '../../lib/defaults';
import { mergeUniquePhotoUrls } from '../../lib/imageUpload';
import { validateMediaUrl } from '../../lib/mediaUrls';
import { ExperienceItem, GalleryItem } from '../../types/cms';
import { SafeImage } from '../../components/SafeImage';
import { MediaUploader } from '../../components/MediaUploader';
import { MultiPhotoListEditor } from '../../components/MultiPhotoListEditor';

function getExperienceStorageTag(experienceId: string): string {
  return `experience:${experienceId}`;
}

export const AdminExperiencesTab: React.FC = () => {
  const {
    experiences,
    gallery,
    saveExperience,
    deleteExperience,
    saveGalleryItem,
    deleteGalleryItem,
    canManageContent,
    canManageMedia,
  } = useCampData();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<string>(EXPERIENCE_CATEGORIES[0]);
  const [summary, setSummary] = useState('');
  const [description, setDescription] = useState('');
  const [duration, setDuration] = useState('');
  const [bestTime, setBestTime] = useState('');
  const [imageUrls, setImageUrls] = useState<string[]>([CAMP_ASSETS.heroElephants]);
  const [verifiedByManagement, setVerifiedByManagement] = useState(false);
  const [published, setPublished] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const galleryByExperienceId = useMemo(() => {
    const map = new Map<string, GalleryItem[]>();
    for (const item of gallery) {
      if (
        item.id.startsWith('default-') ||
        !item.storagePath ||
        !item.storagePath.startsWith('experience:')
      ) {
        continue;
      }
      const expId = item.storagePath.slice('experience:'.length);
      const list = map.get(expId) || [];
      list.push(item);
      map.set(expId, list);
    }
    map.forEach((list) => list.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)));
    return map;
  }, [gallery]);

  const reset = () => {
    setEditingId(null);
    setTitle('');
    setCategory(EXPERIENCE_CATEGORIES[0]);
    setSummary('');
    setDescription('');
    setDuration('');
    setBestTime('');
    setImageUrls([CAMP_ASSETS.heroElephants]);
    setVerifiedByManagement(false);
    setPublished(true);
    setError(null);
  };

  const loadForEdit = (item: ExperienceItem) => {
    setEditingId(item.id);
    setTitle(item.title);
    setCategory(item.category);
    setSummary(item.summary || '');
    setDescription(item.description);
    setDuration(item.duration || '');
    setBestTime(item.bestTime || '');
    const linkedUrls = (galleryByExperienceId.get(item.id) || []).map((g) => g.url);
    const combined = mergeUniquePhotoUrls(
      item.imageUrl ? [item.imageUrl] : [],
      linkedUrls
    );
    setImageUrls(combined.length > 0 ? combined : [CAMP_ASSETS.heroElephants]);
    setVerifiedByManagement(item.verifiedByManagement);
    setPublished(item.published);
    setError(null);
  };

  const addExperiencePhotoUrls = (urlsToAdd: string[]) => {
    const validUrls: string[] = [];
    for (const rawUrl of urlsToAdd) {
      const check = validateMediaUrl(rawUrl, 'image');
      if (!check.valid) {
        setError(check.error || 'Experience photographs must be valid HTTPS image URLs.');
        return;
      }
      validUrls.push(check.normalizedUrl);
    }
    setError(null);
    setImageUrls((prev) => mergeUniquePhotoUrls(prev, validUrls, 20));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (title.trim().length < 2 || description.trim().length < 10) {
      setError('Activity title and a description of at least 10 characters are required.');
      return;
    }

    const validatedImageUrls: string[] = [];
    for (const rawUrl of imageUrls) {
      const check = validateMediaUrl(rawUrl, 'image');
      if (!check.valid) {
        setError(check.error || 'Every experience photograph must be a valid HTTPS image URL.');
        return;
      }
      validatedImageUrls.push(check.normalizedUrl);
    }

    const existingItem = editingId ? experiences.find((ex) => ex.id === editingId) : undefined;
    const primaryUrl = validatedImageUrls[0] || '';
    const extraUrls = validatedImageUrls.slice(1);

    setSaving(true);
    try {
      const savedId = await saveExperience(
        {
          title,
          category,
          summary,
          description,
          duration,
          bestTime,
          imageUrl: primaryUrl,
          verifiedByManagement,
          published,
          sortOrder: existingItem?.sortOrder ?? experiences.length + 1,
        },
        editingId || undefined
      );

      if (canManageMedia) {
        const storageTag = getExperienceStorageTag(savedId);
        const existingLinked = galleryByExperienceId.get(savedId) || [];
        const existingByUrl = new Map<string, GalleryItem>();
        for (const g of existingLinked) {
          existingByUrl.set(g.url, g);
        }

        const extraUrlSet = new Set(extraUrls);
        for (const stale of existingLinked) {
          if (!extraUrlSet.has(stale.url)) {
            await deleteGalleryItem(stale.id);
          }
        }

        for (let idx = 0; idx < extraUrls.length; idx += 1) {
          const extraUrl = extraUrls[idx];
          const existingDoc = existingByUrl.get(extraUrl);
          await saveGalleryItem(
            {
              title: `${title.trim().slice(0, 110)} — Photo ${idx + 2}`,
              caption: summary || '',
              altText: `${title.trim()} in Amboseli`,
              targetSection: 'experiences',
              category: 'Safari Experiences',
              mediaType: 'image',
              url: extraUrl,
              storagePath: storageTag,
              aspectRatio: 'landscape',
              floatingFeatured: false,
              published,
              sortOrder: idx + 1,
            },
            existingDoc?.id
          );
        }
      }

      reset();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save safari experience.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteExperience = async (item: ExperienceItem) => {
    if (canManageMedia) {
      const linked = galleryByExperienceId.get(item.id) || [];
      for (const g of linked) {
        await deleteGalleryItem(g.id);
      }
    }
    await deleteExperience(item.id);
  };

  const toggleVerified = async (item: ExperienceItem) => {
    await saveExperience(
      { ...item, verifiedByManagement: !item.verifiedByManagement },
      item.id
    );
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      <form
        onSubmit={handleSubmit}
        className="lg:col-span-5 bg-white border border-[#1D201D]/12 p-6 space-y-4"
      >
        <div className="flex items-center justify-between pb-3 border-b border-[#1D201D]/10">
          <h3 className="font-serif text-2xl text-[#1B3328]">
            {editingId ? 'Edit Experience' : 'Add Safari Experience'}
          </h3>
          {editingId && (
            <button
              type="button"
              onClick={reset}
              className="text-xs text-[#6C523B] underline cursor-pointer"
            >
              Cancel
            </button>
          )}
        </div>

        {error && (
          <div className="p-3 bg-red-50 border border-red-200 text-red-900 text-xs">{error}</div>
        )}

        <div>
          <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
            Activity Title *
          </label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., Dawn Amboseli Game Drive"
            className="w-full px-3.5 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
          />
        </div>

        <div>
          <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
            Category
          </label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full px-3.5 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
          >
            {EXPERIENCE_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
              Duration
            </label>
            <input
              type="text"
              value={duration}
              onChange={(e) => setDuration(e.target.value)}
              placeholder="e.g., 3 – 4 hours"
              className="w-full px-3.5 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
              Best Time
            </label>
            <input
              type="text"
              value={bestTime}
              onChange={(e) => setBestTime(e.target.value)}
              placeholder="e.g., Sunrise / Dusk"
              className="w-full px-3.5 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
            Description *
          </label>
          <textarea
            rows={3}
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full px-3.5 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
          />
        </div>

        <div className="space-y-3">
          <MediaUploader
            folder="experiences"
            acceptedKinds="image"
            multiple
            hideCurrentUrlPreview
            label={`Experience Photographs (${imageUrls.length})`}
            helperText="Upload multiple photographs for this safari experience, set a cover image, or enhance individual shots."
            canUpload={canManageContent}
            onMediaReady={(meta) => addExperiencePhotoUrls([meta.url])}
            onBatchComplete={(items) => addExperiencePhotoUrls(items.map((i) => i.url))}
          />

          <MultiPhotoListEditor
            title="Experience Gallery"
            imageUrls={imageUrls}
            folder="experiences"
            canEdit={canManageContent}
            coverLabel="Primary"
            emptyMessage="Add one or more photographs for this safari experience."
            onChange={setImageUrls}
          />
        </div>

        <div className="space-y-2 pt-1 text-xs">
          <label className="flex items-center gap-2 font-medium text-[#1B3328]">
            <input
              type="checkbox"
              checked={verifiedByManagement}
              onChange={(e) => setVerifiedByManagement(e.target.checked)}
            />
            <span>Confirmed as Offered by Camp Management</span>
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={published}
              onChange={(e) => setPublished(e.target.checked)}
            />
            <span>Published</span>
          </label>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="w-full min-h-[44px] py-3 bg-[#1B3328] text-[#F6F3EC] text-xs tracking-[0.16em] uppercase hover:bg-[#11211A] disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2"
        >
          <Plus className="w-4 h-4" />
          <span>
            {saving
              ? 'Saving...'
              : editingId
              ? 'Update Experience'
              : 'Save Experience'}
          </span>
        </button>
      </form>

      <div className="lg:col-span-7 space-y-4">
        {experiences.length === 0 ? (
          <div className="bg-white border border-[#1D201D]/12 p-10 text-center">
            <p className="font-serif text-2xl text-[#1B3328] mb-2">
              No safari experiences added yet
            </p>
            <p className="text-sm text-[#1D201D]/65">
              Only activities marked as confirmed by management will appear as offered on the
              public Experiences page.
            </p>
          </div>
        ) : (
          experiences.map((item) => {
            const linkedCount = (galleryByExperienceId.get(item.id) || []).length;
            const totalPhotoCount = (item.imageUrl ? 1 : 0) + linkedCount;
            return (
              <div
                key={item.id}
                className="bg-white border border-[#1D201D]/12 p-4 flex flex-col sm:flex-row gap-4 items-start"
              >
                <div className="w-full sm:w-32 h-24 overflow-hidden bg-[#E8E1D3] shrink-0 relative">
                  <SafeImage
                    src={item.imageUrl || CAMP_ASSETS.heroElephants}
                    alt={item.title}
                    className="w-full h-full object-cover"
                  />
                  {totalPhotoCount > 1 && (
                    <span className="absolute bottom-1 right-1 px-1.5 py-0.5 bg-[#11211A]/80 text-[#F6F3EC] text-[10px] font-mono tabular-nums">
                      {totalPhotoCount} photos
                    </span>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-xs text-[#6C523B] mb-1">
                    <span>{item.category}</span>
                    <span aria-hidden="true" className="mx-1.5">
                      ·
                    </span>
                    <span className={item.verifiedByManagement ? 'text-[#1B3328] font-medium' : ''}>
                      {item.verifiedByManagement ? 'Management Confirmed' : 'Unconfirmed Draft'}
                    </span>
                  </div>
                  <h4 className="font-serif text-xl text-[#1B3328] truncate">{item.title}</h4>
                  <p className="text-xs text-[#1D201D]/70 line-clamp-2 mt-1">{item.description}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => toggleVerified(item)}
                    className={`px-3 py-2 border text-xs uppercase tracking-wider cursor-pointer flex items-center gap-1.5 ${
                      item.verifiedByManagement
                        ? 'border-[#1B3328] bg-[#1B3328] text-[#F6F3EC]'
                        : 'border-[#1D201D]/15 text-[#1D201D]/75'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{item.verifiedByManagement ? 'Confirmed' : 'Confirm'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => loadForEdit(item)}
                    className="px-3 py-2 border border-[#1D201D]/15 text-xs uppercase tracking-wider cursor-pointer"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteExperience(item)}
                    aria-label="Delete experience"
                    className="p-2 text-red-700 hover:bg-red-50 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
