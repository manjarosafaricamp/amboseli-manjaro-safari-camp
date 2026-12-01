import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Archive, Check, Eye, EyeOff, Plus, Trash2 } from 'lucide-react';
import { useCampData } from '../../contexts/CampDataContext';
import { validateOptionalMediaUrl } from '../../lib/mediaUrls';
import { sanitizeHttpsLink } from '../../lib/reviewsImport';
import { CommunityPost, CommunityPostStatus } from '../../types/cms';
import { MediaUploader } from '../../components/MediaUploader';
import { SafeImage } from '../../components/SafeImage';

export const AdminCommunityTab: React.FC = () => {
  const {
    communityPosts,
    saveCommunityPost,
    deleteCommunityPost,
    canManageContent,
    setPreviewMode,
  } = useCampData();

  const navigate = useNavigate();

  const sortedPosts = useMemo(
    () =>
      [...communityPosts].sort((a, b) => {
        const ordDiff = (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
        if (ordDiff !== 0) return ordDiff;
        return (b.publishedDate || '').localeCompare(a.publishedDate || '');
      }),
    [communityPosts]
  );

  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [publishedDate, setPublishedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [imageAltText, setImageAltText] = useState('');
  const [caption, setCaption] = useState('');
  const [externalLinkUrl, setExternalLinkUrl] = useState('');
  const [externalLinkLabel, setExternalLinkLabel] = useState('');
  const [sortOrder, setSortOrder] = useState<number>(sortedPosts.length + 1);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setPublishedDate(new Date().toISOString().slice(0, 10));
    setDescription('');
    setImageUrl('');
    setImageAltText('');
    setCaption('');
    setExternalLinkUrl('');
    setExternalLinkLabel('');
    setSortOrder(sortedPosts.length + 1);
    setError(null);
  };

  const loadForEdit = (post: CommunityPost) => {
    setEditingId(post.id);
    setTitle(post.title);
    setPublishedDate(post.publishedDate || new Date().toISOString().slice(0, 10));
    setDescription(post.description || '');
    setImageUrl(post.imageUrl || '');
    setImageAltText(post.imageAltText || '');
    setCaption(post.caption || '');
    setExternalLinkUrl(post.externalLinkUrl || '');
    setExternalLinkLabel(post.externalLinkLabel || '');
    setSortOrder(post.sortOrder ?? 1);
    setError(null);
    setNotice(null);
  };

  const handleSaveWithStatus = async (targetStatus: CommunityPostStatus) => {
    setError(null);
    setNotice(null);

    if (title.trim().length < 2) {
      setError('Please enter a story or initiative title (at least 2 characters).');
      return;
    }
    if (description.trim().length < 10) {
      setError('Please enter the community story description (at least 10 characters).');
      return;
    }
    const imgCheck = validateOptionalMediaUrl(imageUrl, 'image');
    if (!imgCheck.valid) {
      setError(imgCheck.error || 'Community photograph must be a valid HTTPS image URL.');
      return;
    }
    if (externalLinkUrl.trim() && !sanitizeHttpsLink(externalLinkUrl)) {
      setError('External link URL must start with https://.');
      return;
    }

    setSaving(true);
    try {
      const savedId = await saveCommunityPost(
        {
          title: title.trim(),
          description: description.trim(),
          imageUrl: imgCheck.normalizedUrl,
          imageAltText: imageAltText.trim(),
          caption: caption.trim(),
          publishedDate: publishedDate.trim() || new Date().toISOString().slice(0, 10),
          externalLinkUrl: externalLinkUrl.trim(),
          externalLinkLabel: externalLinkLabel.trim(),
          status: targetStatus,
          sortOrder: Number.isFinite(Number(sortOrder)) ? Number(sortOrder) : 1,
        },
        editingId || undefined
      );

      setNotice(
        targetStatus === 'published'
          ? `Published "${title.trim()}" live to Our Community.`
          : targetStatus === 'draft'
          ? `Saved "${title.trim()}" as a draft.`
          : `Saved "${title.trim()}" (${targetStatus}).`
      );
      if (!editingId) {
        setEditingId(savedId);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save community story.');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickStatusChange = async (
    post: CommunityPost,
    nextStatus: CommunityPostStatus
  ) => {
    setError(null);
    setNotice(null);
    setSaving(true);
    try {
      await saveCommunityPost(
        {
          title: post.title,
          description: post.description,
          imageUrl: post.imageUrl || '',
          imageAltText: post.imageAltText || '',
          caption: post.caption || '',
          publishedDate: post.publishedDate,
          externalLinkUrl: post.externalLinkUrl || '',
          externalLinkLabel: post.externalLinkLabel || '',
          status: nextStatus,
          sortOrder: post.sortOrder ?? 1,
        },
        post.id
      );
      setNotice(`"${post.title}" marked as ${nextStatus}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update community story status.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async (post: CommunityPost) => {
    setError(null);
    setNotice(null);
    setSaving(true);
    try {
      await deleteCommunityPost(post.id);
      if (editingId === post.id) resetForm();
      setConfirmDeleteId(null);
      setNotice(`Deleted "${post.title}" from Our Community.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete community story.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="bg-white border border-[#1D201D]/12 p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="max-w-2xl">
          <p className="text-xs tracking-[0.2em] uppercase text-[#6C523B]">Our Community</p>
          <h2 className="font-serif text-2xl text-[#1B3328] mt-1">
            Community Stories, People &amp; Amboseli Initiatives
          </h2>
          <p className="text-xs text-[#1D201D]/75 leading-relaxed mt-1">
            Publish genuine stories, conservation collaborations, and local partnerships. Only
            stories with status &ldquo;Published&rdquo; appear on the homepage and on{' '}
            <code>/community</code>.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setPreviewMode(true);
            navigate('/community');
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2 border border-[#1B3328]/35 text-[#1B3328] text-xs uppercase tracking-wider hover:bg-[#EFEAE0] cursor-pointer"
        >
          <Eye className="w-3.5 h-3.5" />
          <span>Preview /community Page</span>
        </button>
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

      {/* Existing Community Stories */}
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <h3 className="font-serif text-2xl text-[#1B3328]">
            Community Stories ({sortedPosts.length})
          </h3>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs tracking-[0.14em] uppercase text-[#6C523B] hover:underline cursor-pointer"
            >
              + Create New Story Instead
            </button>
          )}
        </div>

        {sortedPosts.length === 0 ? (
          <div className="bg-white border border-[#1D201D]/12 p-10 text-center">
            <p className="font-serif text-xl text-[#1B3328] mb-1">No community stories yet</p>
            <p className="text-xs text-[#1D201D]/65">
              Use the editor below to publish authentic Amboseli community stories and photographs.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {sortedPosts.map((post) => (
              <div
                key={post.id}
                className={`bg-white border p-5 flex gap-4 ${
                  post.published ? 'border-[#1D201D]/12' : 'border-[#1D201D]/10 opacity-80'
                }`}
              >
                <div className="w-24 h-24 shrink-0 bg-[#EFEAE0] overflow-hidden border border-[#1D201D]/10 flex items-center justify-center">
                  {post.imageUrl ? (
                    <SafeImage
                      src={post.imageUrl}
                      alt={post.imageAltText || post.title}
                      fallbackTitle={post.title}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-[10px] tracking-[0.14em] uppercase text-[#6C523B] text-center px-2">
                      No Photo
                    </span>
                  )}
                </div>

                <div className="flex-1 min-w-0 flex flex-col justify-between">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="font-serif text-lg text-[#1B3328] leading-snug">
                        {post.title}
                      </h4>
                      <span
                        className={`text-[10px] uppercase tracking-wider px-2 py-0.5 shrink-0 ${
                          post.status === 'published'
                            ? 'bg-[#1B3328]/10 text-[#1B3328]'
                            : 'bg-[#1D201D]/10 text-[#1D201D]/70'
                        }`}
                      >
                        {post.status}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#6C523B] mt-0.5 tabular-nums">
                      {post.publishedDate} · Order {post.sortOrder ?? 1}
                    </p>
                    <p className="text-xs text-[#1D201D]/75 mt-1.5 line-clamp-2">
                      {post.description}
                    </p>
                  </div>

                  <div className="pt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#1D201D]/10 mt-3">
                    <div className="flex flex-wrap items-center gap-3">
                      {post.status !== 'published' ? (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void handleQuickStatusChange(post, 'published')}
                          className="inline-flex items-center gap-1 text-xs text-[#1B3328] font-medium hover:underline cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Publish</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void handleQuickStatusChange(post, 'hidden')}
                          className="inline-flex items-center gap-1 text-xs text-[#6C523B] hover:text-[#1B3328] cursor-pointer"
                        >
                          <EyeOff className="w-3.5 h-3.5" />
                          <span>Hide</span>
                        </button>
                      )}
                      {post.status !== 'archived' && (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void handleQuickStatusChange(post, 'archived')}
                          className="inline-flex items-center gap-1 text-xs text-[#6C523B] hover:text-[#1B3328] cursor-pointer"
                        >
                          <Archive className="w-3.5 h-3.5" />
                          <span>Archive</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => loadForEdit(post)}
                        className="text-xs text-[#1B3328] font-semibold hover:underline cursor-pointer"
                      >
                        Edit
                      </button>
                    </div>

                    {confirmDeleteId === post.id ? (
                      <div className="flex items-center gap-2 text-[11px]">
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void handleConfirmDelete(post)}
                          className="text-red-700 font-semibold hover:underline cursor-pointer"
                        >
                          Confirm Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="text-[#6C523B] hover:underline cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => setConfirmDeleteId(post.id)}
                        aria-label={`Delete ${post.title}`}
                        className="text-red-700 hover:text-red-900 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add / Edit Form */}
      <div className="bg-white border border-[#1D201D]/12 p-6 md:p-8 space-y-6">
        <div className="flex items-center justify-between gap-4 pb-3 border-b border-[#1D201D]/10">
          <h3 className="font-serif text-2xl text-[#1B3328] flex items-center gap-2">
            <Plus className="w-5 h-5" />
            <span>{editingId ? `Edit Community Story: ${title}` : 'Add Community Story'}</span>
          </h3>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs tracking-[0.14em] uppercase text-[#6C523B] hover:underline cursor-pointer"
            >
              Start New Story
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-5">
          <div className="md:col-span-2">
            <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
              Story / Initiative Title *
            </label>
            <input
              type="text"
              maxLength={160}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Maasai Cultural Visits & Artisan Collective"
              className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
              Story Date *
            </label>
            <input
              type="date"
              value={publishedDate}
              onChange={(e) => setPublishedDate(e.target.value)}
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
              max={1000}
              value={sortOrder}
              onChange={(e) => setSortOrder(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm tabular-nums"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
            Story Description *
          </label>
          <textarea
            rows={5}
            maxLength={5000}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Share authentic details about this Amboseli community story, partner, or local activity..."
            className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          <MediaUploader
            folder="content"
            acceptedKinds="image"
            label="Story Photograph (Optional)"
            helperText="Upload a real photograph from camp or choose from your uploaded media library."
            currentUrl={imageUrl}
            currentMediaType="image"
            canUpload={canManageContent}
            multiple={false}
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
                maxLength={240}
                value={imageAltText}
                onChange={(e) => setImageAltText(e.target.value)}
                placeholder="Describe what appears in the photograph"
                className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                Optional Photo Caption
              </label>
              <input
                type="text"
                maxLength={400}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Caption shown beneath the story photograph"
                className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                  Optional External Link (https://)
                </label>
                <input
                  type="url"
                  value={externalLinkUrl}
                  onChange={(e) => setExternalLinkUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                  Link Button Label
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={externalLinkLabel}
                  onChange={(e) => setExternalLinkLabel(e.target.value)}
                  placeholder="Read Partner Report"
                  className="w-full px-3 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-xs"
                />
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3 pt-4 border-t border-[#1D201D]/10">
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSaveWithStatus('draft')}
            className="px-5 py-2.5 border border-[#1B3328] text-[#1B3328] text-xs tracking-[0.14em] uppercase hover:bg-[#EFEAE0] disabled:opacity-50 cursor-pointer"
          >
            {saving ? 'Saving...' : 'Save Draft'}
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSaveWithStatus('published')}
            className="px-6 py-2.5 bg-[#1B3328] text-[#F6F3EC] text-xs tracking-[0.16em] uppercase hover:bg-[#11211A] disabled:opacity-50 cursor-pointer"
          >
            {saving ? 'Saving...' : 'Publish Live'}
          </button>
        </div>
      </div>
    </div>
  );
};
