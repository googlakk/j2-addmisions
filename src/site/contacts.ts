/** Public contacts as stored in admin settings. Empty strings mean "not given yet": the site then hides them. */
export type PublicContacts = { whatsapp: string; email: string; instagram: string };

export function whatsappLink(number: string, text?: string): string | null {
  const digits = number.replace(/\D/g, "");
  if (digits.length < 8) return null;
  return `https://wa.me/${digits}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}

export function instagramLink(handle: string): string | null {
  const h = handle.trim();
  if (!h) return null;
  if (/^https?:\/\//.test(h)) return h;
  return `https://instagram.com/${h.replace(/^@/, "")}`;
}

export function mailLink(email: string): string | null {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ? `mailto:${email.trim()}` : null;
}
