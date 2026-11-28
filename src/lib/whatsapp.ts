export function formatWhatsAppDigits(rawNumber: string | undefined | null): string {
  if (!rawNumber || typeof rawNumber !== 'string') return '';
  const trimmed = rawNumber.trim();
  if (!trimmed) return '';

  // Strip everything except digits and leading plus
  let digits = trimmed.replace(/[^\d]/g, '');
  if (!digits) return '';

  // Convert local Kenyan 07xxxxxxxx / 01xxxxxxxx numbers to international 2547xxxxxxxx
  if (digits.startsWith('0') && digits.length === 10) {
    digits = `254${digits.slice(1)}`;
  }

  if (digits.length < 7 || digits.length > 15) {
    return '';
  }

  return digits;
}

export function buildWhatsAppUrl(
  rawNumber: string | undefined | null,
  message = 'Hello Amboseli Manjaro Safari Camp, I would like to enquire about a stay in Amboseli.'
): string {
  const digits = formatWhatsAppDigits(rawNumber);
  if (!digits) return '';
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}
