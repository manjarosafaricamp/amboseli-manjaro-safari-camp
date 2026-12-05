import React from 'react';
import { Link } from 'react-router-dom';
import { MapPin, MessageCircle, Navigation } from 'lucide-react';
import { useCampData } from '../contexts/CampDataContext';
import { resolveCampMapsHref } from './AmboseliMap';
import { buildWhatsAppUrl } from '../lib/whatsapp';

export const Footer: React.FC = () => {
  const { contact, location, footer } = useCampData();
  const whatsappHref = buildWhatsAppUrl(contact.whatsappNumber);
  const mapsHref = resolveCampMapsHref(location);

  return (
    <footer className="bg-[#11211A] text-[#E8E1D3] border-t border-[#C5A267]/20">
      <div className="max-w-[1440px] mx-auto px-6 md:px-12 py-12 md:py-16">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 pb-10 border-b border-[#E8E1D3]/10">
          <div className="md:col-span-5 space-y-4">
            <p
              translate="no"
              className="font-serif text-2xl md:text-3xl tracking-[0.08em] uppercase text-[#F6F3EC] notranslate"
            >
              {footer.brandTitle || 'AMBOSELI MANJARO'}
            </p>
            <p
              translate="no"
              className="text-xs tracking-[0.2em] uppercase text-[#C5A267] notranslate"
            >
              {footer.brandSubtitle || 'Game Lodge & Camping Site'}
            </p>
            {footer.secondaryBrand && (
              <p
                translate="no"
                className="text-xs tracking-[0.18em] uppercase text-[#E8E1D3]/70 notranslate"
              >
                {footer.secondaryBrand}
              </p>
            )}
            <p className="text-sm text-[#E8E1D3]/75 max-w-md leading-relaxed pt-2">
              {location.regionDescription}
            </p>
            <div className="pt-1 flex flex-wrap items-center gap-4 text-xs">
              <a
                href={mapsHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-[#C5A267] hover:text-[#F6F3EC] underline underline-offset-4 transition-colors"
              >
                <Navigation className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Get Directions on Google Maps</span>
              </a>
              <Link
                to="/location"
                className="inline-flex items-center gap-1.5 text-[#E8E1D3]/80 hover:text-[#F6F3EC] transition-colors"
              >
                <MapPin className="w-3.5 h-3.5 text-[#C5A267]" aria-hidden="true" />
                <span>View Location Map</span>
              </Link>
            </div>
          </div>

          <div className="md:col-span-3 space-y-3">
            <h3 className="text-xs tracking-[0.18em] uppercase text-[#C5A267] mb-4">
              {footer.exploreHeading || 'Explore'}
            </h3>
            <ul className="space-y-2.5 text-sm text-[#E8E1D3]/80">
              {footer.exploreLinks.map((item) => (
                <li key={`${item.to}-${item.label}`}>
                  <Link to={item.to} className="hover:text-[#F6F3EC] transition-colors">
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="md:col-span-4 space-y-3">
            <h3 className="text-xs tracking-[0.18em] uppercase text-[#C5A267] mb-4">
              {footer.enquiriesHeading || 'Reservations & Enquiries'}
            </h3>
            <div className="space-y-2.5 text-sm text-[#E8E1D3]/80">
              <p>
                <span className="text-[#E8E1D3]/50 mr-2">Email:</span>
                <a
                  href={`mailto:${contact.officialEmail}`}
                  translate="no"
                  className="hover:text-[#F6F3EC] underline decoration-[#C5A267]/40 underline-offset-4 notranslate"
                >
                  {contact.officialEmail}
                </a>
              </p>
              {contact.officialPhone && (
                <p>
                  <span className="text-[#E8E1D3]/50 mr-2">Telephone:</span>
                  <a
                    href={`tel:${contact.officialPhone}`}
                    translate="no"
                    className="hover:text-[#F6F3EC] notranslate tabular-nums"
                  >
                    {contact.officialPhone}
                  </a>
                </p>
              )}
              {whatsappHref && (
                <p>
                  <span className="text-[#E8E1D3]/50 mr-2">WhatsApp:</span>
                  <a
                    href={whatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    translate="no"
                    className="hover:text-[#F6F3EC] underline decoration-[#C5A267]/40 underline-offset-4 notranslate tabular-nums"
                  >
                    {contact.whatsappNumber}
                  </a>
                </p>
              )}
              <div className="pt-4 flex flex-wrap gap-2.5">
                <Link
                  to="/reserve"
                  className="inline-flex items-center px-5 py-2.5 rounded-lg bg-[#1B3328] border border-[#C5A267]/55 text-xs font-medium tracking-[0.16em] uppercase text-[#F6F3EC] hover:bg-[#C5A267] hover:text-[#11211A] transition-colors whitespace-nowrap"
                >
                  Reserve &amp; Pay
                </Link>
                <Link
                  to="/booking/track"
                  className="inline-flex items-center px-5 py-2.5 rounded-lg border border-[#E8E1D3]/30 text-xs tracking-[0.16em] uppercase text-[#F6F3EC] hover:border-[#C5A267] hover:text-[#C5A267] transition-colors whitespace-nowrap"
                >
                  Check Reservation
                </Link>
                <Link
                  to="/contact"
                  className="inline-flex items-center px-5 py-2.5 rounded-lg border border-[#C5A267]/55 text-xs tracking-[0.16em] uppercase text-[#F6F3EC] hover:bg-[#C5A267] hover:text-[#11211A] transition-colors whitespace-nowrap"
                >
                  Booking Enquiry
                </Link>
                <a
                  href={mapsHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg border border-[#E8E1D3]/30 text-xs tracking-[0.16em] uppercase text-[#F6F3EC] hover:border-[#C5A267] hover:text-[#C5A267] transition-colors whitespace-nowrap"
                >
                  <Navigation className="w-3.5 h-3.5 text-[#C5A267]" aria-hidden="true" />
                  <span>Get Directions</span>
                </a>
                {whatsappHref && (
                  <a
                    href={whatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#C5A267] text-[#11211A] text-xs font-semibold tracking-[0.16em] uppercase hover:bg-[#D7B882] transition-colors whitespace-nowrap"
                  >
                    <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>WhatsApp</span>
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="pt-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#E8E1D3]/55">
          <p>
            © <span className="notranslate" translate="no">{new Date().getFullYear()}</span>{' '}
            <span className="notranslate" translate="no">
              AMBOSELI MANJARO – Game Lodge &amp; Camping Site
            </span>{' '}
            ·{' '}
            <span className="notranslate" translate="no">
              Manjaro Wildlife Eco Camp
            </span>
            .
          </p>
          <div className="flex items-center gap-6">
            {footer.bottomLinks.map((item, idx) => (
              <React.Fragment key={`${item.to}-${item.label}`}>
                {idx > 0 && <span aria-hidden="true">·</span>}
                <Link to={item.to} className="hover:text-[#E8E1D3] transition-colors">
                  {item.label}
                </Link>
              </React.Fragment>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
};
