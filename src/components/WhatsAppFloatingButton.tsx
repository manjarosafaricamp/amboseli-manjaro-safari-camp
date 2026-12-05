import React from 'react';
import { MessageCircle } from 'lucide-react';
import { useCampData } from '../contexts/CampDataContext';
import { buildWhatsAppUrl } from '../lib/whatsapp';

export const WhatsAppFloatingButton: React.FC = () => {
  const { contact } = useCampData();
  const whatsappHref = buildWhatsAppUrl(contact.whatsappNumber);

  if (!whatsappHref) return null;

  return (
    <a
      href={whatsappHref}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Enquire on WhatsApp"
      className="fixed bottom-5 right-5 z-30 inline-flex items-center gap-2.5 px-4 py-3 rounded-lg bg-[#1B3328] text-[#F6F3EC] border border-[#C5A267]/50 shadow-[0_12px_28px_-10px_rgba(17,33,26,0.45)] hover:bg-[#11211A] hover:border-[#C5A267] transition-colors text-xs font-medium tracking-[0.14em] uppercase"
    >
      <MessageCircle className="w-4 h-4 text-[#C5A267] shrink-0" aria-hidden="true" />
      <span>WhatsApp Enquiry</span>
    </a>
  );
};
