import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, MapPin, MessageCircle, Tent } from 'lucide-react';
import { useCampData } from '../contexts/CampDataContext';
import { CAMP_ASSETS, VIEWING_DECK_KILIMANJARO_URL } from '../lib/defaults';
import { sanitizeMediaUrl } from '../lib/firebase';
import { buildWhatsAppUrl } from '../lib/whatsapp';
import { SafeImage } from '../components/SafeImage';
import { CampingRateItem } from '../types/cms';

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
    <div className="pt-16 bg-[#F6F3EC] text-[#1D201D]">
      {/* Header */}
      <section className="py-14 md:py-20 bg-[#FAF8F3] border-b border-[#1D201D]/10">
        <div className="max-w-[1440px] mx-auto px-6 md:px-12 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-6 space-y-5">
            <div className="inline-flex items-center gap-2 text-xs font-medium tracking-[0.24em] uppercase text-[#6C523B]">
              <Tent className="w-3.5 h-3.5" aria-hidden="true" />
              <span>CAMPING IN AMBOSELI NATIONAL PARK</span>
            </div>
            <h1 className="font-serif font-normal text-4xl md:text-6xl text-[#1B3328] leading-[1.06] tracking-[0.02em] text-balance">
              Amboseli Camping Site
            </h1>
            <p className="text-base md:text-lg text-[#1D201D]/80 leading-[1.7] max-w-xl">
              Stay beneath open African skies at AMBOSELI MANJARO — Game Lodge &amp; Camping Site,
              positioned inside Amboseli National Park just 3 km from the park main gate, with
              clear views of Mount Kilimanjaro from within camp.
            </p>
            <div className="flex flex-wrap items-center gap-3.5 pt-2">
              <Link
                to="/contact?suite=Camping"
                className="inline-flex items-center gap-2 px-6 py-3.5 bg-[#1B3328] text-[#F6F3EC] text-xs font-semibold tracking-[0.18em] uppercase hover:bg-[#11211A] transition-colors"
              >
                <span>Enquire for Camping</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
              <Link
                to="/rates#camping-rates"
                className="inline-flex items-center gap-2 px-6 py-3.5 border border-[#1B3328]/35 text-[#1B3328] text-xs font-medium tracking-[0.18em] uppercase hover:border-[#1B3328] transition-colors"
              >
                <span>View Rates &amp; Packages</span>
              </Link>
              {whatsappHref && (
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-5 py-3.5 border border-[#C5A267] text-[#6C523B] text-xs font-semibold tracking-[0.16em] uppercase hover:bg-[#1B3328] hover:text-[#F6F3EC] transition-colors"
                >
                  <MessageCircle className="w-4 h-4" aria-hidden="true" />
                  <span>WhatsApp</span>
                </a>
              )}
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="aspect-[16/10] overflow-hidden bg-[#E8DFCE] shadow-[0_22px_54px_-18px_rgba(17,33,26,0.22)]">
              <SafeImage
                src={campingPhoto}
                alt="Camping grounds at AMBOSELI MANJARO inside Amboseli National Park"
                fallbackTitle="AMBOSELI MANJARO Camping Site"
                loading="eager"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Camp Grounds Highlights */}
      <section className="py-14 md:py-20 bg-[#F6F3EC] border-b border-[#1D201D]/10">
        <div className="max-w-[1440px] mx-auto px-6 md:px-12 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-5">
            <div className="aspect-[16/11] overflow-hidden bg-[#E8DFCE] shadow-[0_20px_48px_-18px_rgba(17,33,26,0.2)]">
              <SafeImage
                src={deckPhoto}
                alt="Evening Viewing Deck at Amboseli Manjaro with Mount Kilimanjaro view"
                fallbackTitle="Viewing Deck"
                className="w-full h-full object-cover"
              />
            </div>
          </div>

          <div className="lg:col-span-7 space-y-6">
            <div>
              <p className="text-xs font-medium tracking-[0.22em] uppercase text-[#6C523B] mb-2">
                AMBOSELI CAMPING EXPERIENCE
              </p>
              <h2 className="font-serif text-3xl md:text-4xl text-[#1B3328] mb-3">
                Inside the Park, With Camp Facilities
              </h2>
              <p className="text-sm md:text-base text-[#1D201D]/80 leading-[1.7] max-w-2xl">
                Designed for independent safari travellers, overland expeditions, and nature
                photographers seeking direct early-morning game drive access without leaving
                Amboseli National Park.
              </p>
            </div>

            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm text-[#1D201D]/85">
              {[
                'Located 3 km from the Amboseli National Park main gate',
                'Direct views of Mount Kilimanjaro from within camp grounds',
                'Access to Evenings at the Viewing Deck overlooking Amboseli',
                'Fresh camp meals prepared daily on advance arrangement',
              ].map((point) => (
                <li
                  key={point}
                  className="bg-[#FAF8F3] border border-[#1D201D]/10 p-4 flex items-start gap-3"
                >
                  <Check className="w-4 h-4 text-[#1B3328] mt-0.5 shrink-0" aria-hidden="true" />
                  <span>{point}</span>
                </li>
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
              <p className="text-xs font-medium tracking-[0.22em] uppercase text-[#6C523B] mb-2">
                CAMPING TARIFFS
              </p>
              <h2 className="font-serif text-3xl md:text-4xl text-[#1B3328]">
                Published Camping Options
              </h2>
            </div>
            <Link
              to="/rates"
              className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.16em] uppercase text-[#1B3328] hover:text-[#6C523B]"
            >
              <span>All Rates &amp; Safari Packages</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>

          {publishedCampingRates.length === 0 ? (
            <div className="bg-[#FAF8F3] border border-[#1D201D]/12 p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="space-y-2 max-w-2xl">
                <div className="flex items-center gap-2 text-xs tracking-[0.16em] uppercase text-[#6C523B]">
                  <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>3 km from Amboseli Park Gate</span>
                </div>
                <p className="font-serif text-2xl text-[#1B3328]">Camping Rates on Request</p>
                <p className="text-sm text-[#1D201D]/75 leading-relaxed">
                  Contact our team directly with your arrival dates, number of campers, and vehicle
                  or pitch requirements for confirmed availability and camping rates.
                </p>
              </div>
              <Link
                to="/contact?suite=Camping"
                className="inline-flex items-center gap-2 px-6 py-3.5 bg-[#1B3328] text-[#F6F3EC] text-xs font-semibold tracking-[0.18em] uppercase hover:bg-[#11211A] whitespace-nowrap shrink-0"
              >
                <span>Request Camping Dates</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {publishedCampingRates.map((item) => (
                <article
                  key={item.id}
                  className="bg-[#FAF8F3] border border-[#1D201D]/12 p-6 flex flex-col justify-between gap-4"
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
                </article>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
