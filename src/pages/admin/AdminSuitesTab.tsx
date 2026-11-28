import React, { useState } from 'react';
import { Eye, EyeOff, Plus, Trash2 } from 'lucide-react';
import { useCampData } from '../../contexts/CampDataContext';
import { CAMP_ASSETS } from '../../lib/defaults';
import { mergeUniquePhotoUrls } from '../../lib/imageUpload';
import { validateMediaUrl } from '../../lib/mediaUrls';
import { AccommodationItem } from '../../types/cms';
import { SafeImage } from '../../components/SafeImage';
import { MediaUploader } from '../../components/MediaUploader';
import { MultiPhotoListEditor } from '../../components/MultiPhotoListEditor';

const MAX_SUITE_PHOTOS = 12;

export const AdminSuitesTab: React.FC = () => {
  const {
    accommodations,
    saveAccommodation,
    deleteAccommodation,
    canManageContent,
  } = useCampData();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [description, setDescription] = useState('');
  const [capacityAdults, setCapacityAdults] = useState(2);
  const [capacityChildren, setCapacityChildren] = useState(0);
  const [priceDisplay, setPriceDisplay] = useState('');
  const [currency, setCurrency] = useState('USD');
  const [facilitiesText, setFacilitiesText] = useState('');
  const [amenitiesText, setAmenitiesText] = useState('');
  const [imageUrls, setImageUrls] = useState<string[]>([CAMP_ASSETS.luxuryTent]);
  const [featured, setFeatured] = useState(true);
  const [published, setPublished] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setSubtitle('');
    setDescription('');
    setCapacityAdults(2);
    setCapacityChildren(0);
    setPriceDisplay('');
    setCurrency('USD');
    setFacilitiesText('');
    setAmenitiesText('');
    setImageUrls([CAMP_ASSETS.luxuryTent]);
    setFeatured(true);
    setPublished(true);
    setError(null);
  };

  const loadForEdit = (item: AccommodationItem) => {
    setEditingId(item.id);
    setName(item.name);
    setSubtitle(item.subtitle || '');
    setDescription(item.description);
    setCapacityAdults(item.capacityAdults);
    setCapacityChildren(item.capacityChildren);
    setPriceDisplay(item.priceDisplay || '');
    setCurrency(item.currency || 'USD');
    setFacilitiesText(item.facilities.join(', '));
    setAmenitiesText(item.amenities.join(', '));
    setImageUrls(item.imageUrls?.length ? item.imageUrls : [CAMP_ASSETS.luxuryTent]);
    setFeatured(item.featured);
    setPublished(item.published);
    setError(null);
  };

  const addSuitePhotoUrls = (urlsToAdd: string[]) => {
    const validUrls: string[] = [];
    for (const rawUrl of urlsToAdd) {
      const check = validateMediaUrl(rawUrl, 'image');
      if (!check.valid) {
        setError(check.error || 'Please provide valid HTTPS suite image URLs.');
        return;
      }
      validUrls.push(check.normalizedUrl);
    }
    setError(null);
    setImageUrls((prev) => mergeUniquePhotoUrls(prev, validUrls, MAX_SUITE_PHOTOS));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (name.trim().length < 2 || description.trim().length < 10) {
      setError('Suite name and a description of at least 10 characters are required.');
      return;
    }

    const validatedImageUrls: string[] = [];
    for (const rawUrl of imageUrls.slice(0, MAX_SUITE_PHOTOS)) {
      const check = validateMediaUrl(rawUrl, 'image');
      if (!check.valid) {
        setError(check.error || 'Every suite photograph must be a valid HTTPS image URL.');
        return;
      }
      validatedImageUrls.push(check.normalizedUrl);
    }

    const existingItem = editingId ? accommodations.find((a) => a.id === editingId) : undefined;

    setSaving(true);
    try {
      await saveAccommodation(
        {
          name,
          subtitle,
          description,
          capacityAdults,
          capacityChildren,
          priceDisplay,
          currency,
          facilities: facilitiesText
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          amenities: amenitiesText
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          imageUrls: validatedImageUrls,
          featured,
          published,
          sortOrder: existingItem?.sortOrder ?? accommodations.length + 1,
        },
        editingId || undefined
      );

      resetForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save accommodation.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSuite = async (item: AccommodationItem) => {
    await deleteAccommodation(item.id);
  };

  const togglePublish = async (item: AccommodationItem) => {
    await saveAccommodation({ ...item, published: !item.published }, item.id);
  };

  const remainingSlots = Math.max(0, MAX_SUITE_PHOTOS - imageUrls.length);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* Editor Form */}
      <form
        onSubmit={handleSubmit}
        className="lg:col-span-5 bg-white border border-[#1D201D]/12 p-6 space-y-4"
      >
        <div className="flex items-center justify-between pb-3 border-b border-[#1D201D]/10">
          <h3 className="font-serif text-2xl text-[#1B3328]">
            {editingId ? 'Edit Suite' : 'Add Accommodation Suite'}
          </h3>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs text-[#6C523B] underline cursor-pointer"
            >
              Cancel Edit
            </button>
          )}
        </div>

        {error && (
          <div className="p-3 bg-red-50 border border-red-200 text-red-900 text-xs">{error}</div>
        )}

        <div>
          <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
            Accommodation Name *
          </label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Official suite or tent title"
            className="w-full px-3.5 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
          />
        </div>

        <div>
          <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
            Subtitle
          </label>
          <input
            type="text"
            value={subtitle}
            onChange={(e) => setSubtitle(e.target.value)}
            placeholder="e.g., Kilimanjaro View Tented Residence"
            className="w-full px-3.5 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
          />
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

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
              Max Adults
            </label>
            <input
              type="number"
              min={1}
              max={20}
              value={capacityAdults}
              onChange={(e) => setCapacityAdults(Number(e.target.value))}
              className="w-full px-3.5 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
              Max Children
            </label>
            <input
              type="number"
              min={0}
              max={20}
              value={capacityChildren}
              onChange={(e) => setCapacityChildren(Number(e.target.value))}
              className="w-full px-3.5 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm tabular-nums"
            />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-4">
          <div className="col-span-2">
            <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
              Official Price / Rate Display
            </label>
            <input
              type="text"
              value={priceDisplay}
              onChange={(e) => setPriceDisplay(e.target.value)}
              placeholder="e.g., $950 / night or Upon Enquiry"
              className="w-full px-3.5 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
              Currency
            </label>
            <input
              type="text"
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="w-full px-3.5 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
            Facilities (comma-separated)
          </label>
          <input
            type="text"
            value={facilitiesText}
            onChange={(e) => setFacilitiesText(e.target.value)}
            placeholder="Private Plunge Pool, Viewing Deck, En-suite Bath"
            className="w-full px-3.5 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
          />
        </div>

        <div>
          <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
            Amenities (comma-separated)
          </label>
          <input
            type="text"
            value={amenitiesText}
            onChange={(e) => setAmenitiesText(e.target.value)}
            placeholder="Solar Power, Organic Linen, Butler Service"
            className="w-full px-3.5 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
          />
        </div>

        {/* Multi-Photo Upload & Suite Gallery Strip */}
        <div className="space-y-3">
          <MediaUploader
            folder="accommodation"
            acceptedKinds="image"
            multiple
            maxBatchItems={remainingSlots}
            hideCurrentUrlPreview
            label={`Suite Gallery Photographs (${imageUrls.length} / ${MAX_SUITE_PHOTOS})`}
            helperText="Select multiple photos for this room (bedroom, bathroom, sitting area, veranda, exterior view) in one upload."
            canUpload={canManageContent && remainingSlots > 0}
            onMediaReady={(meta) => addSuitePhotoUrls([meta.url])}
            onBatchComplete={(items) => addSuitePhotoUrls(items.map((item) => item.url))}
          />

          <MultiPhotoListEditor
            title="Room Photograph Collection"
            imageUrls={imageUrls}
            folder="accommodation"
            canEdit={canManageContent}
            coverLabel="Room Cover"
            emptyMessage="Upload or select up to 12 photographs for this accommodation suite."
            onChange={setImageUrls}
          />
        </div>

        <div className="flex flex-wrap gap-5 pt-1 text-xs">
          <label className="inline-flex items-center gap-2">
            <input
              type="checkbox"
              checked={published}
              onChange={(e) => setPublished(e.target.checked)}
            />
            <span>Published on Website</span>
          </label>
          <label className="inline-flex items-center gap-2">
            <input
              type="checkbox"
              checked={featured}
              onChange={(e) => setFeatured(e.target.checked)}
            />
            <span>Feature on Homepage</span>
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
              ? 'Update Suite'
              : 'Create Suite'}
          </span>
        </button>
      </form>

      {/* Suite List */}
      <div className="lg:col-span-7 space-y-4">
        {accommodations.length === 0 ? (
          <div className="bg-white border border-[#1D201D]/12 p-10 text-center">
            <p className="font-serif text-2xl text-[#1B3328] mb-2">
              No accommodation suites created yet
            </p>
            <p className="text-sm text-[#1D201D]/65">
              Use the form on the left to add and publish verified tented suites, room photo
              galleries, capacities, facilities, and rates.
            </p>
          </div>
        ) : (
          accommodations.map((item) => (
            <div
              key={item.id}
              className="bg-white border border-[#1D201D]/12 p-4 flex flex-col sm:flex-row gap-4 items-start"
            >
              <div className="w-full sm:w-36 h-24 overflow-hidden bg-[#E8E1D3] shrink-0 relative">
                <SafeImage
                  src={item.imageUrls?.[0] || CAMP_ASSETS.luxuryTent}
                  alt={item.name}
                  className="w-full h-full object-cover"
                />
                {(item.imageUrls?.length || 0) > 1 && (
                  <span className="absolute bottom-1 right-1 px-1.5 py-0.5 bg-[#11211A]/80 text-[#F6F3EC] text-[10px] font-mono tabular-nums">
                    {item.imageUrls.length} photos
                  </span>
                )}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 text-xs text-[#6C523B] mb-1 tabular-nums">
                  <span>{item.published ? 'Published' : 'Draft'}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {item.capacityAdults}A / {item.capacityChildren}C
                  </span>
                  {item.priceDisplay && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{item.priceDisplay}</span>
                    </>
                  )}
                </div>
                <h4 className="font-serif text-xl text-[#1B3328] truncate">{item.name}</h4>
                <p className="text-xs text-[#1D201D]/70 line-clamp-2 mt-1">{item.description}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => togglePublish(item)}
                  title={item.published ? 'Unpublish' : 'Publish'}
                  className="p-2 border border-[#1D201D]/15 hover:border-[#1B3328] cursor-pointer"
                >
                  {item.published ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => loadForEdit(item)}
                  className="px-3 py-2 border border-[#1D201D]/15 text-xs uppercase tracking-wider hover:border-[#1B3328] cursor-pointer"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => void handleDeleteSuite(item)}
                  aria-label="Delete suite"
                  className="p-2 text-red-700 hover:bg-red-50 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
