import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { useCampData } from '../../contexts/CampDataContext';
import { HeroImageSelector } from '../../components/HeroImageSelector';
import { MediaUploader } from '../../components/MediaUploader';
import { MultiPhotoListEditor } from '../../components/MultiPhotoListEditor';
import { CmsSectionActions } from '../../components/CmsSectionActions';
import { mergeUniquePhotoUrls } from '../../lib/imageUpload';
import { validateOptionalMediaUrl } from '../../lib/mediaUrls';
import {
  AboutContent,
  CampFacilityHighlight,
  ContactContent,
  DiningContent,
  HeroContent,
  LocationContent,
  OurCampContent,
  SiteContentSectionKey,
  VALIDATION_LIMITS,
  WelcomeContent,
  WhoWeAreContent,
  WhyStayAttraction,
  WhyStayContent,
} from '../../types/cms';

type ContentSubTab =
  | 'hero'
  | 'whoWeAre'
  | 'whyStay'
  | 'about'
  | 'ourCamp'
  | 'dining'
  | 'location'
  | 'contact';

export const AdminContentTab: React.FC = () => {
  const {
    liveSections,
    draftSections,
    canManageContent,
    saveSiteDraft,
    publishSiteDraft,
  } = useCampData();

  const [subTab, setSubTab] = useState<ContentSubTab>('hero');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [heroDraft, setHeroDraft] = useState<HeroContent>(
    draftSections.hero ?? liveSections.hero
  );
  const [welcomeDraft, setWelcomeDraft] = useState<WelcomeContent>(
    draftSections.welcome ?? liveSections.welcome
  );
  const [whoWeAreDraft, setWhoWeAreDraft] = useState<WhoWeAreContent>(
    draftSections.whoWeAre ?? liveSections.whoWeAre
  );
  const [whyStayDraft, setWhyStayDraft] = useState<WhyStayContent>(
    draftSections.whyStay ?? liveSections.whyStay
  );
  const [aboutDraft, setAboutDraft] = useState<AboutContent>(
    draftSections.about ?? liveSections.about
  );
  const [ourCampDraft, setOurCampDraft] = useState<OurCampContent>(
    draftSections.ourCamp ?? liveSections.ourCamp
  );
  const [diningDraft, setDiningDraft] = useState<DiningContent>(
    draftSections.dining ?? liveSections.dining
  );
  const [locationDraft, setLocationDraft] = useState<LocationContent>(
    draftSections.location ?? liveSections.location
  );
  const [contactDraft, setContactDraft] = useState<ContactContent>(
    draftSections.contact ?? liveSections.contact
  );

  useEffect(() => {
    setHeroDraft(draftSections.hero ?? liveSections.hero);
  }, [draftSections.hero, liveSections.hero]);

  useEffect(() => {
    setWelcomeDraft(draftSections.welcome ?? liveSections.welcome);
  }, [draftSections.welcome, liveSections.welcome]);

  useEffect(() => {
    setWhoWeAreDraft(draftSections.whoWeAre ?? liveSections.whoWeAre);
  }, [draftSections.whoWeAre, liveSections.whoWeAre]);

  useEffect(() => {
    setWhyStayDraft(draftSections.whyStay ?? liveSections.whyStay);
  }, [draftSections.whyStay, liveSections.whyStay]);

  useEffect(() => {
    setAboutDraft(draftSections.about ?? liveSections.about);
  }, [draftSections.about, liveSections.about]);

  useEffect(() => {
    setOurCampDraft(draftSections.ourCamp ?? liveSections.ourCamp);
  }, [draftSections.ourCamp, liveSections.ourCamp]);

  useEffect(() => {
    setDiningDraft(draftSections.dining ?? liveSections.dining);
  }, [draftSections.dining, liveSections.dining]);

  useEffect(() => {
    setLocationDraft(draftSections.location ?? liveSections.location);
  }, [draftSections.location, liveSections.location]);

  useEffect(() => {
    setContactDraft(draftSections.contact ?? liveSections.contact);
  }, [draftSections.contact, liveSections.contact]);

  const validateHeroPayload = (): Record<string, unknown> | null => {
    const videoCheck = validateOptionalMediaUrl(heroDraft.videoUrl, 'video');
    if (!videoCheck.valid) {
      setError(videoCheck.error || 'Invalid hero background video URL.');
      return null;
    }
    const fallbackCheck = validateOptionalMediaUrl(heroDraft.fallbackImageUrl, 'image');
    if (!fallbackCheck.valid) {
      setError(fallbackCheck.error || 'Invalid hero photograph URL.');
      return null;
    }
    const secondaryCheck = validateOptionalMediaUrl(heroDraft.secondaryImageUrl, 'image');
    if (!secondaryCheck.valid) {
      setError(secondaryCheck.error || 'Invalid secondary hero photograph URL.');
      return null;
    }
    return {
      ...heroDraft,
      videoUrl: videoCheck.normalizedUrl,
      fallbackImageUrl: fallbackCheck.normalizedUrl,
      secondaryImageUrl: secondaryCheck.normalizedUrl,
    } as unknown as Record<string, unknown>;
  };

  const handleQuickPublishHero = async () => {
    setError(null);
    setNotice(null);
    const sanitizedHero = validateHeroPayload();
    if (!sanitizedHero) return;

    setSaving(true);
    try {
      await publishSiteDraft('hero', sanitizedHero);
      setNotice('Homepage hero photograph, focal framing, and headlines published live.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to publish homepage hero.');
    } finally {
      setSaving(false);
    }
  };

  const persistHeroWelcome = async (mode: 'draft' | 'publish'): Promise<boolean> => {
    setError(null);
    setNotice(null);
    const sanitizedHero = validateHeroPayload();
    if (!sanitizedHero) return false;

    const welcomeImgCheck = validateOptionalMediaUrl(welcomeDraft.imageUrl, 'image');
    if (!welcomeImgCheck.valid) {
      setError(welcomeImgCheck.error || 'Invalid welcome introduction photograph URL.');
      return false;
    }
    const sanitizedWelcome = {
      ...welcomeDraft,
      imageUrl: welcomeImgCheck.normalizedUrl,
    } as unknown as Record<string, unknown>;

    setSaving(true);
    try {
      if (mode === 'draft') {
        await saveSiteDraft('hero', sanitizedHero);
        await saveSiteDraft('welcome', sanitizedWelcome);
        setNotice(
          'Saved Hero & Welcome changes as a draft. Click Preview Changes to inspect before publishing.'
        );
      } else {
        await publishSiteDraft('hero', sanitizedHero);
        await publishSiteDraft('welcome', sanitizedWelcome);
        setNotice('Hero media and welcome introduction published live.');
      }
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save hero & welcome content.');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const persistSingleSection = async (
    key: Extract<
      SiteContentSectionKey,
      'whoWeAre' | 'whyStay' | 'about' | 'ourCamp' | 'dining' | 'location' | 'contact'
    >,
    rawPayload: unknown,
    mode: 'draft' | 'publish',
    successDraftMsg: string,
    successPublishMsg: string
  ): Promise<boolean> => {
    setError(null);
    setNotice(null);

    let sanitizedPayload: Record<string, unknown> = {
      ...(rawPayload as Record<string, unknown>),
    };

    if (key === 'whoWeAre') {
      if (!String(sanitizedPayload.heading ?? '').trim() || !String(sanitizedPayload.body ?? '').trim()) {
        setError('Who We Are heading and main text cannot be empty.');
        return false;
      }
      const imgCheck = validateOptionalMediaUrl(String(sanitizedPayload.imageUrl ?? ''), 'image');
      if (!imgCheck.valid) {
        setError(imgCheck.error || 'Invalid Who We Are photograph URL.');
        return false;
      }
      sanitizedPayload.imageUrl = imgCheck.normalizedUrl;
    } else if (key === 'whyStay') {
      if (!String(sanitizedPayload.heading ?? '').trim()) {
        setError('Why Stay heading cannot be empty.');
        return false;
      }
      const attractions = Array.isArray(sanitizedPayload.attractions)
        ? (sanitizedPayload.attractions as WhyStayAttraction[])
        : [];
      for (let i = 0; i < attractions.length; i += 1) {
        const attr = attractions[i];
        if (!attr.title.trim()) {
          setError(`Attraction card #${i + 1} needs a title.`);
          return false;
        }
        const check = validateOptionalMediaUrl(attr.imageUrl || '', 'image');
        if (!check.valid) {
          setError(check.error || `Attraction #${i + 1} photograph URL is invalid.`);
          return false;
        }
      }
    } else if (key === 'about') {
      const heroCheck = validateOptionalMediaUrl(String(sanitizedPayload.heroImageUrl ?? ''), 'image');
      if (!heroCheck.valid) {
        setError(heroCheck.error || 'Invalid About hero photograph URL.');
        return false;
      }
      const edCheck = validateOptionalMediaUrl(String(sanitizedPayload.editorialImageUrl ?? ''), 'image');
      if (!edCheck.valid) {
        setError(edCheck.error || 'Invalid About editorial photograph URL.');
        return false;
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
        return false;
      }
      const secCheck = validateOptionalMediaUrl(String(sanitizedPayload.secondaryImageUrl ?? ''), 'image');
      if (!secCheck.valid) {
        setError(secCheck.error || 'Invalid Dining secondary photograph URL.');
        return false;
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
        return false;
      }
    } else if (key === 'location') {
      const homeImgCheck = validateOptionalMediaUrl(String(sanitizedPayload.homeImageUrl ?? ''), 'image');
      if (!homeImgCheck.valid) {
        setError(homeImgCheck.error || 'Invalid Location home photograph URL.');
        return false;
      }
      sanitizedPayload.homeImageUrl = homeImgCheck.normalizedUrl;

      const lat = sanitizedPayload.latitude as number | null | undefined;
      const lng = sanitizedPayload.longitude as number | null | undefined;
      if (lat !== null && lat !== undefined && (typeof lat !== 'number' || lat < -90 || lat > 90)) {
        setError('Latitude must be between -90 and 90.');
        return false;
      }
      if (lng !== null && lng !== undefined && (typeof lng !== 'number' || lng < -180 || lng > 180)) {
        setError('Longitude must be between -180 and 180.');
        return false;
      }
    }

    setSaving(true);
    try {
      if (mode === 'draft') {
        await saveSiteDraft(key, sanitizedPayload);
        setNotice(successDraftMsg);
      } else {
        await publishSiteDraft(key, sanitizedPayload);
        setNotice(successPublishMsg);
      }
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save section content.');
      return false;
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2 border-b border-[#1D201D]/12 pb-4">
        {[
          { id: 'hero', label: 'Hero & Welcome' },
          { id: 'whoWeAre', label: 'Who We Are' },
          { id: 'whyStay', label: 'Why Stay & Attractions' },
          { id: 'about', label: 'About Page' },
          { id: 'ourCamp', label: 'Our Camp Page' },
          { id: 'dining', label: 'Viewing Deck & Dining' },
          { id: 'location', label: 'Location & Views' },
          { id: 'contact', label: 'Contact & Booking' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              setSubTab(tab.id as ContentSubTab);
              setError(null);
              setNotice(null);
            }}
            className={`px-3.5 py-2 text-xs tracking-[0.11em] uppercase cursor-pointer transition-colors ${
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

      {/* Hero & Welcome */}
      {subTab === 'hero' && (
        <div className="bg-white border border-[#1D201D]/12 p-6 md:p-8 space-y-6">
          <h3 className="font-serif text-2xl text-[#1B3328]">
            Homepage Cinematic Hero &amp; Kilimanjaro Welcome
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                Hero Eyebrow Label
              </label>
              <input
                type="text"
                value={heroDraft.eyebrowLabel || ''}
                onChange={(e) => setHeroDraft({ ...heroDraft, eyebrowLabel: e.target.value })}
                className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>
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
                Location / Tagline
              </label>
              <input
                type="text"
                value={heroDraft.tagline}
                onChange={(e) => setHeroDraft({ ...heroDraft, tagline: e.target.value })}
                className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                Primary CTA Label
              </label>
              <input
                type="text"
                value={heroDraft.primaryCtaLabel}
                onChange={(e) => setHeroDraft({ ...heroDraft, primaryCtaLabel: e.target.value })}
                className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                Secondary CTA Label
              </label>
              <input
                type="text"
                value={heroDraft.secondaryCtaLabel}
                onChange={(e) =>
                  setHeroDraft({ ...heroDraft, secondaryCtaLabel: e.target.value })
                }
                className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                Tertiary CTA Label
              </label>
              <input
                type="text"
                value={heroDraft.tertiaryCtaLabel}
                onChange={(e) =>
                  setHeroDraft({ ...heroDraft, tertiaryCtaLabel: e.target.value })
                }
                className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                Hero Photo Alt Text
              </label>
              <input
                type="text"
                value={heroDraft.heroPhotoAltText || ''}
                onChange={(e) =>
                  setHeroDraft({ ...heroDraft, heroPhotoAltText: e.target.value })
                }
                placeholder="Accessible description of the hero camp photograph"
                className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                Hero Photo Caption (Optional)
              </label>
              <input
                type="text"
                value={heroDraft.heroPhotoCaption || ''}
                onChange={(e) =>
                  setHeroDraft({ ...heroDraft, heroPhotoCaption: e.target.value })
                }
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
              helperText="Upload an MP4 or WebM video from your computer, select a saved video, or paste a video link. Your hero photo above serves as the poster and fallback."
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
                label="Kilimanjaro From Camp Photographs"
                helperText="Select 1 or many photographs for the Mount Kilimanjaro showcase."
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
                title="Kilimanjaro Section Photo Collection"
                imageUrls={mergeUniquePhotoUrls(
                  welcomeDraft.imageUrl ? [welcomeDraft.imageUrl] : [],
                  welcomeDraft.imageUrls || [],
                  20
                )}
                folder="content"
                canEdit={canManageContent}
                coverLabel="Primary"
                emptyMessage="Add photographs for the Mount Kilimanjaro showcase."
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
            <h4 className="font-serif text-xl text-[#1B3328]">
              Mount Kilimanjaro From The Camp Block
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                  Location Eyebrow
                </label>
                <input
                  type="text"
                  value={welcomeDraft.kicker}
                  onChange={(e) => setWelcomeDraft({ ...welcomeDraft, kicker: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                  Section Title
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
                  CTA Button Label
                </label>
                <input
                  type="text"
                  value={welcomeDraft.ctaLabel || ''}
                  onChange={(e) =>
                    setWelcomeDraft({ ...welcomeDraft, ctaLabel: e.target.value })
                  }
                  placeholder="About Manjaro Wildlife Eco Camp"
                  className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                Section Text
              </label>
              <textarea
                rows={2}
                value={welcomeDraft.body}
                onChange={(e) => setWelcomeDraft({ ...welcomeDraft, body: e.target.value })}
                className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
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
              <div>
                <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                  Photo Alt Text
                </label>
                <input
                  type="text"
                  value={welcomeDraft.imageAltText || ''}
                  onChange={(e) =>
                    setWelcomeDraft({ ...welcomeDraft, imageAltText: e.target.value })
                  }
                  className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                  Photo Caption
                </label>
                <input
                  type="text"
                  value={welcomeDraft.imageCaption || ''}
                  onChange={(e) =>
                    setWelcomeDraft({ ...welcomeDraft, imageCaption: e.target.value })
                  }
                  className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
                />
              </div>
            </div>
          </div>

          <CmsSectionActions
            sectionKeys={['hero', 'welcome']}
            previewPath="/"
            saving={saving}
            publishLabel="Publish Hero & Welcome"
            onSaveDraft={() => persistHeroWelcome('draft')}
            onPublishLive={() => persistHeroWelcome('publish')}
            onAfterDiscard={() => {
              setHeroDraft(liveSections.hero);
              setWelcomeDraft(liveSections.welcome);
              setNotice('Discarded Hero & Welcome drafts and restored published content.');
            }}
          />
        </div>
      )}

      {/* Who We Are */}
      {subTab === 'whoWeAre' && (
        <div className="bg-white border border-[#1D201D]/12 p-6 md:p-8 space-y-6">
          <div>
            <h3 className="font-serif text-2xl text-[#1B3328]">
              Homepage Section 1: WHO WE ARE
            </h3>
            <p className="text-xs text-[#6C523B] mt-1">
              Displayed immediately below the homepage hero. Add an optional real camp photograph beside the text or keep it typography-led.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                Eyebrow / Kicker
              </label>
              <input
                type="text"
                value={whoWeAreDraft.kicker}
                onChange={(e) => setWhoWeAreDraft({ ...whoWeAreDraft, kicker: e.target.value })}
                className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                Section Heading *
              </label>
              <input
                type="text"
                required
                value={whoWeAreDraft.heading}
                onChange={(e) => setWhoWeAreDraft({ ...whoWeAreDraft, heading: e.target.value })}
                className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
              Main Introduction Text *
            </label>
            <textarea
              rows={3}
              required
              value={whoWeAreDraft.body}
              onChange={(e) => setWhoWeAreDraft({ ...whoWeAreDraft, body: e.target.value })}
              className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="md:col-span-1">
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                Supporting Line
              </label>
              <input
                type="text"
                value={whoWeAreDraft.supportingLine}
                onChange={(e) =>
                  setWhoWeAreDraft({ ...whoWeAreDraft, supportingLine: e.target.value })
                }
                className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                CTA Button Label
              </label>
              <input
                type="text"
                value={whoWeAreDraft.ctaLabel || ''}
                onChange={(e) =>
                  setWhoWeAreDraft({ ...whoWeAreDraft, ctaLabel: e.target.value })
                }
                className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                CTA Link Route
              </label>
              <input
                type="text"
                value={whoWeAreDraft.ctaTo || '/about'}
                onChange={(e) => setWhoWeAreDraft({ ...whoWeAreDraft, ctaTo: e.target.value })}
                className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            <MediaUploader
              folder="content"
              acceptedKinds="image"
              label="Optional Photograph Beside WHO WE ARE"
              helperText="Upload a real camp photograph or pick from your saved media library. Remove to show text centered."
              currentUrl={whoWeAreDraft.imageUrl || ''}
              currentMediaType="image"
              canUpload={canManageContent}
              onMediaReady={(meta) =>
                setWhoWeAreDraft((prev) => ({ ...prev, imageUrl: meta.url }))
              }
              onExternalUrlChange={(nextUrl) =>
                setWhoWeAreDraft((prev) => ({ ...prev, imageUrl: nextUrl }))
              }
              onRemove={() => setWhoWeAreDraft((prev) => ({ ...prev, imageUrl: '' }))}
            />
            <div className="space-y-4">
              <div>
                <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                  Photo Alt Text
                </label>
                <input
                  type="text"
                  value={whoWeAreDraft.imageAltText || ''}
                  onChange={(e) =>
                    setWhoWeAreDraft({ ...whoWeAreDraft, imageAltText: e.target.value })
                  }
                  className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                  Photo Caption (Optional)
                </label>
                <input
                  type="text"
                  value={whoWeAreDraft.imageCaption || ''}
                  onChange={(e) =>
                    setWhoWeAreDraft({ ...whoWeAreDraft, imageCaption: e.target.value })
                  }
                  className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
                />
              </div>
            </div>
          </div>

          <CmsSectionActions
            sectionKeys={['whoWeAre']}
            previewPath="/"
            saving={saving}
            publishLabel="Publish Who We Are"
            onSaveDraft={() =>
              persistSingleSection(
                'whoWeAre',
                whoWeAreDraft,
                'draft',
                'Saved WHO WE ARE draft. Click Preview Changes to view below the hero.',
                'WHO WE ARE published live.'
              )
            }
            onPublishLive={() =>
              persistSingleSection(
                'whoWeAre',
                whoWeAreDraft,
                'publish',
                'Saved WHO WE ARE draft.',
                'WHO WE ARE published live.'
              )
            }
            onAfterDiscard={() => {
              setWhoWeAreDraft(liveSections.whoWeAre);
              setNotice('Discarded WHO WE ARE draft.');
            }}
          />
        </div>
      )}

      {/* Why Stay & Attractions */}
      {subTab === 'whyStay' && (
        <div className="bg-white border border-[#1D201D]/12 p-6 md:p-8 space-y-8">
          <div>
            <h3 className="font-serif text-2xl text-[#1B3328]">
              Homepage Section 2: WHY STAY AT AMBOSELI MANJARO?
            </h3>
            <p className="text-xs text-[#6C523B] mt-1">
              Edit the three attractions, add or replace photographs beside each attraction, and customize the Special Wildlife header copy. Individual animal entries are edited in the Wildlife Sightings tab.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                Section Eyebrow
              </label>
              <input
                type="text"
                value={whyStayDraft.kicker}
                onChange={(e) => setWhyStayDraft({ ...whyStayDraft, kicker: e.target.value })}
                className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                Section Heading *
              </label>
              <input
                type="text"
                value={whyStayDraft.heading}
                onChange={(e) => setWhyStayDraft({ ...whyStayDraft, heading: e.target.value })}
                className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>
          </div>

          {/* Attractions List */}
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-4 border-b border-[#1D201D]/10 pb-2">
              <h4 className="font-serif text-xl text-[#1B3328]">
                Attraction Highlights ({whyStayDraft.attractions.length}/6)
              </h4>
              <button
                type="button"
                disabled={whyStayDraft.attractions.length >= 6}
                onClick={() =>
                  setWhyStayDraft((prev) => ({
                    ...prev,
                    attractions: [
                      ...prev.attractions,
                      {
                        id: `attraction-${Date.now()}`,
                        title: 'NEW CAMP HIGHLIGHT',
                        description: 'Short description for this highlight.',
                        imageUrl: '',
                        imageAltText: '',
                        imageCaption: '',
                      },
                    ],
                  }))
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#1B3328]/35 text-xs uppercase tracking-wider text-[#1B3328] disabled:opacity-40 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Highlight</span>
              </button>
            </div>

            {whyStayDraft.attractions.map((attr, idx) => {
              const updateAttraction = (patch: Partial<WhyStayAttraction>) => {
                setWhyStayDraft((prev) => ({
                  ...prev,
                  attractions: prev.attractions.map((item, i) =>
                    i === idx ? { ...item, ...patch } : item
                  ),
                }));
              };

              return (
                <div
                  key={attr.id || idx}
                  className="bg-[#F6F3EC] border border-[#1D201D]/12 p-5 space-y-4"
                >
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-xs font-mono uppercase tracking-wider text-[#6C523B]">
                      Highlight 0{idx + 1}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() =>
                          setWhyStayDraft((prev) => {
                            const next = [...prev.attractions];
                            [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                            return { ...prev, attractions: next };
                          })
                        }
                        aria-label="Move highlight up"
                        className="p-1.5 bg-white border border-[#1D201D]/15 disabled:opacity-35 cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === whyStayDraft.attractions.length - 1}
                        onClick={() =>
                          setWhyStayDraft((prev) => {
                            const next = [...prev.attractions];
                            [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]];
                            return { ...prev, attractions: next };
                          })
                        }
                        aria-label="Move highlight down"
                        className="p-1.5 bg-white border border-[#1D201D]/15 disabled:opacity-35 cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={whyStayDraft.attractions.length <= 1}
                        onClick={() =>
                          setWhyStayDraft((prev) => ({
                            ...prev,
                            attractions: prev.attractions.filter((_, i) => i !== idx),
                          }))
                        }
                        aria-label="Remove highlight"
                        className="p-1.5 text-red-700 hover:bg-red-50 disabled:opacity-35 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                        Title *
                      </label>
                      <input
                        type="text"
                        value={attr.title}
                        onChange={(e) => updateAttraction({ title: e.target.value })}
                        className="w-full px-3 py-2 bg-white border border-[#1D201D]/15 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                        Description *
                      </label>
                      <input
                        type="text"
                        value={attr.description}
                        onChange={(e) => updateAttraction({ description: e.target.value })}
                        className="w-full px-3 py-2 bg-white border border-[#1D201D]/15 text-sm"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
                    <MediaUploader
                      folder="content"
                      acceptedKinds="image"
                      label={`Optional Photo Beside "${attr.title || 'Highlight'}"`}
                      helperText="Upload a real photograph or pick from your saved camp media library."
                      currentUrl={attr.imageUrl || ''}
                      currentMediaType="image"
                      canUpload={canManageContent}
                      onMediaReady={(meta) => updateAttraction({ imageUrl: meta.url })}
                      onExternalUrlChange={(nextUrl) => updateAttraction({ imageUrl: nextUrl })}
                      onRemove={() => updateAttraction({ imageUrl: '' })}
                    />
                    <div className="space-y-3">
                      <div>
                        <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                          Photo Alt Text
                        </label>
                        <input
                          type="text"
                          value={attr.imageAltText || ''}
                          onChange={(e) => updateAttraction({ imageAltText: e.target.value })}
                          className="w-full px-3 py-2 bg-white border border-[#1D201D]/15 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                          Photo Caption
                        </label>
                        <input
                          type="text"
                          value={attr.imageCaption || ''}
                          onChange={(e) => updateAttraction({ imageCaption: e.target.value })}
                          className="w-full px-3 py-2 bg-white border border-[#1D201D]/15 text-sm"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Wildlife Header Block */}
          <div className="pt-4 border-t border-[#1D201D]/10 space-y-4">
            <h4 className="font-serif text-xl text-[#1B3328]">
              Homepage Special Wildlife Heading &amp; Probability Note
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                  Wildlife Eyebrow
                </label>
                <input
                  type="text"
                  value={whyStayDraft.wildlifeKicker}
                  onChange={(e) =>
                    setWhyStayDraft({ ...whyStayDraft, wildlifeKicker: e.target.value })
                  }
                  className="w-full px-3 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                  Wildlife Block Heading
                </label>
                <input
                  type="text"
                  value={whyStayDraft.wildlifeHeading}
                  onChange={(e) =>
                    setWhyStayDraft({ ...whyStayDraft, wildlifeHeading: e.target.value })
                  }
                  className="w-full px-3 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                  CTA Button Label
                </label>
                <input
                  type="text"
                  value={whyStayDraft.wildlifeCtaLabel || ''}
                  onChange={(e) =>
                    setWhyStayDraft({ ...whyStayDraft, wildlifeCtaLabel: e.target.value })
                  }
                  className="w-full px-3 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                Wildlife Lead Text
              </label>
              <textarea
                rows={2}
                value={whyStayDraft.wildlifeIntro}
                onChange={(e) =>
                  setWhyStayDraft({ ...whyStayDraft, wildlifeIntro: e.target.value })
                }
                className="w-full px-3 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>
          </div>

          <CmsSectionActions
            sectionKeys={['whyStay']}
            previewPath="/"
            saving={saving}
            publishLabel="Publish Why Stay"
            onSaveDraft={() =>
              persistSingleSection(
                'whyStay',
                whyStayDraft,
                'draft',
                'Saved WHY STAY & ATTRACTIONS draft. Click Preview Changes to inspect.',
                'WHY STAY & ATTRACTIONS published live.'
              )
            }
            onPublishLive={() =>
              persistSingleSection(
                'whyStay',
                whyStayDraft,
                'publish',
                'Saved draft.',
                'WHY STAY & ATTRACTIONS published live.'
              )
            }
            onAfterDiscard={() => {
              setWhyStayDraft(liveSections.whyStay);
              setNotice('Discarded Why Stay draft.');
            }}
          />
        </div>
      )}

      {/* About Manjaro */}
      {subTab === 'about' && (
        <div className="bg-white border border-[#1D201D]/12 p-6 md:p-8 space-y-5">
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

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                Page Eyebrow Label
              </label>
              <input
                type="text"
                value={aboutDraft.eyebrowLabel || ''}
                onChange={(e) => setAboutDraft({ ...aboutDraft, eyebrowLabel: e.target.value })}
                className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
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
          </div>

          <div>
            <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
              About AMBOSELI MANJARO
            </label>
            <textarea
              rows={4}
              value={aboutDraft.storyBody}
              onChange={(e) => setAboutDraft({ ...aboutDraft, storyBody: e.target.value })}
              className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="space-y-2">
              <input
                type="text"
                value={aboutDraft.pillarOneLabel || ''}
                onChange={(e) =>
                  setAboutDraft({ ...aboutDraft, pillarOneLabel: e.target.value })
                }
                placeholder="01 · Pillar label"
                className="w-full px-3 py-1.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-xs uppercase"
              />
              <input
                type="text"
                value={aboutDraft.philosophyTitle}
                onChange={(e) =>
                  setAboutDraft({ ...aboutDraft, philosophyTitle: e.target.value })
                }
                className="w-full px-3 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm font-serif"
              />
              <textarea
                rows={3}
                value={aboutDraft.philosophyBody}
                onChange={(e) =>
                  setAboutDraft({ ...aboutDraft, philosophyBody: e.target.value })
                }
                className="w-full px-3 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>

            <div className="space-y-2">
              <input
                type="text"
                value={aboutDraft.pillarTwoLabel || ''}
                onChange={(e) =>
                  setAboutDraft({ ...aboutDraft, pillarTwoLabel: e.target.value })
                }
                placeholder="02 · Pillar label"
                className="w-full px-3 py-1.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-xs uppercase"
              />
              <input
                type="text"
                value={aboutDraft.wildlifeSectionTitle}
                onChange={(e) =>
                  setAboutDraft({ ...aboutDraft, wildlifeSectionTitle: e.target.value })
                }
                className="w-full px-3 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm font-serif"
              />
              <textarea
                rows={3}
                value={aboutDraft.wildlifeSectionBody}
                onChange={(e) =>
                  setAboutDraft({ ...aboutDraft, wildlifeSectionBody: e.target.value })
                }
                className="w-full px-3 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>

            <div className="space-y-2">
              <input
                type="text"
                value={aboutDraft.pillarThreeLabel || ''}
                onChange={(e) =>
                  setAboutDraft({ ...aboutDraft, pillarThreeLabel: e.target.value })
                }
                placeholder="03 · Pillar label"
                className="w-full px-3 py-1.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-xs uppercase"
              />
              <input
                type="text"
                value={aboutDraft.regionTitle}
                onChange={(e) => setAboutDraft({ ...aboutDraft, regionTitle: e.target.value })}
                className="w-full px-3 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm font-serif"
              />
              <textarea
                rows={3}
                value={aboutDraft.regionBody}
                onChange={(e) => setAboutDraft({ ...aboutDraft, regionBody: e.target.value })}
                className="w-full px-3 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                Why Guests Visit Eyebrow &amp; Heading
              </label>
              <div className="grid grid-cols-1 gap-2">
                <input
                  type="text"
                  value={aboutDraft.whyVisitEyebrow || ''}
                  onChange={(e) =>
                    setAboutDraft({ ...aboutDraft, whyVisitEyebrow: e.target.value })
                  }
                  placeholder="AMBOSELI MANJARO"
                  className="w-full px-3.5 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-xs uppercase"
                />
                <input
                  type="text"
                  value={aboutDraft.whyVisitTitle}
                  onChange={(e) =>
                    setAboutDraft({ ...aboutDraft, whyVisitTitle: e.target.value })
                  }
                  className="w-full px-3.5 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                Why Guests Visit Points (one per line)
              </label>
              <textarea
                rows={3}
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
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="space-y-3">
              <MediaUploader
                folder="about"
                acceptedKinds="image"
                multiple
                label="About Page Hero Photograph(s)"
                currentUrl={aboutDraft.heroImageUrl}
                currentMediaType="image"
                canUpload={canManageContent}
                onMediaReady={(meta) =>
                  setAboutDraft((prev) => ({ ...prev, heroImageUrl: meta.url }))
                }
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
              <input
                type="text"
                value={aboutDraft.heroImageAltText || ''}
                onChange={(e) =>
                  setAboutDraft({ ...aboutDraft, heroImageAltText: e.target.value })
                }
                placeholder="About Hero photo alt text"
                className="w-full px-3.5 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-xs"
              />
            </div>

            <div className="space-y-3">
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
              <input
                type="text"
                value={aboutDraft.editorialImageAltText || ''}
                onChange={(e) =>
                  setAboutDraft({ ...aboutDraft, editorialImageAltText: e.target.value })
                }
                placeholder="About editorial photo alt text"
                className="w-full px-3.5 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-xs"
              />
            </div>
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

          <CmsSectionActions
            sectionKeys={['about']}
            previewPath="/about"
            saving={saving}
            publishLabel="Publish About Page"
            onSaveDraft={() =>
              persistSingleSection(
                'about',
                aboutDraft,
                'draft',
                'Saved About Page draft. Click Preview Changes to view /about.',
                'About Page published live.'
              )
            }
            onPublishLive={() =>
              persistSingleSection(
                'about',
                aboutDraft,
                'publish',
                'Saved draft.',
                'About Page published live.'
              )
            }
            onAfterDiscard={() => {
              setAboutDraft(liveSections.about);
              setNotice('Discarded About Page draft.');
            }}
          />
        </div>
      )}

      {/* Our Camp Page */}
      {subTab === 'ourCamp' && (
        <div className="bg-white border border-[#1D201D]/12 p-6 md:p-8 space-y-6">
          <div>
            <h3 className="font-serif text-2xl text-[#1B3328]">
              Our Camp &amp; Experiences Page Copy
            </h3>
            <p className="text-xs text-[#6C523B] mt-1">
              Edit headings, facility highlights, and wildlife showcase headings on /our-camp and /experiences.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                Page Eyebrow Label
              </label>
              <input
                type="text"
                value={ourCampDraft.eyebrowLabel}
                onChange={(e) =>
                  setOurCampDraft({ ...ourCampDraft, eyebrowLabel: e.target.value })
                }
                className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                Page Headline
              </label>
              <input
                type="text"
                value={ourCampDraft.headline}
                onChange={(e) =>
                  setOurCampDraft({ ...ourCampDraft, headline: e.target.value })
                }
                className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
              Introduction Text
            </label>
            <textarea
              rows={2}
              value={ourCampDraft.intro}
              onChange={(e) => setOurCampDraft({ ...ourCampDraft, intro: e.target.value })}
              className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                Facilities Block Eyebrow
              </label>
              <input
                type="text"
                value={ourCampDraft.highlightsEyebrow}
                onChange={(e) =>
                  setOurCampDraft({ ...ourCampDraft, highlightsEyebrow: e.target.value })
                }
                className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                Facilities Block Headline
              </label>
              <input
                type="text"
                value={ourCampDraft.highlightsHeadline}
                onChange={(e) =>
                  setOurCampDraft({ ...ourCampDraft, highlightsHeadline: e.target.value })
                }
                className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>
          </div>

          <div className="space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-[#1B3328]">
              4 Camp Feature Cards
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {ourCampDraft.facilities.map((fac, idx) => {
                const patchFac = (patch: Partial<CampFacilityHighlight>) => {
                  setOurCampDraft((prev) => ({
                    ...prev,
                    facilities: prev.facilities.map((item, i) =>
                      i === idx ? { ...item, ...patch } : item
                    ),
                  }));
                };
                return (
                  <div
                    key={fac.id || idx}
                    className="bg-[#F6F3EC] border border-[#1D201D]/10 p-4 space-y-2.5"
                  >
                    <input
                      type="text"
                      value={fac.title}
                      onChange={(e) => patchFac({ title: e.target.value })}
                      className="w-full px-3 py-2 bg-white border border-[#1D201D]/15 text-sm font-serif"
                    />
                    <textarea
                      rows={2}
                      value={fac.description}
                      onChange={(e) => patchFac({ description: e.target.value })}
                      className="w-full px-3 py-2 bg-white border border-[#1D201D]/15 text-xs"
                    />
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2 border-t border-[#1D201D]/10">
            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                Wildlife Block Eyebrow
              </label>
              <input
                type="text"
                value={ourCampDraft.wildlifeEyebrow}
                onChange={(e) =>
                  setOurCampDraft({ ...ourCampDraft, wildlifeEyebrow: e.target.value })
                }
                className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                Wildlife Block Headline
              </label>
              <input
                type="text"
                value={ourCampDraft.wildlifeHeadline}
                onChange={(e) =>
                  setOurCampDraft({ ...ourCampDraft, wildlifeHeadline: e.target.value })
                }
                className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
              Wildlife Block Intro
            </label>
            <textarea
              rows={2}
              value={ourCampDraft.wildlifeIntro}
              onChange={(e) =>
                setOurCampDraft({ ...ourCampDraft, wildlifeIntro: e.target.value })
              }
              className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
            />
          </div>

          <CmsSectionActions
            sectionKeys={['ourCamp']}
            previewPath="/our-camp"
            saving={saving}
            publishLabel="Publish Our Camp"
            onSaveDraft={() =>
              persistSingleSection(
                'ourCamp',
                ourCampDraft,
                'draft',
                'Saved Our Camp draft. Click Preview Changes to inspect /our-camp.',
                'Our Camp page published live.'
              )
            }
            onPublishLive={() =>
              persistSingleSection(
                'ourCamp',
                ourCampDraft,
                'publish',
                'Saved draft.',
                'Our Camp page published live.'
              )
            }
            onAfterDiscard={() => {
              setOurCampDraft(liveSections.ourCamp);
              setNotice('Discarded Our Camp draft.');
            }}
          />
        </div>
      )}

      {/* Dining & Viewing Deck */}
      {subTab === 'dining' && (
        <div className="bg-white border border-[#1D201D]/12 p-6 md:p-8 space-y-5">
          <h3 className="font-serif text-2xl text-[#1B3328]">Viewing Deck &amp; Dining</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                Eyebrow Label
              </label>
              <input
                type="text"
                value={diningDraft.eyebrowLabel || ''}
                onChange={(e) =>
                  setDiningDraft({ ...diningDraft, eyebrowLabel: e.target.value })
                }
                className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>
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
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="space-y-2.5">
              <MediaUploader
                folder="dining"
                acceptedKinds="image"
                multiple
                label="Viewing Deck & Dining Hero Photograph(s)"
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
              <input
                type="text"
                value={diningDraft.heroImageAltText || ''}
                onChange={(e) =>
                  setDiningDraft({ ...diningDraft, heroImageAltText: e.target.value })
                }
                placeholder="Viewing Deck photo alt text"
                className="w-full px-3.5 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-xs"
              />
            </div>

            <div className="space-y-2.5">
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
              <input
                type="text"
                value={diningDraft.secondaryImageAltText || ''}
                onChange={(e) =>
                  setDiningDraft({ ...diningDraft, secondaryImageAltText: e.target.value })
                }
                placeholder="Dining secondary photo alt text"
                className="w-full px-3.5 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-xs"
              />
            </div>
          </div>

          <MultiPhotoListEditor
            title="Dining Multi-Photo Collection"
            imageUrls={diningDraft.imageUrls || []}
            folder="dining"
            canEdit={canManageContent}
            coverLabel="Lead"
            emptyMessage="Optional: upload multiple viewing deck and dining photographs above."
            onChange={(nextUrls) =>
              setDiningDraft((prev) => ({ ...prev, imageUrls: nextUrls }))
            }
          />

          <div>
            <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
              Introduction (Also Displayed Beside Viewing Deck on Homepage)
            </label>
            <textarea
              rows={2}
              value={diningDraft.intro}
              onChange={(e) => setDiningDraft({ ...diningDraft, intro: e.target.value })}
              className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                Atmosphere Label &amp; Title
              </label>
              <input
                type="text"
                value={diningDraft.environmentLabel || ''}
                onChange={(e) =>
                  setDiningDraft({ ...diningDraft, environmentLabel: e.target.value })
                }
                className="w-full px-3 py-1.5 mb-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-xs uppercase"
              />
              <input
                type="text"
                value={diningDraft.environmentTitle}
                onChange={(e) =>
                  setDiningDraft({ ...diningDraft, environmentTitle: e.target.value })
                }
                className="w-full px-3 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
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
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                Cuisine Label &amp; Title
              </label>
              <input
                type="text"
                value={diningDraft.mealInformationLabel || ''}
                onChange={(e) =>
                  setDiningDraft({ ...diningDraft, mealInformationLabel: e.target.value })
                }
                className="w-full px-3 py-1.5 mb-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-xs uppercase"
              />
              <input
                type="text"
                value={diningDraft.mealInformationTitle}
                onChange={(e) =>
                  setDiningDraft({ ...diningDraft, mealInformationTitle: e.target.value })
                }
                className="w-full px-3 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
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
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                Private Tables Label &amp; Title
              </label>
              <input
                type="text"
                value={diningDraft.arrangementsLabel || ''}
                onChange={(e) =>
                  setDiningDraft({ ...diningDraft, arrangementsLabel: e.target.value })
                }
                className="w-full px-3 py-1.5 mb-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-xs uppercase"
              />
              <input
                type="text"
                value={diningDraft.arrangementsTitle}
                onChange={(e) =>
                  setDiningDraft({ ...diningDraft, arrangementsTitle: e.target.value })
                }
                className="w-full px-3 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                Dining Arrangements Note
              </label>
              <textarea
                rows={3}
                value={diningDraft.arrangementsNote}
                onChange={(e) =>
                  setDiningDraft({ ...diningDraft, arrangementsNote: e.target.value })
                }
                className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>
          </div>

          <CmsSectionActions
            sectionKeys={['dining']}
            previewPath="/dining"
            saving={saving}
            publishLabel="Publish Dining & Viewing Deck"
            onSaveDraft={() =>
              persistSingleSection(
                'dining',
                diningDraft,
                'draft',
                'Saved Viewing Deck & Dining draft. Click Preview Changes to inspect /dining.',
                'Viewing Deck & Dining published live.'
              )
            }
            onPublishLive={() =>
              persistSingleSection(
                'dining',
                diningDraft,
                'publish',
                'Saved draft.',
                'Viewing Deck & Dining published live.'
              )
            }
            onAfterDiscard={() => {
              setDiningDraft(liveSections.dining);
              setNotice('Discarded Dining draft.');
            }}
          />
        </div>
      )}

      {/* Location & Verified Coordinates */}
      {subTab === 'location' && (
        <div className="bg-white border border-[#1D201D]/12 p-6 md:p-8 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h3 className="font-serif text-2xl text-[#1B3328]">
              Location, Verified Coordinates &amp; Camp Views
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
                Location Page Eyebrow
              </label>
              <input
                type="text"
                value={locationDraft.eyebrowLabel || ''}
                onChange={(e) =>
                  setLocationDraft({ ...locationDraft, eyebrowLabel: e.target.value })
                }
                className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>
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
                Location Summary Description
              </label>
              <input
                type="text"
                value={locationDraft.regionDescription}
                onChange={(e) =>
                  setLocationDraft({ ...locationDraft, regionDescription: e.target.value })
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
            <div className="md:col-span-2">
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                Official Google Maps Share Link (Get Directions Target)
              </label>
              <input
                type="url"
                value={locationDraft.mapsUrl || ''}
                onChange={(e) =>
                  setLocationDraft({ ...locationDraft, mapsUrl: e.target.value })
                }
                placeholder="https://maps.app.goo.gl/xxoKzDMUZTGYNUCm8?g_st=aw"
                className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start pt-2 border-t border-[#1D201D]/10">
            <MediaUploader
              folder="content"
              acceptedKinds="image"
              label="Homepage Location Feature Photograph"
              helperText="Displayed alongside OUR LOCATION on the homepage."
              currentUrl={locationDraft.homeImageUrl || ''}
              currentMediaType="image"
              canUpload={canManageContent}
              onMediaReady={(meta) =>
                setLocationDraft((prev) => ({ ...prev, homeImageUrl: meta.url }))
              }
              onExternalUrlChange={(nextUrl) =>
                setLocationDraft((prev) => ({ ...prev, homeImageUrl: nextUrl }))
              }
              onRemove={() => setLocationDraft((prev) => ({ ...prev, homeImageUrl: '' }))}
            />
            <div className="space-y-4">
              <div>
                <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                  Homepage Location Photo Alt Text
                </label>
                <input
                  type="text"
                  value={locationDraft.homeImageAltText || ''}
                  onChange={(e) =>
                    setLocationDraft({ ...locationDraft, homeImageAltText: e.target.value })
                  }
                  className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                  Homepage Location Photo Caption
                </label>
                <input
                  type="text"
                  value={locationDraft.homeImageCaption || ''}
                  onChange={(e) =>
                    setLocationDraft({ ...locationDraft, homeImageCaption: e.target.value })
                  }
                  className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
                />
              </div>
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

          <CmsSectionActions
            sectionKeys={['location']}
            previewPath="/location"
            saving={saving}
            publishLabel="Publish Location Details"
            onSaveDraft={() =>
              persistSingleSection(
                'location',
                locationDraft,
                'draft',
                'Saved Location draft. Click Preview Changes to inspect /location.',
                'Location & coordinate details published live.'
              )
            }
            onPublishLive={() =>
              persistSingleSection(
                'location',
                locationDraft,
                'publish',
                'Saved draft.',
                'Location & coordinate details published live.'
              )
            }
            onAfterDiscard={() => {
              setLocationDraft(liveSections.location);
              setNotice('Discarded Location draft.');
            }}
          />
        </div>
      )}

      {/* Contact Channels & Page Headings */}
      {subTab === 'contact' && (
        <div className="bg-white border border-[#1D201D]/12 p-6 md:p-8 space-y-5">
          <h3 className="font-serif text-2xl text-[#1B3328]">
            Official Camp Contact Information &amp; Booking Page
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                Contact Page Eyebrow
              </label>
              <input
                type="text"
                value={contactDraft.eyebrowLabel || ''}
                onChange={(e) =>
                  setContactDraft({ ...contactDraft, eyebrowLabel: e.target.value })
                }
                className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                Contact Page Headline
              </label>
              <input
                type="text"
                value={contactDraft.pageHeadline || ''}
                onChange={(e) =>
                  setContactDraft({ ...contactDraft, pageHeadline: e.target.value })
                }
                className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                Enquiry Form Heading
              </label>
              <input
                type="text"
                value={contactDraft.formTitle || ''}
                onChange={(e) =>
                  setContactDraft({ ...contactDraft, formTitle: e.target.value })
                }
                className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                Enquiry Form Subtitle
              </label>
              <input
                type="text"
                value={contactDraft.formSubtitle || ''}
                onChange={(e) =>
                  setContactDraft({ ...contactDraft, formSubtitle: e.target.value })
                }
                className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>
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
                placeholder="info@manjarowildlife.com"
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

          <CmsSectionActions
            sectionKeys={['contact']}
            previewPath="/contact"
            saving={saving}
            publishLabel="Publish Contact Details"
            onSaveDraft={() =>
              persistSingleSection(
                'contact',
                contactDraft,
                'draft',
                'Saved Contact draft. Click Preview Changes to inspect /contact.',
                'Official contact channels published live.'
              )
            }
            onPublishLive={() =>
              persistSingleSection(
                'contact',
                contactDraft,
                'publish',
                'Saved draft.',
                'Official contact channels published live.'
              )
            }
            onAfterDiscard={() => {
              setContactDraft(liveSections.contact);
              setNotice('Discarded Contact draft.');
            }}
          />
        </div>
      )}
    </div>
  );
};
