import React, { useEffect, useState } from 'react';
import { useCampData } from '../../contexts/CampDataContext';
import { HeroImageSelector } from '../../components/HeroImageSelector';
import { MediaUploader } from '../../components/MediaUploader';
import { MultiPhotoListEditor } from '../../components/MultiPhotoListEditor';
import { mergeUniquePhotoUrls } from '../../lib/imageUpload';
import { validateOptionalMediaUrl } from '../../lib/mediaUrls';
import {
  AboutContent,
  ContactContent,
  DiningContent,
  HeroContent,
  LocationContent,
  VALIDATION_LIMITS,
  WelcomeContent,
} from '../../types/cms';

type ContentSubTab = 'hero' | 'about' | 'dining' | 'location' | 'contact';

export const AdminContentTab: React.FC = () => {
  const {
    hero,
    welcome,
    about,
    dining,
    location,
    contact,
    canManageContent,
    saveSiteSection,
  } = useCampData();

  const [subTab, setSubTab] = useState<ContentSubTab>('hero');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [heroDraft, setHeroDraft] = useState<HeroContent>(hero);
  const [welcomeDraft, setWelcomeDraft] = useState<WelcomeContent>(welcome);
  const [aboutDraft, setAboutDraft] = useState<AboutContent>(about);
  const [diningDraft, setDiningDraft] = useState<DiningContent>(dining);
  const [locationDraft, setLocationDraft] = useState<LocationContent>(location);
  const [contactDraft, setContactDraft] = useState<ContactContent>(contact);

  useEffect(() => setHeroDraft(hero), [hero]);
  useEffect(() => setWelcomeDraft(welcome), [welcome]);
  useEffect(() => setAboutDraft(about), [about]);
  useEffect(() => setDiningDraft(dining), [dining]);
  useEffect(() => setLocationDraft(location), [location]);
  useEffect(() => setContactDraft(contact), [contact]);

  const handleQuickPublishHero = async () => {
    setError(null);
    setNotice(null);

    const videoCheck = validateOptionalMediaUrl(heroDraft.videoUrl, 'video');
    if (!videoCheck.valid) {
      setError(videoCheck.error || 'Invalid hero background video URL.');
      return;
    }
    const fallbackCheck = validateOptionalMediaUrl(heroDraft.fallbackImageUrl, 'image');
    if (!fallbackCheck.valid) {
      setError(fallbackCheck.error || 'Invalid hero photograph URL.');
      return;
    }
    const secondaryCheck = validateOptionalMediaUrl(heroDraft.secondaryImageUrl, 'image');
    if (!secondaryCheck.valid) {
      setError(secondaryCheck.error || 'Invalid secondary hero photograph URL.');
      return;
    }

    setSaving(true);
    try {
      await saveSiteSection(
        'hero',
        {
          ...heroDraft,
          videoUrl: videoCheck.normalizedUrl,
          fallbackImageUrl: fallbackCheck.normalizedUrl,
          secondaryImageUrl: secondaryCheck.normalizedUrl,
        } as unknown as Record<string, unknown>,
        true
      );
      setNotice('Homepage hero photograph, focal framing, and headlines published live.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to publish homepage hero.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveHeroWelcome = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const videoCheck = validateOptionalMediaUrl(heroDraft.videoUrl, 'video');
    if (!videoCheck.valid) {
      setError(videoCheck.error || 'Invalid hero background video URL.');
      return;
    }
    const fallbackCheck = validateOptionalMediaUrl(heroDraft.fallbackImageUrl, 'image');
    if (!fallbackCheck.valid) {
      setError(fallbackCheck.error || 'Invalid hero primary fallback photograph URL.');
      return;
    }
    const secondaryCheck = validateOptionalMediaUrl(heroDraft.secondaryImageUrl, 'image');
    if (!secondaryCheck.valid) {
      setError(secondaryCheck.error || 'Invalid hero secondary photograph URL.');
      return;
    }
    const welcomeImgCheck = validateOptionalMediaUrl(welcomeDraft.imageUrl, 'image');
    if (!welcomeImgCheck.valid) {
      setError(welcomeImgCheck.error || 'Invalid welcome introduction photograph URL.');
      return;
    }

    setSaving(true);
    try {
      await saveSiteSection(
        'hero',
        {
          ...heroDraft,
          videoUrl: videoCheck.normalizedUrl,
          fallbackImageUrl: fallbackCheck.normalizedUrl,
          secondaryImageUrl: secondaryCheck.normalizedUrl,
        } as unknown as Record<string, unknown>,
        true
      );
      await saveSiteSection(
        'welcome',
        {
          ...welcomeDraft,
          imageUrl: welcomeImgCheck.normalizedUrl,
        } as unknown as Record<string, unknown>,
        true
      );
      setNotice('Hero media and welcome introduction published live.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save hero & welcome content.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSection = async <T extends object>(
    key: 'about' | 'dining' | 'location' | 'contact',
    payload: T,
    msg: string
  ) => {
    setError(null);
    setNotice(null);

    let sanitizedPayload: Record<string, unknown> = { ...(payload as Record<string, unknown>) };
    if (key === 'about') {
      const heroCheck = validateOptionalMediaUrl(String(sanitizedPayload.heroImageUrl ?? ''), 'image');
      if (!heroCheck.valid) {
        setError(heroCheck.error || 'Invalid About hero photograph URL.');
        return;
      }
      const edCheck = validateOptionalMediaUrl(String(sanitizedPayload.editorialImageUrl ?? ''), 'image');
      if (!edCheck.valid) {
        setError(edCheck.error || 'Invalid About editorial photograph URL.');
        return;
      }
      sanitizedPayload = {
        ...sanitizedPayload,
        heroImageUrl: heroCheck.normalizedUrl,
        editorialImageUrl: edCheck.normalizedUrl,
      };
    } else if (key === 'dining') {
      const heroCheck = validateOptionalMediaUrl(String(sanitizedPayload.heroImageUrl ?? ''), 'image');
      if (!heroCheck.valid) {
        setError(heroCheck.error || 'Invalid Dining hero photograph URL.');
        return;
      }
      const secCheck = validateOptionalMediaUrl(String(sanitizedPayload.secondaryImageUrl ?? ''), 'image');
      if (!secCheck.valid) {
        setError(secCheck.error || 'Invalid Dining secondary photograph URL.');
        return;
      }
      sanitizedPayload = {
        ...sanitizedPayload,
        heroImageUrl: heroCheck.normalizedUrl,
        secondaryImageUrl: secCheck.normalizedUrl,
      };
    } else if (key === 'contact') {
      const email = String(sanitizedPayload.officialEmail ?? '').trim();
      if (email && !VALIDATION_LIMITS.EMAIL_REGEX.test(email)) {
        setError('Please enter a valid official email address.');
        return;
      }
    } else if (key === 'location') {
      const lat = sanitizedPayload.latitude as number | null | undefined;
      const lng = sanitizedPayload.longitude as number | null | undefined;
      if (lat !== null && lat !== undefined && (typeof lat !== 'number' || lat < -90 || lat > 90)) {
        setError('Latitude must be between -90 and 90.');
        return;
      }
      if (lng !== null && lng !== undefined && (typeof lng !== 'number' || lng < -180 || lng > 180)) {
        setError('Longitude must be between -180 and 180.');
        return;
      }
    }

    setSaving(true);
    try {
      await saveSiteSection(key, sanitizedPayload, true);
      setNotice(msg);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save section content.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2 border-b border-[#1D201D]/12 pb-4">
        {[
          { id: 'hero', label: 'Hero Media & Welcome' },
          { id: 'about', label: 'About Our Camp' },
          { id: 'dining', label: 'Dining' },
          { id: 'location', label: 'Location, Conservancy & Viewpoints' },
          { id: 'contact', label: 'Contact Channels' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              setSubTab(tab.id as ContentSubTab);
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
        <div className="p-3.5 bg-red-50 border border-red-200 text-xs font-medium text-red-900">
          {error}
        </div>
      )}

      {notice && (
        <div className="p-3.5 bg-[#1B3328]/10 border border-[#1B3328]/25 text-xs font-medium text-[#1B3328]">
          {notice}
        </div>
      )}

      {/* Hero & Welcome */}
      {subTab === 'hero' && (
        <form
          onSubmit={handleSaveHeroWelcome}
          className="bg-white border border-[#1D201D]/12 p-6 md:p-8 space-y-6"
        >
          <h3 className="font-serif text-2xl text-[#1B3328]">
            Homepage Cinematic Hero &amp; Welcome
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                Hero Headline
              </label>
              <input
                type="text"
                value={heroDraft.headline}
                onChange={(e) => setHeroDraft({ ...heroDraft, headline: e.target.value })}
                className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                Hero Subheadline
              </label>
              <input
                type="text"
                value={heroDraft.subheadline}
                onChange={(e) => setHeroDraft({ ...heroDraft, subheadline: e.target.value })}
                className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                Brand Tagline
              </label>
              <input
                type="text"
                value={heroDraft.tagline}
                onChange={(e) => setHeroDraft({ ...heroDraft, tagline: e.target.value })}
                className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>
          </div>

          <HeroImageSelector
            heroDraft={heroDraft}
            canManageContent={canManageContent}
            saving={saving}
            onChangeHero={(updater) => setHeroDraft(updater)}
            onQuickPublishHero={handleQuickPublishHero}
          />

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <MediaUploader
              folder="hero"
              acceptedKinds="video"
              label="Optional Homepage Hero Video (Direct MP4 / WebM Upload or URL)"
              helperText="Upload an MP4 or WebM video from your computer, select a saved video, or paste a video link. Your hero photo above serves as the poster and fallback. Clear to restore static hero photos."
              currentUrl={heroDraft.videoUrl}
              currentMediaType="video"
              canUpload={canManageContent}
              onMediaReady={(meta) => setHeroDraft((prev) => ({ ...prev, videoUrl: meta.url }))}
              onExternalUrlChange={(nextUrl) =>
                setHeroDraft((prev) => ({ ...prev, videoUrl: nextUrl }))
              }
              onRemove={() => setHeroDraft((prev) => ({ ...prev, videoUrl: '' }))}
            />

            <div className="space-y-3">
              <MediaUploader
                folder="content"
                acceptedKinds="image"
                multiple
                label="Welcome Introduction Photographs"
                helperText="Select 1 or many camp photographs for the Welcome sanctuary showcase."
                currentUrl={welcomeDraft.imageUrl}
                currentMediaType="image"
                canUpload={canManageContent}
                onMediaReady={(meta) =>
                  setWelcomeDraft((prev) => ({
                    ...prev,
                    imageUrl: meta.url,
                    imageUrls: mergeUniquePhotoUrls([meta.url], prev.imageUrls || [], 20),
                  }))
                }
                onBatchComplete={(items) =>
                  setWelcomeDraft((prev) => {
                    const added = items.map((i) => i.url);
                    const merged = mergeUniquePhotoUrls(
                      [...(prev.imageUrl ? [prev.imageUrl] : []), ...(prev.imageUrls || [])],
                      added,
                      20
                    );
                    return {
                      ...prev,
                      imageUrl: prev.imageUrl || merged[0] || '',
                      imageUrls: merged,
                    };
                  })
                }
                onExternalUrlChange={(nextUrl) =>
                  setWelcomeDraft((prev) => ({ ...prev, imageUrl: nextUrl }))
                }
                onRemove={() =>
                  setWelcomeDraft((prev) => ({
                    ...prev,
                    imageUrl: '',
                    imageUrls: (prev.imageUrls || []).filter((u) => u !== prev.imageUrl),
                  }))
                }
              />

              <MultiPhotoListEditor
                title="Welcome Section Photo Collection"
                imageUrls={mergeUniquePhotoUrls(
                  welcomeDraft.imageUrl ? [welcomeDraft.imageUrl] : [],
                  welcomeDraft.imageUrls || [],
                  20
                )}
                folder="content"
                canEdit={canManageContent}
                coverLabel="Primary"
                emptyMessage="Add photographs for the Homepage Welcome section."
                onChange={(nextUrls) =>
                  setWelcomeDraft((prev) => ({
                    ...prev,
                    imageUrl: nextUrls[0] || '',
                    imageUrls: nextUrls,
                  }))
                }
              />
            </div>
          </div>

          <div className="pt-4 border-t border-[#1D201D]/10 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                  Welcome Title
                </label>
                <input
                  type="text"
                  value={welcomeDraft.title}
                  onChange={(e) => setWelcomeDraft({ ...welcomeDraft, title: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                  Highlight Quote
                </label>
                <input
                  type="text"
                  value={welcomeDraft.highlightQuote}
                  onChange={(e) =>
                    setWelcomeDraft({ ...welcomeDraft, highlightQuote: e.target.value })
                  }
                  className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                Welcome Narrative
              </label>
              <textarea
                rows={3}
                value={welcomeDraft.body}
                onChange={(e) => setWelcomeDraft({ ...welcomeDraft, body: e.target.value })}
                className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] px-6 py-2.5 bg-[#1B3328] text-[#F6F3EC] text-xs tracking-[0.16em] uppercase disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Publishing...' : 'Save & Publish Hero & Welcome'}
            </button>
          </div>
        </form>
      )}

      {/* About Manjaro */}
      {subTab === 'about' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSaveSection(
              'about',
              aboutDraft,
              'About Manjaro content published.'
            );
          }}
          className="bg-white border border-[#1D201D]/12 p-6 md:p-8 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h3 className="font-serif text-2xl text-[#1B3328]">About Our Camp Page</h3>
            <label className="inline-flex items-center gap-2 text-xs text-[#1D201D]">
              <input
                type="checkbox"
                checked={aboutDraft.storyConfigured}
                onChange={(e) =>
                  setAboutDraft({ ...aboutDraft, storyConfigured: e.target.checked })
                }
              />
              <span>Mark Official Story as Verified by Owner</span>
            </label>
          </div>

          <div>
            <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
              Story Headline
            </label>
            <input
              type="text"
              value={aboutDraft.storyTitle}
              onChange={(e) => setAboutDraft({ ...aboutDraft, storyTitle: e.target.value })}
              className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
              The Story of Amboseli Manjaro Safari Camp
            </label>
            <textarea
              rows={4}
              value={aboutDraft.storyBody}
              onChange={(e) => setAboutDraft({ ...aboutDraft, storyBody: e.target.value })}
              className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                Hospitality Philosophy
              </label>
              <textarea
                rows={3}
                value={aboutDraft.philosophyBody}
                onChange={(e) =>
                  setAboutDraft({ ...aboutDraft, philosophyBody: e.target.value })
                }
                className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                Nature &amp; Wildlife Experience
              </label>
              <textarea
                rows={3}
                value={aboutDraft.wildlifeSectionBody}
                onChange={(e) =>
                  setAboutDraft({ ...aboutDraft, wildlifeSectionBody: e.target.value })
                }
                className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
              Why Guests Visit (one point per line)
            </label>
            <textarea
              rows={4}
              value={aboutDraft.whyVisitPoints.join('\n')}
              onChange={(e) =>
                setAboutDraft({
                  ...aboutDraft,
                  whyVisitPoints: e.target.value.split('\n').filter((l) => l.trim().length > 0),
                })
              }
              className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <MediaUploader
              folder="about"
              acceptedKinds="image"
              multiple
              label="About Page Hero Photograph(s)"
              currentUrl={aboutDraft.heroImageUrl}
              currentMediaType="image"
              canUpload={canManageContent}
              onMediaReady={(meta) => setAboutDraft((prev) => ({ ...prev, heroImageUrl: meta.url }))}
              onBatchComplete={(items) =>
                setAboutDraft((prev) => {
                  const added = items.map((i) => i.url);
                  const merged = mergeUniquePhotoUrls(
                    [...(prev.heroImageUrl ? [prev.heroImageUrl] : []), ...(prev.imageUrls || [])],
                    added,
                    20
                  );
                  return {
                    ...prev,
                    heroImageUrl: prev.heroImageUrl || merged[0] || '',
                    imageUrls: merged,
                  };
                })
              }
              onExternalUrlChange={(nextUrl) =>
                setAboutDraft((prev) => ({ ...prev, heroImageUrl: nextUrl }))
              }
              onRemove={() => setAboutDraft((prev) => ({ ...prev, heroImageUrl: '' }))}
            />

            <MediaUploader
              folder="about"
              acceptedKinds="image"
              multiple
              label="About Editorial Feature Photograph(s)"
              currentUrl={aboutDraft.editorialImageUrl}
              currentMediaType="image"
              canUpload={canManageContent}
              onMediaReady={(meta) =>
                setAboutDraft((prev) => ({ ...prev, editorialImageUrl: meta.url }))
              }
              onBatchComplete={(items) =>
                setAboutDraft((prev) => {
                  const added = items.map((i) => i.url);
                  const merged = mergeUniquePhotoUrls(
                    [
                      ...(prev.editorialImageUrl ? [prev.editorialImageUrl] : []),
                      ...(prev.imageUrls || []),
                    ],
                    added,
                    20
                  );
                  return {
                    ...prev,
                    editorialImageUrl: prev.editorialImageUrl || added[0] || '',
                    imageUrls: merged,
                  };
                })
              }
              onExternalUrlChange={(nextUrl) =>
                setAboutDraft((prev) => ({ ...prev, editorialImageUrl: nextUrl }))
              }
              onRemove={() => setAboutDraft((prev) => ({ ...prev, editorialImageUrl: '' }))}
            />
          </div>

          <MultiPhotoListEditor
            title="About Section Multi-Photo Collection"
            imageUrls={aboutDraft.imageUrls || []}
            folder="about"
            canEdit={canManageContent}
            coverLabel="Lead"
            emptyMessage="Optional: upload multiple camp & Amboseli photographs above to show an interactive slideshow on the About page."
            onChange={(nextUrls) =>
              setAboutDraft((prev) => ({ ...prev, imageUrls: nextUrls }))
            }
          />

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] px-6 py-2.5 bg-[#1B3328] text-[#F6F3EC] text-xs tracking-[0.16em] uppercase disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Saving...' : 'Publish About Page'}
            </button>
          </div>
        </form>
      )}

      {/* Dining */}
      {subTab === 'dining' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSaveSection(
              'dining',
              diningDraft,
              'Dining information published.'
            );
          }}
          className="bg-white border border-[#1D201D]/12 p-6 md:p-8 space-y-5"
        >
          <h3 className="font-serif text-2xl text-[#1B3328]">Dining Experience</h3>
          <div>
            <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
              Headline
            </label>
            <input
              type="text"
              value={diningDraft.headline}
              onChange={(e) => setDiningDraft({ ...diningDraft, headline: e.target.value })}
              className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <MediaUploader
              folder="dining"
              acceptedKinds="image"
              multiple
              label="Dining Hero Photograph(s)"
              currentUrl={diningDraft.heroImageUrl}
              currentMediaType="image"
              canUpload={canManageContent}
              onMediaReady={(meta) =>
                setDiningDraft((prev) => ({ ...prev, heroImageUrl: meta.url }))
              }
              onBatchComplete={(items) =>
                setDiningDraft((prev) => {
                  const added = items.map((i) => i.url);
                  const merged = mergeUniquePhotoUrls(
                    [...(prev.heroImageUrl ? [prev.heroImageUrl] : []), ...(prev.imageUrls || [])],
                    added,
                    20
                  );
                  return {
                    ...prev,
                    heroImageUrl: prev.heroImageUrl || merged[0] || '',
                    imageUrls: merged,
                  };
                })
              }
              onExternalUrlChange={(nextUrl) =>
                setDiningDraft((prev) => ({ ...prev, heroImageUrl: nextUrl }))
              }
              onRemove={() => setDiningDraft((prev) => ({ ...prev, heroImageUrl: '' }))}
            />

            <MediaUploader
              folder="dining"
              acceptedKinds="image"
              multiple
              label="Dining Secondary Photograph(s)"
              currentUrl={diningDraft.secondaryImageUrl}
              currentMediaType="image"
              canUpload={canManageContent}
              onMediaReady={(meta) =>
                setDiningDraft((prev) => ({ ...prev, secondaryImageUrl: meta.url }))
              }
              onBatchComplete={(items) =>
                setDiningDraft((prev) => {
                  const added = items.map((i) => i.url);
                  const merged = mergeUniquePhotoUrls(
                    [
                      ...(prev.secondaryImageUrl ? [prev.secondaryImageUrl] : []),
                      ...(prev.imageUrls || []),
                    ],
                    added,
                    20
                  );
                  return {
                    ...prev,
                    secondaryImageUrl: prev.secondaryImageUrl || added[0] || '',
                    imageUrls: merged,
                  };
                })
              }
              onExternalUrlChange={(nextUrl) =>
                setDiningDraft((prev) => ({ ...prev, secondaryImageUrl: nextUrl }))
              }
              onRemove={() => setDiningDraft((prev) => ({ ...prev, secondaryImageUrl: '' }))}
            />
          </div>

          <MultiPhotoListEditor
            title="Dining Multi-Photo Collection"
            imageUrls={diningDraft.imageUrls || []}
            folder="dining"
            canEdit={canManageContent}
            coverLabel="Lead"
            emptyMessage="Optional: upload multiple dining room, bush dinner, and culinary photographs above."
            onChange={(nextUrls) =>
              setDiningDraft((prev) => ({ ...prev, imageUrls: nextUrls }))
            }
          />

          <div>
            <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
              Introduction
            </label>
            <textarea
              rows={2}
              value={diningDraft.intro}
              onChange={(e) => setDiningDraft({ ...diningDraft, intro: e.target.value })}
              className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
              Dining Environment Description
            </label>
            <textarea
              rows={3}
              value={diningDraft.environmentDescription}
              onChange={(e) =>
                setDiningDraft({ ...diningDraft, environmentDescription: e.target.value })
              }
              className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
              Available Meal Information
            </label>
            <textarea
              rows={3}
              value={diningDraft.mealInformation}
              onChange={(e) =>
                setDiningDraft({ ...diningDraft, mealInformation: e.target.value })
              }
              className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
              Dining Arrangements
            </label>
            <textarea
              rows={2}
              value={diningDraft.arrangementsNote}
              onChange={(e) =>
                setDiningDraft({ ...diningDraft, arrangementsNote: e.target.value })
              }
              className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
            />
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] px-6 py-2.5 bg-[#1B3328] text-[#F6F3EC] text-xs tracking-[0.16em] uppercase disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save Dining Content'}
            </button>
          </div>
        </form>
      )}

      {/* Location & Verified Coordinates */}
      {subTab === 'location' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSaveSection(
              'location',
              locationDraft,
              'Location & coordinate verification saved.'
            );
          }}
          className="bg-white border border-[#1D201D]/12 p-6 md:p-8 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h3 className="font-serif text-2xl text-[#1B3328]">
              Location, Verified Coordinates &amp; Directions
            </h3>
            <label className="inline-flex items-center gap-2 text-xs font-medium text-[#1B3328]">
              <input
                type="checkbox"
                checked={locationDraft.coordinatesVerified}
                onChange={(e) =>
                  setLocationDraft({ ...locationDraft, coordinatesVerified: e.target.checked })
                }
              />
              <span>Publish Exact Coordinates as Owner-Verified</span>
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                Region Title
              </label>
              <input
                type="text"
                value={locationDraft.regionName}
                onChange={(e) =>
                  setLocationDraft({ ...locationDraft, regionName: e.target.value })
                }
                className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                Verified Address / Access Gate
              </label>
              <input
                type="text"
                value={locationDraft.verifiedAddress}
                onChange={(e) =>
                  setLocationDraft({ ...locationDraft, verifiedAddress: e.target.value })
                }
                placeholder="Enter official camp address once confirmed"
                className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                Verified Latitude
              </label>
              <input
                type="number"
                step="0.000001"
                value={locationDraft.latitude ?? ''}
                onChange={(e) =>
                  setLocationDraft({
                    ...locationDraft,
                    latitude: e.target.value === '' ? null : Number(e.target.value),
                  })
                }
                className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                Verified Longitude
              </label>
              <input
                type="number"
                step="0.000001"
                value={locationDraft.longitude ?? ''}
                onChange={(e) =>
                  setLocationDraft({
                    ...locationDraft,
                    longitude: e.target.value === '' ? null : Number(e.target.value),
                  })
                }
                className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm font-mono tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
              Directions &amp; Gate Guidance
            </label>
            <textarea
              rows={3}
              value={locationDraft.directionsText}
              onChange={(e) =>
                setLocationDraft({ ...locationDraft, directionsText: e.target.value })
              }
              className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
              Travel &amp; Airstrip Transfer Information
            </label>
            <textarea
              rows={3}
              value={locationDraft.travelInfo}
              onChange={(e) => setLocationDraft({ ...locationDraft, travelInfo: e.target.value })}
              className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
              Nearby Attractions (one per line)
            </label>
            <textarea
              rows={3}
              value={locationDraft.nearbyAttractions.join('\n')}
              onChange={(e) =>
                setLocationDraft({
                  ...locationDraft,
                  nearbyAttractions: e.target.value.split('\n').filter((l) => l.trim().length > 0),
                })
              }
              className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
            />
          </div>

          <div className="pt-4 border-t border-[#1D201D]/10 space-y-6">
            <div>
              <h4 className="font-serif text-xl text-[#1B3328]">
                Conservancy, Camp Facilities &amp; Viewing Tower / Viewpoints Photographs
              </h4>
              <p className="text-xs text-[#6C523B] mt-0.5">
                Upload multiple photographs at once for the Conservancy, Viewing Tower &amp;
                Viewpoints, and Camp Facilities showcases.
              </p>
            </div>

            <div className="space-y-3">
              <MediaUploader
                folder="content"
                acceptedKinds="image"
                multiple
                hideCurrentUrlPreview
                label="Conservancy Photographs"
                helperText="Select 1 or many conservancy, savannah, and ecosystem photographs."
                canUpload={canManageContent}
                onMediaReady={(meta) =>
                  setLocationDraft((prev) => ({
                    ...prev,
                    conservancyImageUrls: mergeUniquePhotoUrls(
                      prev.conservancyImageUrls || [],
                      [meta.url],
                      24
                    ),
                  }))
                }
                onBatchComplete={(items) =>
                  setLocationDraft((prev) => ({
                    ...prev,
                    conservancyImageUrls: mergeUniquePhotoUrls(
                      prev.conservancyImageUrls || [],
                      items.map((i) => i.url),
                      24
                    ),
                  }))
                }
              />
              <MultiPhotoListEditor
                title="Conservancy Gallery"
                imageUrls={locationDraft.conservancyImageUrls || []}
                folder="content"
                canEdit={canManageContent}
                emptyMessage="No conservancy photographs added yet."
                onChange={(nextUrls) =>
                  setLocationDraft((prev) => ({ ...prev, conservancyImageUrls: nextUrls }))
                }
              />
            </div>

            <div className="space-y-3">
              <MediaUploader
                folder="content"
                acceptedKinds="image"
                multiple
                hideCurrentUrlPreview
                label="Viewing Tower & Viewpoints Photographs"
                helperText="Select 1 or many photographs of the camp viewing tower, sunset decks, and scenic viewpoints."
                canUpload={canManageContent}
                onMediaReady={(meta) =>
                  setLocationDraft((prev) => ({
                    ...prev,
                    viewpointsImageUrls: mergeUniquePhotoUrls(
                      prev.viewpointsImageUrls || [],
                      [meta.url],
                      24
                    ),
                  }))
                }
                onBatchComplete={(items) =>
                  setLocationDraft((prev) => ({
                    ...prev,
                    viewpointsImageUrls: mergeUniquePhotoUrls(
                      prev.viewpointsImageUrls || [],
                      items.map((i) => i.url),
                      24
                    ),
                  }))
                }
              />
              <MultiPhotoListEditor
                title="Viewing Tower & Viewpoints Gallery"
                imageUrls={locationDraft.viewpointsImageUrls || []}
                folder="content"
                canEdit={canManageContent}
                emptyMessage="No viewing tower or viewpoint photographs added yet."
                onChange={(nextUrls) =>
                  setLocationDraft((prev) => ({ ...prev, viewpointsImageUrls: nextUrls }))
                }
              />
            </div>

            <div className="space-y-3">
              <MediaUploader
                folder="content"
                acceptedKinds="image"
                multiple
                hideCurrentUrlPreview
                label="Camp Facilities Photographs"
                helperText="Select 1 or many photographs showing camp lounge, reception, walkways, and grounds."
                canUpload={canManageContent}
                onMediaReady={(meta) =>
                  setLocationDraft((prev) => ({
                    ...prev,
                    facilitiesImageUrls: mergeUniquePhotoUrls(
                      prev.facilitiesImageUrls || [],
                      [meta.url],
                      24
                    ),
                  }))
                }
                onBatchComplete={(items) =>
                  setLocationDraft((prev) => ({
                    ...prev,
                    facilitiesImageUrls: mergeUniquePhotoUrls(
                      prev.facilitiesImageUrls || [],
                      items.map((i) => i.url),
                      24
                    ),
                  }))
                }
              />
              <MultiPhotoListEditor
                title="Camp Facilities Gallery"
                imageUrls={locationDraft.facilitiesImageUrls || []}
                folder="content"
                canEdit={canManageContent}
                emptyMessage="No camp facilities photographs added yet."
                onChange={(nextUrls) =>
                  setLocationDraft((prev) => ({ ...prev, facilitiesImageUrls: nextUrls }))
                }
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] px-6 py-2.5 bg-[#1B3328] text-[#F6F3EC] text-xs tracking-[0.16em] uppercase cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save Location Details'}
            </button>
          </div>
        </form>
      )}

      {/* Contact Channels */}
      {subTab === 'contact' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSaveSection('contact', contactDraft, 'Official contact channels updated.');
          }}
          className="bg-white border border-[#1D201D]/12 p-6 md:p-8 space-y-5"
        >
          <h3 className="font-serif text-2xl text-[#1B3328]">Official Camp Contact Information</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                Official Email
              </label>
              <input
                type="email"
                value={contactDraft.officialEmail}
                onChange={(e) =>
                  setContactDraft({ ...contactDraft, officialEmail: e.target.value })
                }
                className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                Official Telephone
              </label>
              <input
                type="text"
                value={contactDraft.officialPhone}
                onChange={(e) =>
                  setContactDraft({ ...contactDraft, officialPhone: e.target.value })
                }
                placeholder="+254 7..."
                className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                WhatsApp Number
              </label>
              <input
                type="text"
                value={contactDraft.whatsappNumber}
                onChange={(e) =>
                  setContactDraft({ ...contactDraft, whatsappNumber: e.target.value })
                }
                placeholder="+254 7..."
                className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                Reservations Desk Hours
              </label>
              <input
                type="text"
                value={contactDraft.reservationHours}
                onChange={(e) =>
                  setContactDraft({ ...contactDraft, reservationHours: e.target.value })
                }
                className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
              Enquiry Policy Note
            </label>
            <textarea
              rows={2}
              value={contactDraft.responseNote}
              onChange={(e) => setContactDraft({ ...contactDraft, responseNote: e.target.value })}
              className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
            />
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] px-6 py-2.5 bg-[#1B3328] text-[#F6F3EC] text-xs tracking-[0.16em] uppercase cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save Contact Details'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
