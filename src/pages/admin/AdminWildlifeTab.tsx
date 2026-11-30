import React, { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Eye, EyeOff, Plus, Trash2 } from 'lucide-react';
import { useCampData } from '../../contexts/CampDataContext';
import { validateOptionalMediaUrl } from '../../lib/mediaUrls';
import { WildlifeItem } from '../../types/cms';
import { MediaUploader } from '../../components/MediaUploader';
import { SafeImage } from '../../components/SafeImage';

export const AdminWildlifeTab: React.FC = () => {
  const {
    wildlife,
    hasDbWildlife,
    saveWildlifeItem,
    deleteWildlifeItem,
    canManageContent,
  } = useCampData();

  const sortedWildlife = useMemo(
    () => [...wildlife].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
    [wildlife]
  );

  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [altText, setAltText] = useState('');
  const [caption, setCaption] = useState('');
  const [published, setPublished] = useState(true);
  const [sortOrder, setSortOrder] = useState<number>(sortedWildlife.length + 1);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setDescription('');
    setImageUrl('');
    setAltText('');
    setCaption('');
    setPublished(true);
    setSortOrder(sortedWildlife.length + 1);
    setError(null);
  };

  const loadForEdit = (item: WildlifeItem) => {
    setEditingId(item.id);
    setName(item.name);
    setDescription(item.description || '');
    setImageUrl(item.imageUrl || '');
    setAltText(item.altText || '');
    setCaption(item.caption || '');
    setPublished(item.published);
    setSortOrder(item.sortOrder ?? 1);
    setError(null);
    setNotice(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (name.trim().length < 2) {
      setError('Please enter a species or animal name (at least 2 characters).');
      return;
    }

    const imgCheck = validateOptionalMediaUrl(imageUrl, 'image');
    if (!imgCheck.valid) {
      setError(imgCheck.error || 'Photograph URL must be a valid HTTPS image URL.');
      return;
    }

    setSaving(true);
    try {
      await saveWildlifeItem(
        {
          name: name.trim(),
          description: description.trim(),
          imageUrl: imgCheck.normalizedUrl,
          altText: altText.trim(),
          caption: caption.trim(),
          published,
          sortOrder: Number.isFinite(Number(sortOrder)) ? Number(sortOrder) : 1,
        },
        editingId || undefined
      );
      setNotice(
        editingId
          ? `Updated "${name.trim()}" in camp wildlife sightings.`
          : `Added "${name.trim()}" to camp wildlife sightings.`
      );
      resetForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save wildlife item.');
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublished = async (item: WildlifeItem) => {
    setError(null);
    setNotice(null);
    setSaving(true);
    try {
      await saveWildlifeItem(
        {
          name: item.name,
          description: item.description || '',
          imageUrl: item.imageUrl || '',
          altText: item.altText || '',
          caption: item.caption || '',
          published: !item.published,
          sortOrder: item.sortOrder ?? 1,
        },
        item.id
      );
      setNotice(
        !item.published
          ? `"${item.name}" is now visible on the website.`
          : `"${item.name}" is hidden from the public website.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to toggle wildlife visibility.');
    } finally {
      setSaving(false);
    }
  };

  const handleMove = async (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= sortedWildlife.length) return;
    const current = sortedWildlife[index];
    const swapWith = sortedWildlife[targetIndex];
    setError(null);
    setNotice(null);
    setSaving(true);
    try {
      await saveWildlifeItem(
        {
          name: current.name,
          description: current.description || '',
          imageUrl: current.imageUrl || '',
          altText: current.altText || '',
          caption: current.caption || '',
          published: current.published,
          sortOrder: targetIndex + 1,
        },
        current.id
      );
      await saveWildlifeItem(
        {
          name: swapWith.name,
          description: swapWith.description || '',
          imageUrl: swapWith.imageUrl || '',
          altText: swapWith.altText || '',
          caption: swapWith.caption || '',
          published: swapWith.published,
          sortOrder: index + 1,
        },
        swapWith.id
      );
      setNotice(`Updated display order for "${current.name}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reorder wildlife sightings.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (item: WildlifeItem) => {
    setError(null);
    setNotice(null);
    setSaving(true);
    try {
      await deleteWildlifeItem(item.id);
      if (editingId === item.id) {
        resetForm();
      }
      setNotice(`Removed "${item.name}" from camp wildlife sightings.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to remove wildlife item.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="bg-white border border-[#1D201D]/12 p-6 space-y-2">
        <p className="text-xs tracking-[0.2em] uppercase text-[#6C523B]">
          Wildlife Around The Camp
        </p>
        <h2 className="font-serif text-2xl text-[#1B3328]">
          Special Camp Wildlife Sightings Manager
        </h2>
        <p className="text-xs text-[#1D201D]/75 leading-relaxed">
          Manage individual species displayed in the homepage &ldquo;Why Stay at Amboseli Manjaro&rdquo; wildlife block and on the &ldquo;Our Camp&rdquo; page. You can add new sightings, upload real camp photographs, rename descriptions, hide entries, reorder, or delete any species.
        </p>
        {!hasDbWildlife && (
          <p className="text-xs text-[#6C523B] bg-[#F6F3EC] border border-[#1D201D]/10 px-3 py-2">
            Showing the 5 starter species (Slender mongoose, Genet, Serval, African wildcat, African barn owl). Your first edit, addition, or toggle automatically saves the list to your database.
          </p>
        )}
      </div>

      {error && (
        <div role="alert" className="p-3.5 bg-red-50 border border-red-200 text-xs font-medium text-red-900">
          {error}
        </div>
      )}

      {notice && (
        <div role="status" className="p-3.5 bg-[#1B3328]/10 border border-[#1B3328]/25 text-xs font-medium text-[#1B3328]">
          {notice}
        </div>
      )}

      {/* Existing Species List */}
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <h3 className="font-serif text-2xl text-[#1B3328]">
            Wildlife List ({sortedWildlife.length})
          </h3>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs tracking-[0.14em] uppercase text-[#6C523B] hover:underline cursor-pointer"
            >
              + Add Another Animal Instead
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {sortedWildlife.map((item, idx) => (
            <div
              key={item.id}
              className={`bg-white border p-5 flex gap-4 ${
                item.published ? 'border-[#1D201D]/12' : 'border-[#1D201D]/10 opacity-75'
              }`}
            >
              <div className="w-24 h-24 shrink-0 bg-[#EFEAE0] overflow-hidden border border-[#1D201D]/10 flex items-center justify-center">
                {item.imageUrl ? (
                  <SafeImage
                    src={item.imageUrl}
                    alt={item.altText || item.name}
                    fallbackTitle={item.name}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-[10px] tracking-[0.14em] uppercase text-[#6C523B] text-center px-2">
                    No Photo Yet
                  </span>
                )}
              </div>

              <div className="flex-1 min-w-0 flex flex-col justify-between">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="font-serif text-lg text-[#1B3328] leading-snug">
                      {idx + 1}. {item.name}
                    </h4>
                    <span
                      className={`text-[10px] uppercase tracking-wider px-2 py-0.5 shrink-0 ${
                        item.published
                          ? 'bg-[#1B3328]/10 text-[#1B3328]'
                          : 'bg-[#1D201D]/10 text-[#1D201D]/70'
                      }`}
                    >
                      {item.published ? 'Visible' : 'Hidden'}
                    </span>
                  </div>
                  {item.description && (
                    <p className="text-xs text-[#1D201D]/75 mt-1 line-clamp-2">
                      {item.description}
                    </p>
                  )}
                </div>

                <div className="pt-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={saving || idx === 0}
                      onClick={() => void handleMove(idx, -1)}
                      aria-label={`Move ${item.name} up`}
                      className="p-1.5 border border-[#1D201D]/15 text-[#1B3328] disabled:opacity-35 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={saving || idx === sortedWildlife.length - 1}
                      onClick={() => void handleMove(idx, 1)}
                      aria-label={`Move ${item.name} down`}
                      className="p-1.5 border border-[#1D201D]/15 text-[#1B3328] disabled:opacity-35 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleTogglePublished(item)}
                      className="inline-flex items-center gap-1 text-xs text-[#6C523B] hover:text-[#1B3328] cursor-pointer"
                    >
                      {item.published ? (
                        <>
                          <EyeOff className="w-3.5 h-3.5" />
                          <span>Hide</span>
                        </>
                      ) : (
                        <>
                          <Eye className="w-3.5 h-3.5" />
                          <span>Show</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => loadForEdit(item)}
                      className="text-xs text-[#1B3328] font-semibold hover:underline cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleDelete(item)}
                      aria-label={`Delete ${item.name}`}
                      className="text-red-700 hover:text-red-900 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Add / Edit Wildlife Form */}
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-[#1D201D]/12 p-6 md:p-8 space-y-6"
      >
        <div className="flex items-center justify-between gap-4 pb-3 border-b border-[#1D201D]/10">
          <h3 className="font-serif text-2xl text-[#1B3328] flex items-center gap-2">
            <Plus className="w-5 h-5" />
            <span>{editingId ? `Edit Wildlife: ${name}` : 'Add Wildlife Sighting'}</span>
          </h3>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs tracking-[0.14em] uppercase text-[#6C523B] hover:underline cursor-pointer"
            >
              Cancel Editing
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="md:col-span-2">
            <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
              Animal / Species Name *
            </label>
            <input
              type="text"
              required
              maxLength={120}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Slender mongoose (black-tailed mongoose)"
              className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
              Display Order
            </label>
            <input
              type="number"
              min={1}
              max={100}
              value={sortOrder}
              onChange={(e) => setSortOrder(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm tabular-nums"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
            Short Sighting Description
          </label>
          <textarea
            rows={2}
            maxLength={400}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Brief note about when or where guests spot this animal around camp..."
            className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          <MediaUploader
            folder="content"
            acceptedKinds="image"
            label="Optional Real Camp Sighting Photograph"
            helperText="Upload a real photograph from camp or choose from your uploaded media library. Leave blank for clean typography-only display."
            currentUrl={imageUrl}
            currentMediaType="image"
            canUpload={canManageContent}
            onMediaReady={(meta) => setImageUrl(meta.url)}
            onExternalUrlChange={(nextUrl) => setImageUrl(nextUrl)}
            onRemove={() => setImageUrl('')}
          />

          <div className="space-y-4">
            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                Photo Alt Text (Accessibility &amp; SEO)
              </label>
              <input
                type="text"
                maxLength={180}
                value={altText}
                onChange={(e) => setAltText(e.target.value)}
                placeholder="Descriptive alt text for the wildlife photograph"
                className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                Optional Photo Caption
              </label>
              <input
                type="text"
                maxLength={180}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="e.g., Spotted near the evening viewing deck"
                className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-[#1D201D] pt-1">
              <input
                type="checkbox"
                checked={published}
                onChange={(e) => setPublished(e.target.checked)}
              />
              <span>Visible on Public Website</span>
            </label>
          </div>
        </div>

        <div className="flex justify-end gap-3 pt-2">
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="px-5 py-2.5 border border-[#1D201D]/20 text-xs tracking-[0.14em] uppercase cursor-pointer"
            >
              Reset
            </button>
          )}
          <button
            type="submit"
            disabled={saving}
            className="px-6 py-2.5 bg-[#1B3328] text-[#F6F3EC] text-xs tracking-[0.16em] uppercase hover:bg-[#11211A] disabled:opacity-50 cursor-pointer"
          >
            {saving
              ? 'Saving...'
              : editingId
              ? 'Save Wildlife Changes'
              : 'Add Wildlife Sighting'}
          </button>
        </div>
      </form>
    </div>
  );
};
