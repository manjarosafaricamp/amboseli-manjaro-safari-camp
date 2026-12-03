import React, { useState } from 'react';
import { Check, ExternalLink, Eye, EyeOff, Globe2, Plus, Trash2 } from 'lucide-react';
import { useCampData } from '../../contexts/CampDataContext';
import { TravelPartnerItem } from '../../types/cms';

function extractHostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./i, '');
  } catch {
    return url;
  }
}

export const AdminPartnersTab: React.FC = () => {
  const {
    travelPartners,
    fetchPartnerWebsiteMetadata,
    saveTravelPartner,
    deleteTravelPartner,
  } = useCampData();

  const [websiteUrl, setWebsiteUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [editingNameId, setEditingNameId] = useState<string | null>(null);
  const [editingNameValue, setEditingNameValue] = useState('');
  const [rowBusyId, setRowBusyId] = useState<string | null>(null);

  const handleAddPartner = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const trimmed = websiteUrl.trim();
    if (!trimmed) {
      setError('Enter the partner website URL (for example: https://example-safaris.com).');
      return;
    }

    setSaving(true);
    try {
      const meta = await fetchPartnerWebsiteMetadata(trimmed);
      await saveTravelPartner({
        companyName: meta.companyName,
        websiteUrl: meta.websiteUrl,
        logoUrl: meta.logoUrl,
        previewImageUrl: meta.previewImageUrl,
        fetchStatus: meta.fetchStatus,
        published: true,
        sortOrder: travelPartners.length + 1,
      });

      setWebsiteUrl('');
      if (meta.fetchStatus === 'fallback') {
        setNotice(
          `Added "${meta.companyName}". ${meta.warning || 'Website metadata could not be fetched directly, so domain details were used as fallback — you can rename this partner below anytime.'}`
        );
      } else {
        setNotice(`Added "${meta.companyName}" from ${extractHostname(meta.websiteUrl)}.`);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to add travel partner right now.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublish = async (partner: TravelPartnerItem) => {
    setError(null);
    setNotice(null);
    setRowBusyId(partner.id);
    try {
      await saveTravelPartner(
        {
          companyName: partner.companyName,
          websiteUrl: partner.websiteUrl,
          logoUrl: partner.logoUrl,
          previewImageUrl: partner.previewImageUrl,
          fetchStatus: partner.fetchStatus,
          published: !partner.published,
          sortOrder: partner.sortOrder,
        },
        partner.id
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update partner status.');
    } finally {
      setRowBusyId(null);
    }
  };

  const handleSaveRename = async (partner: TravelPartnerItem) => {
    setError(null);
    setNotice(null);
    const nextName = editingNameValue.trim();
    if (nextName.length < 2) {
      setError('Company name must be at least 2 characters.');
      return;
    }
    setRowBusyId(partner.id);
    try {
      await saveTravelPartner(
        {
          companyName: nextName,
          websiteUrl: partner.websiteUrl,
          logoUrl: partner.logoUrl,
          previewImageUrl: partner.previewImageUrl,
          fetchStatus: partner.fetchStatus,
          published: partner.published,
          sortOrder: partner.sortOrder,
        },
        partner.id
      );
      setEditingNameId(null);
      setEditingNameValue('');
      setNotice(`Updated partner name to "${nextName}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to rename partner.');
    } finally {
      setRowBusyId(null);
    }
  };

  const handleDelete = async (partner: TravelPartnerItem) => {
    setError(null);
    setNotice(null);
    setRowBusyId(partner.id);
    try {
      await deleteTravelPartner(partner.id);
      setNotice(`Removed "${partner.companyName}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to remove partner.');
    } finally {
      setRowBusyId(null);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h2 className="font-serif text-3xl text-[#1B3328]">Trusted Travel Partners</h2>
        <p className="text-xs text-[#6C523B] mt-1">
          Paste a tour operator or travel partner website URL below and save. Company name,
          website emblem, and preview image are fetched automatically when available.
        </p>
      </div>

      {/* Single Simple URL Input Form */}
      <form
        onSubmit={handleAddPartner}
        className="bg-white border border-[#1D201D]/12 p-6 md:p-8 space-y-4 max-w-3xl"
      >
        <label
          htmlFor="partner-website-url"
          className="block text-xs font-semibold uppercase tracking-[0.16em] text-[#6C523B]"
        >
          Partner Website URL *
        </label>
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            id="partner-website-url"
            type="text"
            required
            value={websiteUrl}
            onChange={(e) => setWebsiteUrl(e.target.value)}
            placeholder="https://example-safari-partner.com"
            className="flex-1 px-4 py-3 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm focus:outline-none focus:border-[#1B3328]"
          />
          <button
            type="submit"
            disabled={saving}
            className="px-7 py-3 bg-[#1B3328] text-[#F6F3EC] text-xs font-semibold tracking-[0.18em] uppercase hover:bg-[#11211A] disabled:opacity-50 cursor-pointer inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>{saving ? 'Fetching & Saving...' : 'Save Partner'}</span>
          </button>
        </div>

        {error && (
          <div role="alert" className="p-3.5 bg-red-50 border border-red-200 text-xs text-red-900">
            {error}
          </div>
        )}
        {notice && (
          <div
            role="status"
            className="p-3.5 bg-[#1B3328]/10 border border-[#1B3328]/25 text-xs text-[#1B3328]"
          >
            {notice}
          </div>
        )}
      </form>

      {/* Saved Partners List */}
      <div className="space-y-4">
        <h3 className="font-serif text-2xl text-[#1B3328]">
          Saved Travel Partners ({travelPartners.length})
        </h3>

        {travelPartners.length === 0 ? (
          <div className="bg-white border border-[#1D201D]/12 p-8 text-center">
            <p className="font-serif text-2xl text-[#1B3328] mb-1">No travel partners added yet</p>
            <p className="text-sm text-[#1D201D]/70">
              Enter a partner&apos;s website URL above to publish them under Our Trusted Travel
              Partners.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {travelPartners.map((partner) => {
              const isEditingName = editingNameId === partner.id;
              const busy = rowBusyId === partner.id;
              const visualSrc = partner.logoUrl || partner.previewImageUrl;

              return (
                <article
                  key={partner.id}
                  className="bg-white border border-[#1D201D]/12 p-5 flex flex-col justify-between gap-4"
                >
                  <div className="flex items-start gap-4">
                    <div className="w-16 h-16 bg-[#F6F3EC] border border-[#1D201D]/10 flex items-center justify-center shrink-0 overflow-hidden p-1.5">
                      {visualSrc ? (
                        <img
                          src={visualSrc}
                          alt={partner.companyName}
                          referrerPolicy="no-referrer"
                          className="max-w-full max-h-full object-contain"
                        />
                      ) : (
                        <Globe2 className="w-6 h-6 text-[#6C523B]" aria-hidden="true" />
                      )}
                    </div>

                    <div className="flex-1 min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2 text-[11px] uppercase tracking-wider text-[#6C523B]">
                        <span>{partner.published ? 'Published' : 'Hidden'}</span>
                        <span aria-hidden="true">·</span>
                        <span>{extractHostname(partner.websiteUrl)}</span>
                      </div>

                      {isEditingName ? (
                        <div className="flex items-center gap-2 pt-1">
                          <input
                            type="text"
                            value={editingNameValue}
                            onChange={(e) => setEditingNameValue(e.target.value)}
                            className="flex-1 px-2.5 py-1.5 bg-[#F6F3EC] border border-[#1D201D]/20 text-sm"
                          />
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleSaveRename(partner)}
                            className="px-3 py-1.5 bg-[#1B3328] text-[#F6F3EC] text-xs uppercase tracking-wider cursor-pointer inline-flex items-center gap-1"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Save</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingNameId(null);
                              setEditingNameValue('');
                            }}
                            className="px-2.5 py-1.5 border border-[#1D201D]/20 text-xs cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <h4 className="font-serif text-2xl text-[#1B3328] truncate">
                          {partner.companyName}
                        </h4>
                      )}

                      <a
                        href={partner.websiteUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs text-[#6C523B] hover:text-[#1B3328] underline truncate max-w-full"
                      >
                        <span className="truncate">{partner.websiteUrl}</span>
                        <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                      </a>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[#1D201D]/10 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {!isEditingName && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            setEditingNameId(partner.id);
                            setEditingNameValue(partner.companyName);
                          }}
                          className="px-3 py-1.5 border border-[#1D201D]/20 text-xs uppercase tracking-wider hover:border-[#1B3328] cursor-pointer"
                        >
                          Rename
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleTogglePublish(partner)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#1D201D]/20 text-xs uppercase tracking-wider hover:border-[#1B3328] cursor-pointer"
                      >
                        {partner.published ? (
                          <>
                            <EyeOff className="w-3.5 h-3.5" />
                            <span>Hide</span>
                          </>
                        ) : (
                          <>
                            <Eye className="w-3.5 h-3.5" />
                            <span>Publish</span>
                          </>
                        )}
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleDelete(partner)}
                      aria-label={`Remove ${partner.companyName}`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs uppercase tracking-wider text-red-700 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Remove</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
