import React from 'react';
import { Link } from 'react-router-dom';
import { MessageCircle } from 'lucide-react';
import { useCampData } from '../contexts/CampDataContext';
import { buildWhatsAppUrl } from '../lib/whatsapp';

export const Footer: React.FC = () => {
  const { contact, location } = useCampData();
  const whatsappHref = buildWhatsAppUrl(contact.whatsappNumber);

  return (
    <footer className="bg-[#11211A] text-[#E8E1D3] border-t border-[#C5A267]/20">
      <div className="max-w-[1440px] mx-auto px-6 md:px-12 py-16 md:py-20">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-12 pb-14 border-b border-[#E8E1D3]/10">
          <div className="md:col-span-5 space-y-4">
            <p className="font-serif text-2xl md:text-3xl tracking-[0.05em] uppercase text-[#F6F3EC]">
              Amboseli Manjaro Safari Camp
            </p>
            <p className="text-xs tracking-[0.2em] uppercase text-[#C5A267]">
              Amboseli, Kenya · Where Luxury Meets the Wild.
            </p>
            <p className="text-sm text-[#E8E1D3]/75 max-w-md leading-relaxed pt-2">
              {location.regionDescription}
            </p>
          </div>

          <div className="md:col-span-3 space-y-3">
            <h3 className="text-xs tracking-[0.18em] uppercase text-[#C5A267] mb-4">
              Explore
            </h3>
            <ul className="space-y-2.5 text-sm text-[#E8E1D3]/80">
              <li>
                <Link to="/about" className="hover:text-[#F6F3EC] transition-colors">
                  About Our Camp
                </Link>
              </li>
              <li>
                <Link to="/accommodation" className="hover:text-[#F6F3EC] transition-colors">
                  Accommodation
                </Link>
              </li>
              <li>
                <Link to="/our-camp" className="hover:text-[#F6F3EC] transition-colors">
                  Our Camp &amp; Experiences
                </Link>
              </li>
              <li>
                <Link to="/dining" className="hover:text-[#F6F3EC] transition-colors">
                  Dining
                </Link>
              </li>
              <li>
                <Link to="/gallery" className="hover:text-[#F6F3EC] transition-colors">
                  Photographic Gallery
                </Link>
              </li>
              <li>
                <Link to="/location" className="hover:text-[#F6F3EC] transition-colors">
                  Location &amp; Travel
                </Link>
              </li>
            </ul>
          </div>

          <div className="md:col-span-4 space-y-3">
            <h3 className="text-xs tracking-[0.18em] uppercase text-[#C5A267] mb-4">
              Reservations &amp; Enquiries
            </h3>
            <div className="space-y-2.5 text-sm text-[#E8E1D3]/80">
              <p>
                <span className="text-[#E8E1D3]/50 mr-2">Email:</span>
                <a
                  href={`mailto:${contact.officialEmail}`}
                  className="hover:text-[#F6F3EC] underline decoration-[#C5A267]/40 underline-offset-4"
                >
                  {contact.officialEmail}
                </a>
              </p>
              {contact.officialPhone && (
                <p>
                  <span className="text-[#E8E1D3]/50 mr-2">Telephone:</span>
                  <a href={`tel:${contact.officialPhone}`} className="hover:text-[#F6F3EC]">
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
                    className="hover:text-[#F6F3EC] underline decoration-[#C5A267]/40 underline-offset-4"
                  >
                    {contact.whatsappNumber}
                  </a>
                </p>
              )}
              <div className="pt-4 flex flex-wrap gap-3">
                <Link
                  to="/contact"
                  className="inline-flex items-center px-5 py-2.5 border border-[#C5A267]/60 text-xs tracking-[0.16em] uppercase text-[#F6F3EC] hover:bg-[#C5A267] hover:text-[#11211A] transition-colors"
                >
                  Booking Enquiry
                </Link>
                {whatsappHref && (
                  <a
                    href={whatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#C5A267] text-[#11211A] text-xs font-medium tracking-[0.16em] uppercase hover:bg-[#D7B882] transition-colors"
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
            © {new Date().getFullYear()} Amboseli Manjaro Safari Camp · Amboseli, Kenya
          </p>
          <div className="flex items-center gap-6">
            <Link to="/location" className="hover:text-[#E8E1D3] transition-colors">
              Amboseli Location
            </Link>
            <span aria-hidden="true">·</span>
            <Link to="/contact" className="hover:text-[#E8E1D3] transition-colors">
              Contact &amp; Booking
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
};
