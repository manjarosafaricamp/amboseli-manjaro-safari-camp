import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { useCampData } from '../../contexts/CampDataContext';
import { CmsSectionActions } from '../../components/CmsSectionActions';
import {
  FooterContent,
  NavLinkItem,
  NavigationContent,
  PageCopyContent,
  SiteContentSectionKey,
} from '../../types/cms';

type ChromeSubTab = 'navigation' | 'footer' | 'pageCopy';

export const AdminSiteChromeTab: React.FC = () => {
  const {
    liveSections,
    draftSections,
    saveSiteDraft,
    publishSiteDraft,
  } = useCampData();

  const [subTab, setSubTab] = useState<ChromeSubTab>('navigation');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const effectiveNavSource = draftSections.navigation ?? liveSections.navigation;
  const effectiveFooterSource = draftSections.footer ?? liveSections.footer;
  const effectivePageCopySource = draftSections.pageCopy ?? liveSections.pageCopy;

  const [navDraft, setNavDraft] = useState<NavigationContent>(effectiveNavSource);
  const [footerDraft, setFooterDraft] = useState<FooterContent>(effectiveFooterSource);
  const [pageCopyDraft, setPageCopyDraft] = useState<PageCopyContent>(effectivePageCopySource);

  useEffect(() => {
    setNavDraft(draftSections.navigation ?? liveSections.navigation);
  }, [draftSections.navigation, liveSections.navigation]);

  useEffect(() => {
    setFooterDraft(draftSections.footer ?? liveSections.footer);
  }, [draftSections.footer, liveSections.footer]);

  useEffect(() => {
    setPageCopyDraft(draftSections.pageCopy ?? liveSections.pageCopy);
  }, [draftSections.pageCopy, liveSections.pageCopy]);

  const validateLinksList = (links: NavLinkItem[], listName: string): string | null => {
    for (let i = 0; i < links.length; i += 1) {
      const link = links[i];
      if (!link.label.trim()) {
        return `${listName} item #${i + 1} needs a link label.`;
      }
      if (!link.to.trim().startsWith('/') && !link.to.trim().startsWith('https://')) {
        return `${listName} item #${i + 1} destination must start with "/" (e.g., /about) or "https://".`;
      }
    }
    return null;
  };

  const persistSection = async (
    key: Extract<SiteContentSectionKey, 'navigation' | 'footer' | 'pageCopy'>,
    mode: 'draft' | 'publish'
  ): Promise<boolean> => {
    setError(null);
    setNotice(null);

    let payload: Record<string, unknown>;
    if (key === 'navigation') {
      if (!navDraft.brandWordmark.trim()) {
        setError('Brand Wordmark cannot be empty.');
        return false;
      }
      const err = validateLinksList(navDraft.links, 'Navigation Links');
      if (err) {
        setError(err);
        return false;
      }
      payload = navDraft as unknown as Record<string, unknown>;
    } else if (key === 'footer') {
      if (!footerDraft.brandTitle.trim()) {
        setError('Footer Brand Title cannot be empty.');
        return false;
      }
      const expErr = validateLinksList(footerDraft.exploreLinks, 'Footer Explore Links');
      if (expErr) {
        setError(expErr);
        return false;
      }
      const botErr = validateLinksList(footerDraft.bottomLinks, 'Footer Bottom Links');
      if (botErr) {
        setError(botErr);
        return false;
      }
      payload = footerDraft as unknown as Record<string, unknown>;
    } else {
      payload = pageCopyDraft as unknown as Record<string, unknown>;
    }

    setSaving(true);
    try {
      if (mode === 'draft') {
        await saveSiteDraft(key, payload);
        setNotice(
          `Saved "${key}" changes as a staff-only draft. Use Preview Changes to review across the website before publishing.`
        );
      } else {
        await publishSiteDraft(key, payload);
        setNotice(`Published "${key}" changes live to the public website.`);
      }
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save website settings.');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const renderLinksEditor = (
    title: string,
    links: NavLinkItem[],
    onChange: (next: NavLinkItem[]) => void,
    maxItems = 8
  ) => (
    <div className="space-y-3 pt-2">
      <div className="flex items-center justify-between gap-4">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-[#1B3328]">
          {title} ({links.length}/{maxItems})
        </h4>
        <button
          type="button"
          disabled={links.length >= maxItems}
          onClick={() => onChange([...links, { label: 'New Link', to: '/' }])}
          className="inline-flex items-center gap-1 px-3 py-1.5 border border-[#1B3328]/30 text-[11px] uppercase tracking-wider text-[#1B3328] disabled:opacity-40 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Link</span>
        </button>
      </div>

      <div className="space-y-2.5">
        {links.map((item, idx) => (
          <div
            key={`${title}-${idx}`}
            className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center bg-[#F6F3EC] p-3 border border-[#1D201D]/10"
          >
            <div className="md:col-span-5">
              <input
                type="text"
                maxLength={60}
                value={item.label}
                onChange={(e) => {
                  const next = [...links];
                  next[idx] = { ...item, label: e.target.value };
                  onChange(next);
                }}
                placeholder="Menu label"
                className="w-full px-3 py-2 bg-white border border-[#1D201D]/15 text-sm"
              />
            </div>
            <div className="md:col-span-5">
              <input
                type="text"
                maxLength={200}
                value={item.to}
                onChange={(e) => {
                  const next = [...links];
                  next[idx] = { ...item, to: e.target.value };
                  onChange(next);
                }}
                placeholder="/about"
                className="w-full px-3 py-2 bg-white border border-[#1D201D]/15 text-sm font-mono"
              />
            </div>
            <div className="md:col-span-2 flex items-center justify-end gap-1.5">
              <button
                type="button"
                disabled={idx === 0}
                onClick={() => {
                  const next = [...links];
                  [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                  onChange(next);
                }}
                aria-label="Move link up"
                className="p-1.5 bg-white border border-[#1D201D]/15 disabled:opacity-35 cursor-pointer"
              >
                <ArrowUp className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={idx === links.length - 1}
                onClick={() => {
                  const next = [...links];
                  [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]];
                  onChange(next);
                }}
                aria-label="Move link down"
                className="p-1.5 bg-white border border-[#1D201D]/15 disabled:opacity-35 cursor-pointer"
              >
                <ArrowDown className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={links.length <= 1}
                onClick={() => onChange(links.filter((_, i) => i !== idx))}
                aria-label="Remove link"
                className="p-1.5 text-red-700 hover:bg-red-50 disabled:opacity-35 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2 border-b border-[#1D201D]/12 pb-4">
        {[
          { id: 'navigation', label: 'Top Navigation Menu' },
          { id: 'footer', label: 'Footer & Links' },
          { id: 'pageCopy', label: 'Page Headers & Section Titles' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              setSubTab(tab.id as ChromeSubTab);
              setError(null);
              setNotice(null);
            }}
            className={`px-4 py-2 text-xs tracking-[0.12em] uppercase cursor-pointer transition-colors ${
              subTab === tab.id
                ? 'bg-[#1B3328] text-[#F6F3EC]'
                : 'bg-white border border-[#1D201D]/12 text-[#1D201D]/75 hover:text-[#1B3328]'
            }`}
          >
            {tab.label}
          </button>
        ))}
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

      {/* Navigation Editor */}
      {subTab === 'navigation' && (
        <div className="bg-white border border-[#1D201D]/12 p-6 md:p-8 space-y-6">
          <div>
            <h3 className="font-serif text-2xl text-[#1B3328]">Top Navigation Menu</h3>
            <p className="text-xs text-[#6C523B] mt-1">
              Customize the header wordmark, navigation items, order, and primary action button.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                Header Brand Wordmark
              </label>
              <input
                type="text"
                value={navDraft.brandWordmark}
                onChange={(e) => setNavDraft({ ...navDraft, brandWordmark: e.target.value })}
                className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                Primary CTA Label
              </label>
              <input
                type="text"
                value={navDraft.ctaLabel}
                onChange={(e) => setNavDraft({ ...navDraft, ctaLabel: e.target.value })}
                className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                Primary CTA Route
              </label>
              <input
                type="text"
                value={navDraft.ctaTo}
                onChange={(e) => setNavDraft({ ...navDraft, ctaTo: e.target.value })}
                className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm font-mono"
              />
            </div>
          </div>

          {renderLinksEditor(
            'Navigation Bar Links',
            navDraft.links,
            (next) => setNavDraft({ ...navDraft, links: next }),
            8
          )}

          <CmsSectionActions
            sectionKeys={['navigation']}
            previewPath="/"
            saving={saving}
            onSaveDraft={() => persistSection('navigation', 'draft')}
            onPublishLive={() => persistSection('navigation', 'publish')}
            onAfterDiscard={() => {
              setNavDraft(liveSections.navigation);
              setNotice('Discarded navigation draft and restored published state.');
            }}
          />
        </div>
      )}

      {/* Footer Editor */}
      {subTab === 'footer' && (
        <div className="bg-white border border-[#1D201D]/12 p-6 md:p-8 space-y-6">
          <div>
            <h3 className="font-serif text-2xl text-[#1B3328]">Footer Branding &amp; Links</h3>
            <p className="text-xs text-[#6C523B] mt-1">
              Edit footer brand details, Manjaro Wildlife Eco Camp secondary identity, explore links, and copyright notice.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                Primary Brand Title
              </label>
              <input
                type="text"
                value={footerDraft.brandTitle}
                onChange={(e) => setFooterDraft({ ...footerDraft, brandTitle: e.target.value })}
                className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                Brand Subtitle
              </label>
              <input
                type="text"
                value={footerDraft.brandSubtitle}
                onChange={(e) => setFooterDraft({ ...footerDraft, brandSubtitle: e.target.value })}
                className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                Secondary Brand Identity
              </label>
              <input
                type="text"
                value={footerDraft.secondaryBrand}
                onChange={(e) =>
                  setFooterDraft({ ...footerDraft, secondaryBrand: e.target.value })
                }
                className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                Explore Column Heading
              </label>
              <input
                type="text"
                value={footerDraft.exploreHeading}
                onChange={(e) =>
                  setFooterDraft({ ...footerDraft, exploreHeading: e.target.value })
                }
                className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                Enquiries Column Heading
              </label>
              <input
                type="text"
                value={footerDraft.enquiriesHeading}
                onChange={(e) =>
                  setFooterDraft({ ...footerDraft, enquiriesHeading: e.target.value })
                }
                className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                Copyright Notice
              </label>
              <input
                type="text"
                value={footerDraft.copyrightNotice}
                onChange={(e) =>
                  setFooterDraft({ ...footerDraft, copyrightNotice: e.target.value })
                }
                className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>
          </div>

          {renderLinksEditor(
            'Explore Links',
            footerDraft.exploreLinks,
            (next) => setFooterDraft({ ...footerDraft, exploreLinks: next }),
            8
          )}

          {renderLinksEditor(
            'Bottom Utility Links',
            footerDraft.bottomLinks,
            (next) => setFooterDraft({ ...footerDraft, bottomLinks: next }),
            4
          )}

          <CmsSectionActions
            sectionKeys={['footer']}
            previewPath="/"
            saving={saving}
            onSaveDraft={() => persistSection('footer', 'draft')}
            onPublishLive={() => persistSection('footer', 'publish')}
            onAfterDiscard={() => {
              setFooterDraft(liveSections.footer);
              setNotice('Discarded footer draft and restored published state.');
            }}
          />
        </div>
      )}

      {/* Page Headers & Home Section Headings */}
      {subTab === 'pageCopy' && (
        <div className="bg-white border border-[#1D201D]/12 p-6 md:p-8 space-y-8">
          <div>
            <h3 className="font-serif text-2xl text-[#1B3328]">
              Page Headers &amp; Homepage Section Headings
            </h3>
            <p className="text-xs text-[#6C523B] mt-1">
              Edit all shared headings, subheadings, empty-state copy, and calls to action across Home, Accommodation, and Gallery pages.
            </p>
          </div>

          {/* Homepage Blocks */}
          <div className="space-y-4">
            <h4 className="font-serif text-xl text-[#1B3328] border-b border-[#1D201D]/10 pb-2">
              Homepage Sections (Accommodation, Gallery, Location &amp; Final CTA)
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                  Accommodation Block Eyebrow
                </label>
                <input
                  type="text"
                  value={pageCopyDraft.homeAccommodationEyebrow}
                  onChange={(e) =>
                    setPageCopyDraft({ ...pageCopyDraft, homeAccommodationEyebrow: e.target.value })
                  }
                  className="w-full px-3 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                  Accommodation Block Heading
                </label>
                <input
                  type="text"
                  value={pageCopyDraft.homeAccommodationHeading}
                  onChange={(e) =>
                    setPageCopyDraft({ ...pageCopyDraft, homeAccommodationHeading: e.target.value })
                  }
                  className="w-full px-3 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                  Gallery Block Eyebrow
                </label>
                <input
                  type="text"
                  value={pageCopyDraft.homeGalleryEyebrow}
                  onChange={(e) =>
                    setPageCopyDraft({ ...pageCopyDraft, homeGalleryEyebrow: e.target.value })
                  }
                  className="w-full px-3 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                  Gallery Block Heading
                </label>
                <input
                  type="text"
                  value={pageCopyDraft.homeGalleryHeading}
                  onChange={(e) =>
                    setPageCopyDraft({ ...pageCopyDraft, homeGalleryHeading: e.target.value })
                  }
                  className="w-full px-3 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                  Location Block Eyebrow
                </label>
                <input
                  type="text"
                  value={pageCopyDraft.homeLocationEyebrow}
                  onChange={(e) =>
                    setPageCopyDraft({ ...pageCopyDraft, homeLocationEyebrow: e.target.value })
                  }
                  className="w-full px-3 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                  Location Block Heading
                </label>
                <input
                  type="text"
                  value={pageCopyDraft.homeLocationHeading}
                  onChange={(e) =>
                    setPageCopyDraft({ ...pageCopyDraft, homeLocationHeading: e.target.value })
                  }
                  className="w-full px-3 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                  Bottom CTA Eyebrow
                </label>
                <input
                  type="text"
                  value={pageCopyDraft.homeCtaEyebrow}
                  onChange={(e) =>
                    setPageCopyDraft({ ...pageCopyDraft, homeCtaEyebrow: e.target.value })
                  }
                  className="w-full px-3 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                  Bottom CTA Heading
                </label>
                <input
                  type="text"
                  value={pageCopyDraft.homeCtaHeading}
                  onChange={(e) =>
                    setPageCopyDraft({ ...pageCopyDraft, homeCtaHeading: e.target.value })
                  }
                  className="w-full px-3 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                  Bottom CTA Body Copy
                </label>
                <textarea
                  rows={2}
                  value={pageCopyDraft.homeCtaBody}
                  onChange={(e) =>
                    setPageCopyDraft({ ...pageCopyDraft, homeCtaBody: e.target.value })
                  }
                  className="w-full px-3 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                  Bottom CTA Button Label
                </label>
                <input
                  type="text"
                  value={pageCopyDraft.homeCtaButtonLabel}
                  onChange={(e) =>
                    setPageCopyDraft({ ...pageCopyDraft, homeCtaButtonLabel: e.target.value })
                  }
                  className="w-full px-3 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
                />
              </div>
            </div>
          </div>

          {/* Accommodation & Gallery Page Headers */}
          <div className="space-y-4">
            <h4 className="font-serif text-xl text-[#1B3328] border-b border-[#1D201D]/10 pb-2">
              Accommodation &amp; Gallery Page Headers
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                  Accommodation Page Eyebrow
                </label>
                <input
                  type="text"
                  value={pageCopyDraft.accommodationEyebrow}
                  onChange={(e) =>
                    setPageCopyDraft({ ...pageCopyDraft, accommodationEyebrow: e.target.value })
                  }
                  className="w-full px-3 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                  Accommodation Page Headline
                </label>
                <input
                  type="text"
                  value={pageCopyDraft.accommodationHeadline}
                  onChange={(e) =>
                    setPageCopyDraft({ ...pageCopyDraft, accommodationHeadline: e.target.value })
                  }
                  className="w-full px-3 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                  Accommodation Page Intro
                </label>
                <textarea
                  rows={2}
                  value={pageCopyDraft.accommodationIntro}
                  onChange={(e) =>
                    setPageCopyDraft({ ...pageCopyDraft, accommodationIntro: e.target.value })
                  }
                  className="w-full px-3 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                  Gallery Page Eyebrow
                </label>
                <input
                  type="text"
                  value={pageCopyDraft.galleryEyebrow}
                  onChange={(e) =>
                    setPageCopyDraft({ ...pageCopyDraft, galleryEyebrow: e.target.value })
                  }
                  className="w-full px-3 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                  Gallery Page Headline
                </label>
                <input
                  type="text"
                  value={pageCopyDraft.galleryHeadline}
                  onChange={(e) =>
                    setPageCopyDraft({ ...pageCopyDraft, galleryHeadline: e.target.value })
                  }
                  className="w-full px-3 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                  Gallery Page Intro
                </label>
                <textarea
                  rows={2}
                  value={pageCopyDraft.galleryIntro}
                  onChange={(e) =>
                    setPageCopyDraft({ ...pageCopyDraft, galleryIntro: e.target.value })
                  }
                  className="w-full px-3 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
                />
              </div>
            </div>
          </div>

          <CmsSectionActions
            sectionKeys={['pageCopy']}
            previewPath="/"
            saving={saving}
            onSaveDraft={() => persistSection('pageCopy', 'draft')}
            onPublishLive={() => persistSection('pageCopy', 'publish')}
            onAfterDiscard={() => {
              setPageCopyDraft(liveSections.pageCopy);
              setNotice('Discarded page header draft and restored published state.');
            }}
          />
        </div>
      )}
    </div>
  );
};
