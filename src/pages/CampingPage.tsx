import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, MapPin, MessageCircle, Tent } from 'lucide-react';
import { useCampData } from '../contexts/CampDataContext';
import { CAMP_ASSETS, VIEWING_DECK_KILIMANJARO_URL } from '../lib/defaults';
import { sanitizeMediaUrl } from '../lib/firebase';
import { buildWhatsAppUrl } from '../lib/whatsapp';
import { EditorialPhotoCard } from '../components/EditorialPhotoCard';
import { PhotoDetailItem, PhotoDetailModal } from '../components/PhotoDetailModal';
import { CampingRateItem } from '../types/cms';
import { FloatingReveal, FloatingWords, LUXURY_EASE, SCROLL_VIEWPORT } from '../components/FloatingText';
import { motion, useReducedMotion } from 'motion/react';

function formatCampingRateLabel(item: CampingRateItem): string {
  if (item.rateDisplay && item.rateDisplay.trim()) {
    return item.rateDisplay.trim();
  }
  if (typeof item.nightlyRate === 'number' && Number.isFinite(item.nightlyRate) && item.nightlyRate > 0) {
    return `${item.currency || 'USD'} ${item.nightlyRate.toLocaleString()} / night`;
  }
  return 'Rates on request';
}

export const CampingPage: React.FC = () => {
  const { campingRates, gallery, location, contact } = useCampData();
  const prefersReducedMotion = useReducedMotion();
  const [activeDetail, setActiveDetail] = useState<PhotoDetailItem | null>(null);
  const whatsappHref = buildWhatsAppUrl(contact.whatsappNumber);

  const publishedCampingRates = useMemo(
    () => campingRates.filter((item) => item.published),
    [campingRates]
  );

  const campingPhoto = useMemo(() => {
    const facilityImg = sanitizeMediaUrl(location.facilitiesImageUrls?.[0]);
    if (facilityImg) return facilityImg;
    const ownerPhoto = gallery.find(
      (item) =>
        !item.id.startsWith('default-') &&
        item.published &&
        item.mediaType === 'image' &&
        (item.category === 'Camp Environment' || item.category === 'Accommodation')
    );
    return sanitizeMediaUrl(ownerPhoto?.url) || CAMP_ASSETS.luxuryTent;
  }, [location.facilitiesImageUrls, gallery]);

  const deckPhoto = useMemo(() => {
    const vpImg = sanitizeMediaUrl(location.viewpointsImageUrls?.[0]);
    return vpImg || VIEWING_DECK_KILIMANJARO_URL;
  }, [location.viewpointsImageUrls]);

  return (
    <div className="pt-16 md:pt-[72px] bg-[#F6F3EC] text-[#1D201D]">
      {/* Header */}
      <section className="py-14 md:py-20 bg-[#FAF8F3] border-b border-[#1D201D]/10">
        <div className="max-w-[1440px] mx-auto px-6 md:px-12 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-6 space-y-5">
            <FloatingReveal immediate delay={0}>
              <div className="inline-flex items-center gap-2 text-xs font-medium tracking-[0.24em] uppercase text-[#6C523B]">
                <Tent className="w-3.5 h-3.5" aria-hidden="true" />
                <span>CAMPING IN AMBOSELI NATIONAL PARK</span>
              </div>
            </FloatingReveal>
            <FloatingWords
              as="h1"
              immediate
              delay={0.07}
              text="Amboseli Camping Site"
              className="font-serif font-normal text-4xl md:text-6xl text-[#1B3328] leading-[1.06] tracking-[0.02em] text-balance"
            />
            <div className="w-12 h-px bg-[#C5A267]/65" aria-hidden="true" />
            <FloatingReveal immediate delay={0.16}>
              <p className="text-base md:text-lg text-[#1D201D]/80 leading-[1.7] max-w-xl">
                Stay beneath open African skies at AMBOSELI MANJARO — Game Lodge &amp; Camping Site,
                positioned inside Amboseli National Park, approximately 7 minutes&apos; drive from
                Amboseli National Park Gate, with clear views of Mount Kilimanjaro from within camp.
              </p>
            </FloatingReveal>
            <FloatingReveal immediate delay={0.22}>
              <div className="flex flex-wrap items-center gap-3.5 pt-2">
                <Link
                  to="/contact?suite=Camping"
                  className="inline-flex items-center gap-2 px-6 py-3.5 rounded-lg bg-[#1B3328] text-[#F6F3EC] text-xs font-semibold tracking-[0.18em] uppercase hover:bg-[#11211A] transition-colors"
                >
                  <span>Enquire for Camping</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>
                <Link
                  to="/rates#camping-rates"
                  className="inline-flex items-center gap-2 px-6 py-3.5 rounded-lg border border-[#1B3328]/35 text-[#1B3328] text-xs font-medium tracking-[0.18em] uppercase hover:border-[#1B3328] transition-colors"
                >
                  <span>View Rates &amp; Packages</span>
                </Link>
                {whatsappHref && (
                  <a
                    href={whatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-5 py-3.5 rounded-lg border border-[#C5A267] text-[#6C523B] text-xs font-semibold tracking-[0.16em] uppercase hover:bg-[#1B3328] hover:text-[#F6F3EC] transition-colors"
                  >
                    <MessageCircle className="w-4 h-4" aria-hidden="true" />
                    <span>WhatsApp</span>
                  </a>
                )}
              </div>
            </FloatingReveal>
          </div>

          <div className="lg:col-span-6">
            <EditorialPhotoCard
              imageUrl={campingPhoto}
              imageAlt="Camping grounds at AMBOSELI MANJARO inside Amboseli National Park"
              kicker="CAMPING GROUNDS"
              title="Designated Pitches Inside Amboseli"
              description="Open-air tented pitches and overland grounds approximately 7 minutes' drive from Amboseli National Park Gate."
              aspectClass="aspect-[16/10]"
              loading="eager"
              onReadMore={() =>
                setActiveDetail({
                  title: 'Designated Pitches Inside Amboseli',
                  category: 'Amboseli Camping Site',
                  imageUrl: campingPhoto,
                  imageUrls: location.facilitiesImageUrls,
                  description:
                    "Stay beneath open African skies at AMBOSELI MANJARO — Game Lodge & Camping Site, positioned inside Amboseli National Park, approximately 7 minutes' drive from Amboseli National Park Gate, with direct views of Mount Kilimanjaro from camp grounds.",
                  primaryAction: { label: 'Enquire for Camping', to: '/contact?suite=Camping' },
                  secondaryAction: { label: 'Camping Rates', to: '/rates#camping-rates' },
                })
              }
            />
          </div>
        </div>
      </section>

      {/* Camp Grounds Highlights */}
      <section className="py-14 md:py-20 bg-[#F6F3EC] border-b border-[#1D201D]/10">
        <div className="max-w-[1440px] mx-auto px-6 md:px-12 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-5">
            <EditorialPhotoCard
              imageUrl={deckPhoto}
              imageAlt="Evening Viewing Deck at Amboseli Manjaro with Mount Kilimanjaro view"
              kicker="VIEWING DECK & GROUNDS"
              title="Sunset Views Across Amboseli"
              description="Access to our elevated Viewing Deck overlooking Amboseli savannah with daily camp meals available."
              aspectClass="aspect-[16/11]"
              onReadMore={() =>
                setActiveDetail({
                  title: 'Sunset Views Across Amboseli',
                  category: 'Viewing Deck & Camp Facilities',
                  imageUrl: deckPhoto,
                  imageUrls: location.viewpointsImageUrls,
                  description:
                    'Designed for independent safari travellers, overland expeditions, and nature photographers seeking direct early-morning game drive access without leaving Amboseli National Park.',
                  primaryAction: { label: 'Dining & Viewing Deck', to: '/dining' },
                  secondaryAction: { label: 'Enquire for Camping', to: '/contact?suite=Camping' },
                })
              }
            />
          </div>

          <div className="lg:col-span-7 space-y-6">
            <div>
              <FloatingReveal delay={0}>
                <p className="text-xs font-medium tracking-[0.22em] uppercase text-[#6C523B] mb-2">
                  AMBOSELI CAMPING EXPERIENCE
                </p>
              </FloatingReveal>
              <FloatingWords
                as="h2"
                delay={0.07}
                text="Inside the Park, With Camp Facilities"
                className="font-serif text-3xl md:text-4xl text-[#1B3328] mb-3"
              />
              <FloatingReveal delay={0.16}>
                <p className="text-sm md:text-base text-[#1D201D]/80 leading-[1.7] max-w-2xl">
                  Designed for independent safari travellers, overland expeditions, and nature
                  photographers seeking direct early-morning game drive access without leaving
                  Amboseli National Park.
                </p>
              </FloatingReveal>
            </div>

            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm text-[#1D201D]/85">
              {[
                "Approximately 7 minutes' drive from Amboseli National Park Gate",
                'Direct views of Mount Kilimanjaro from within camp grounds',
                'Access to Evenings at the Viewing Deck overlooking Amboseli',
                'Fresh camp meals prepared daily on advance arrangement',
              ].map((point, idx) => (
                <FloatingReveal
                  as="li"
                  key={point}
                  delay={0.12 + idx * 0.05}
                  yOffset={14}
                  className="rounded-xl bg-[#FAF8F3] border border-[#1D201D]/10 p-4 flex items-start gap-3"
                >
                  <Check className="w-4 h-4 text-[#1B3328] mt-0.5 shrink-0" aria-hidden="true" />
                  <span>{point}</span>
                </FloatingReveal>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Camping Rates Table / Cards */}
      <section className="py-14 md:py-20 bg-[#EFEAE0]">
        <div className="max-w-[1440px] mx-auto px-6 md:px-12">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
            <div>
              <FloatingReveal delay={0}>
                <p className="text-xs font-medium tracking-[0.22em] uppercase text-[#6C523B] mb-2">
                  CAMPING TARIFFS
                </p>
              </FloatingReveal>
              <FloatingWords
                as="h2"
                delay={0.07}
                text="Published Camping Options"
                className="font-serif text-3xl md:text-4xl text-[#1B3328]"
              />
            </div>
            <FloatingReveal delay={0.14}>
              <Link
                to="/rates"
                className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.16em] uppercase text-[#1B3328] hover:text-[#6C523B]"
              >
                <span>All Rates &amp; Safari Packages</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </FloatingReveal>
          </div>

          {publishedCampingRates.length === 0 ? (
            <FloatingReveal delay={0.1}>
              <div className="rounded-2xl bg-[#FAF8F3] border border-[#1D201D]/12 p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div className="space-y-2 max-w-2xl">
                  <div className="flex items-center gap-2 text-xs tracking-[0.16em] uppercase text-[#6C523B]">
                    <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Approximately 7 minutes&apos; drive from Amboseli National Park Gate</span>
                  </div>
                  <p className="font-serif text-2xl text-[#1B3328]">Camping Rates on Request</p>
                  <p className="text-sm text-[#1D201D]/75 leading-relaxed">
                    Contact our team directly with your arrival dates, number of campers, and vehicle
                    or pitch requirements for confirmed availability and camping rates.
                  </p>
                </div>
                <Link
                  to="/contact?suite=Camping"
                  className="inline-flex items-center gap-2 px-6 py-3.5 rounded-lg bg-[#1B3328] text-[#F6F3EC] text-xs font-semibold tracking-[0.18em] uppercase hover:bg-[#11211A] whitespace-nowrap shrink-0"
                >
                  <span>Request Camping Dates</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>
              </div>
            </FloatingReveal>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {publishedCampingRates.map((item, idx) => (
                <motion.article
                  key={item.id}
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={SCROLL_VIEWPORT}
                  transition={{
                    duration: 0.6,
                    delay: Math.min(idx * 0.06, 0.2),
                    ease: LUXURY_EASE,
                  }}
                  className="rounded-2xl bg-[#FAF8F3] border border-[#1D201D]/12 p-6 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="font-serif text-2xl text-[#1B3328]">{item.name}</h3>
                      <span
                        translate="no"
                        className="notranslate font-mono text-xs font-semibold text-[#1B3328] tabular-nums shrink-0 pt-1"
                      >
                        {formatCampingRateLabel(item)}
                      </span>
                    </div>
                    {item.included && (
                      <p className="text-sm text-[#1D201D]/80 leading-relaxed">{item.included}</p>
                    )}
                    {item.notes && <p className="text-xs text-[#6C523B]">{item.notes}</p>}
                  </div>
                  <Link
                    to={`/contact?suite=${encodeURIComponent(item.name)}`}
                    className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.16em] uppercase text-[#1B3328] hover:text-[#6C523B]"
                  >
                    <span>Book / Enquire</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </Link>
                </motion.article>
              ))}
            </div>
          )}
        </div>
      </section>

      <PhotoDetailModal item={activeDetail} onClose={() => setActiveDetail(null)} />
    </div>
  );
};
