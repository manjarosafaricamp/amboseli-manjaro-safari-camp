import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Mail, MapPin, MessageCircle, Navigation, Phone } from 'lucide-react';
import { useCampData } from '../contexts/CampDataContext';
import { AmboseliMap, resolveCampMapsHref } from '../components/AmboseliMap';
import { buildWhatsAppUrl } from '../lib/whatsapp';
import { VALIDATION_LIMITS } from '../types/cms';
import { FloatingReveal, FloatingWords } from '../components/FloatingText';

export const ContactPage: React.FC = () => {
  const { contact, location, accommodations, submitEnquiry } = useCampData();
  const [searchParams] = useSearchParams();
  const initialSuite = searchParams.get('suite') || '';

  const publishedSuites = accommodations.filter((a) => a.published);

  const [guestName, setGuestName] = useState('');
  const [email, setEmail] = useState('');
  const [telephone, setTelephone] = useState('');
  const [arrivalDate, setArrivalDate] = useState('');
  const [departureDate, setDepartureDate] = useState('');
  const [adults, setAdults] = useState(2);
  const [children, setChildren] = useState(0);
  const [accommodationPreference, setAccommodationPreference] = useState(initialSuite);
  const [specialRequests, setSpecialRequests] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);

  useEffect(() => {
    if (initialSuite) {
      setAccommodationPreference(initialSuite);
    }
  }, [initialSuite]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (guestName.trim().length < 2) {
      setErrorMsg('Please enter your full name.');
      return;
    }
    if (!VALIDATION_LIMITS.EMAIL_REGEX.test(email.trim())) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }
    if (telephone.trim().length < 5) {
      setErrorMsg('Please enter a valid telephone or WhatsApp number.');
      return;
    }
    if (!VALIDATION_LIMITS.DATE_REGEX.test(arrivalDate) || !VALIDATION_LIMITS.DATE_REGEX.test(departureDate)) {
      setErrorMsg('Please select both arrival and departure dates.');
      return;
    }
    if (departureDate <= arrivalDate) {
      setErrorMsg('Departure date must be after your arrival date.');
      return;
    }

    setSubmitting(true);
    try {
      const refId = await submitEnquiry({
        guestName,
        email,
        telephone,
        arrivalDate,
        departureDate,
        adults: Number(adults) || 1,
        children: Number(children) || 0,
        accommodationPreference: accommodationPreference || 'Management Recommendation',
        specialRequests,
      });
      try {
        await fetch('/api/enquiries/notify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            enquiryReference: refId,
            guestName,
            email,
            telephone,
            arrivalDate,
            departureDate,
            adults: Number(adults) || 1,
            children: Number(children) || 0,
            accommodationPreference: accommodationPreference || 'Management Recommendation',
            specialRequests,
          }),
        });
      } catch {
        // Enquiry is safely persisted in Firestore; email relay is optional when unconfigured.
      }
      setSubmittedRef(refId);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? `Unable to submit enquiry right now. Please try again or email us directly at ${contact.officialEmail}.`
          : 'Submission failed.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const whatsappHref = buildWhatsAppUrl(contact.whatsappNumber);
  const mapsHref = resolveCampMapsHref(location);

  return (
    <div className="pt-16 md:pt-[72px] bg-[#F6F3EC] text-[#1D201D]">
      <section className="py-16 md:py-24 border-b border-[#1D201D]/10">
        <div className="max-w-[1440px] mx-auto px-6 md:px-12">
          <FloatingReveal immediate delay={0}>
            <p className="text-xs font-medium tracking-[0.24em] uppercase text-[#6C523B] mb-4">
              {contact.eyebrowLabel || 'AMBOSELI MANJARO · BOOKING & CONTACT'}
            </p>
          </FloatingReveal>
          <FloatingWords
            as="h1"
            immediate
            delay={0.07}
            text={contact.pageHeadline || 'Make a Booking Enquiry'}
            className="font-serif font-normal text-4xl md:text-6xl text-[#1B3328] max-w-3xl leading-[1.06] tracking-[0.02em] text-balance mb-5"
          />
          <div className="w-12 h-px bg-[#C5A267]/65 mb-5" aria-hidden="true" />
          <FloatingReveal immediate delay={0.16}>
            <p className="text-base md:text-lg text-[#1D201D]/80 max-w-2xl leading-[1.7]">
              {contact.responseNote}
            </p>
          </FloatingReveal>
          <FloatingReveal immediate delay={0.22}>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                to="/reserve"
                className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-lg bg-[#1B3328] text-[#F6F3EC] text-xs font-semibold tracking-[0.18em] uppercase hover:bg-[#11211A] transition-colors"
              >
                <span>Reserve &amp; Pay Online</span>
              </Link>
              <a
                href={mapsHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-lg border border-[#1B3328]/35 text-[#1B3328] text-xs font-semibold tracking-[0.18em] uppercase hover:border-[#1B3328] hover:bg-[#EFEAE0] transition-colors"
              >
                <Navigation className="w-4 h-4 text-[#C5A267]" aria-hidden="true" />
                <span>Get Directions</span>
              </a>
              {whatsappHref && (
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-lg border border-[#1B3328]/35 text-[#1B3328] text-xs font-semibold tracking-[0.18em] uppercase hover:border-[#1B3328] hover:bg-[#EFEAE0] transition-colors"
                >
                  <MessageCircle className="w-4 h-4 text-[#6C523B]" aria-hidden="true" />
                  <span>Chat with Camp on WhatsApp</span>
                </a>
              )}
            </div>
          </FloatingReveal>
        </div>
      </section>

      <section className="py-16 md:py-24">
        <div className="max-w-[1440px] mx-auto px-6 md:px-12 grid grid-cols-1 lg:grid-cols-12 gap-14">
          {/* Left: Official Contact Channels & Map */}
          <div className="lg:col-span-5 space-y-10">
            <FloatingReveal delay={0} className="rounded-2xl bg-white border border-[#1D201D]/10 p-8 space-y-6 shadow-[0_12px_32px_-20px_rgba(17,33,26,0.16)]">
              <FloatingWords
                as="h2"
                delay={0.05}
                text="Direct Camp Channels"
                className="font-serif text-2xl text-[#1B3328]"
              />

              <div className="space-y-5 text-sm">
                <div className="flex items-start gap-3 pb-4 border-b border-[#1D201D]/10">
                  <Mail className="w-4 h-4 text-[#6C523B] mt-1 shrink-0" />
                  <div>
                    <p className="text-xs tracking-[0.14em] uppercase text-[#6C523B] mb-1">
                      Official Email
                    </p>
                    <a
                      href={`mailto:${contact.officialEmail}`}
                      translate="no"
                      className="text-[#1B3328] font-medium hover:underline notranslate"
                    >
                      {contact.officialEmail}
                    </a>
                  </div>
                </div>

                {contact.officialPhone && (
                  <div className="flex items-start gap-3 pb-4 border-b border-[#1D201D]/10">
                    <Phone className="w-4 h-4 text-[#6C523B] mt-1 shrink-0" />
                    <div>
                      <p className="text-xs tracking-[0.14em] uppercase text-[#6C523B] mb-1">
                        Telephone
                      </p>
                      <a
                        href={`tel:${contact.officialPhone}`}
                        translate="no"
                        className="text-[#1B3328] font-medium hover:underline notranslate tabular-nums"
                      >
                        {contact.officialPhone}
                      </a>
                    </div>
                  </div>
                )}

                {whatsappHref && (
                  <div className="flex items-start gap-3 pb-4 border-b border-[#1D201D]/10">
                    <MessageCircle className="w-4 h-4 text-[#6C523B] mt-1 shrink-0" />
                    <div className="space-y-2">
                      <p className="text-xs tracking-[0.14em] uppercase text-[#6C523B]">
                        WhatsApp Reservations
                      </p>
                      <a
                        href={whatsappHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        translate="no"
                        className="inline-flex items-center gap-2 text-[#1B3328] font-medium hover:underline notranslate tabular-nums"
                      >
                        <span>{contact.whatsappNumber}</span>
                      </a>
                    </div>
                  </div>
                )}

                <div className="flex items-start gap-3 pb-4 border-b border-[#1D201D]/10">
                  <MapPin className="w-4 h-4 text-[#6C523B] mt-1 shrink-0" />
                  <div className="space-y-1.5">
                    <p className="text-xs tracking-[0.14em] uppercase text-[#6C523B]">
                      Camp Location
                    </p>
                    <p className="text-[#1D201D]/80">{location.regionDescription}</p>
                    <a
                      href={mapsHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-[0.12em] uppercase text-[#1B3328] underline underline-offset-4 hover:text-[#6C523B]"
                    >
                      <Navigation className="w-3.5 h-3.5 text-[#C5A267]" aria-hidden="true" />
                      <span>Open in Google Maps</span>
                    </a>
                  </div>
                </div>

                <div>
                  <p className="text-xs tracking-[0.14em] uppercase text-[#6C523B] mb-1">
                    Desk Hours
                  </p>
                  <p className="text-[#1D201D]/80">{contact.reservationHours}</p>
                </div>
              </div>
            </FloatingReveal>

            <AmboseliMap location={location} heightClass="h-[340px]" />
          </div>

          {/* Right: Booking Enquiry Form */}
          <div className="lg:col-span-7">
            <div className="rounded-2xl bg-white border border-[#1D201D]/10 p-8 md:p-12 shadow-[0_12px_32px_-20px_rgba(17,33,26,0.16)]">
              {submittedRef ? (
                <div className="py-8">
                  <CheckCircle2 className="w-10 h-10 text-[#1B3328] mb-5 stroke-[1.5]" />
                  <p className="text-xs tracking-[0.2em] uppercase text-[#6C523B] mb-2">
                    Enquiry Received · Pending Availability Review
                  </p>
                  <h2 className="font-serif text-3xl md:text-4xl text-[#1B3328] mb-4">
                    Thank You, {guestName}
                  </h2>
                  <p className="text-sm md:text-base text-[#1D201D]/80 leading-[1.7] mb-6">
                    Your booking enquiry has been recorded and sent to the Amboseli Manjaro team (
                    <a
                      href={`mailto:${contact.officialEmail}`}
                      className="text-[#1B3328] underline underline-offset-4"
                    >
                      {contact.officialEmail}
                    </a>
                    ). Submitting an enquiry requests availability and rates — your stay is
                    confirmed once our team replies in writing.
                  </p>
                  <div className="rounded-xl bg-[#F6F3EC] border border-[#1D201D]/10 p-5 text-xs space-y-1.5 mb-8 font-mono tabular-nums">
                    <p>Enquiry Reference: {submittedRef}</p>
                    <p>
                      Dates: {arrivalDate} to {departureDate}
                    </p>
                    <p>
                      Party: {adults} Adults, {children} Children
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSubmittedRef(null);
                      setSpecialRequests('');
                    }}
                    className="px-6 py-3 rounded-lg border border-[#1B3328] text-xs tracking-[0.16em] uppercase text-[#1B3328] hover:bg-[#1B3328] hover:text-[#F6F3EC] transition-colors cursor-pointer"
                  >
                    Submit Another Enquiry
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-6">
                  <div className="pb-4 border-b border-[#1D201D]/10">
                    <FloatingWords
                      as="h2"
                      delay={0.05}
                      text={contact.formTitle || 'Stay Enquiry Form'}
                      className="font-serif text-3xl text-[#1B3328] mb-1"
                    />
                    <FloatingReveal delay={0.14}>
                      <p className="text-xs text-[#6C523B]">
                        {contact.formSubtitle ||
                          'Enquiries are reviewed personally by camp management prior to reservation confirmation.'}
                      </p>
                    </FloatingReveal>
                  </div>

                  {errorMsg && (
                    <div
                      role="alert"
                      className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-900 text-sm"
                    >
                      {errorMsg}
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div>
                      <label
                        htmlFor="guestName"
                        className="block text-xs tracking-[0.14em] uppercase text-[#6C523B] mb-2"
                      >
                        Guest Name *
                      </label>
                      <input
                        id="guestName"
                        type="text"
                        required
                        maxLength={120}
                        value={guestName}
                        onChange={(e) => setGuestName(e.target.value)}
                        placeholder="Full name"
                        className="w-full px-4 py-3 rounded-lg bg-[#F6F3EC] border border-[#1D201D]/15 text-sm focus:outline-none focus:border-[#1B3328]"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="guestEmail"
                        className="block text-xs tracking-[0.14em] uppercase text-[#6C523B] mb-2"
                      >
                        Email Address *
                      </label>
                      <input
                        id="guestEmail"
                        type="email"
                        required
                        maxLength={160}
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="w-full px-4 py-3 rounded-lg bg-[#F6F3EC] border border-[#1D201D]/15 text-sm focus:outline-none focus:border-[#1B3328]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div>
                      <label
                        htmlFor="telephone"
                        className="block text-xs tracking-[0.14em] uppercase text-[#6C523B] mb-2"
                      >
                        Telephone / WhatsApp *
                      </label>
                      <input
                        id="telephone"
                        type="tel"
                        required
                        maxLength={40}
                        value={telephone}
                        onChange={(e) => setTelephone(e.target.value)}
                        placeholder="+254 ..."
                        className="w-full px-4 py-3 rounded-lg bg-[#F6F3EC] border border-[#1D201D]/15 text-sm focus:outline-none focus:border-[#1B3328]"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="accommodationPreference"
                        className="block text-xs tracking-[0.14em] uppercase text-[#6C523B] mb-2"
                      >
                        Accommodation Preference
                      </label>
                      <select
                        id="accommodationPreference"
                        value={accommodationPreference}
                        onChange={(e) => setAccommodationPreference(e.target.value)}
                        className="w-full px-4 py-3 rounded-lg bg-[#F6F3EC] border border-[#1D201D]/15 text-sm focus:outline-none focus:border-[#1B3328]"
                      >
                        <option value="">Flexible / Management Recommendation</option>
                        {publishedSuites.map((suite) => (
                          <option key={suite.id} value={suite.name}>
                            {suite.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-6">
                    <div>
                      <label
                        htmlFor="arrivalDate"
                        className="block text-xs tracking-[0.14em] uppercase text-[#6C523B] mb-2"
                      >
                        Arrival Date *
                      </label>
                      <input
                        id="arrivalDate"
                        type="date"
                        required
                        value={arrivalDate}
                        onChange={(e) => setArrivalDate(e.target.value)}
                        className="w-full px-4 py-3 rounded-lg bg-[#F6F3EC] border border-[#1D201D]/15 text-sm focus:outline-none focus:border-[#1B3328]"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="departureDate"
                        className="block text-xs tracking-[0.14em] uppercase text-[#6C523B] mb-2"
                      >
                        Departure Date *
                      </label>
                      <input
                        id="departureDate"
                        type="date"
                        required
                        value={departureDate}
                        onChange={(e) => setDepartureDate(e.target.value)}
                        className="w-full px-4 py-3 rounded-lg bg-[#F6F3EC] border border-[#1D201D]/15 text-sm focus:outline-none focus:border-[#1B3328]"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="adults"
                        className="block text-xs tracking-[0.14em] uppercase text-[#6C523B] mb-2"
                      >
                        Adults *
                      </label>
                      <input
                        id="adults"
                        type="number"
                        min={1}
                        max={30}
                        required
                        value={adults}
                        onChange={(e) => setAdults(Number(e.target.value))}
                        className="w-full px-4 py-3 rounded-lg bg-[#F6F3EC] border border-[#1D201D]/15 text-sm tabular-nums focus:outline-none focus:border-[#1B3328]"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="children"
                        className="block text-xs tracking-[0.14em] uppercase text-[#6C523B] mb-2"
                      >
                        Children
                      </label>
                      <input
                        id="children"
                        type="number"
                        min={0}
                        max={30}
                        value={children}
                        onChange={(e) => setChildren(Number(e.target.value))}
                        className="w-full px-4 py-3 rounded-lg bg-[#F6F3EC] border border-[#1D201D]/15 text-sm tabular-nums focus:outline-none focus:border-[#1B3328]"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="specialRequests"
                      className="block text-xs tracking-[0.14em] uppercase text-[#6C523B] mb-2"
                    >
                      Special Requests &amp; Itinerary Notes
                    </label>
                    <textarea
                      id="specialRequests"
                      rows={4}
                      maxLength={2000}
                      value={specialRequests}
                      onChange={(e) => setSpecialRequests(e.target.value)}
                      placeholder="Dietary notes, private safari interests, transfer requests, or celebration details..."
                      className="w-full px-4 py-3 rounded-lg bg-[#F6F3EC] border border-[#1D201D]/15 text-sm focus:outline-none focus:border-[#1B3328]"
                    />
                  </div>

                  <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <p className="text-xs text-[#1D201D]/60 max-w-sm">
                      Submission requests an availability check and does not guarantee or finalize a
                      booking.
                    </p>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="px-8 py-4 rounded-lg bg-[#1B3328] text-[#F6F3EC] text-xs font-semibold tracking-[0.18em] uppercase hover:bg-[#11211A] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {submitting ? 'Sending Enquiry...' : 'Submit Booking Enquiry'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
