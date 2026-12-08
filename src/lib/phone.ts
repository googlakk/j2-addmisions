/** Normalises a Kyrgyz mobile number to E.164 (+996XXXXXXXXX). Returns null if invalid. */
export function normalizeKgPhone(input: string): string | null {
  const digits = input.replace(/\D/g, "");
  let local: string;
  if (digits.length === 12 && digits.startsWith("996")) local = digits.slice(3);
  else if (digits.length === 10 && digits.startsWith("0")) local = digits.slice(1);
  else if (digits.length === 9) local = digits;
  else return null;
  // Kyrgyz mobile numbers start with 2, 5, 7 or 9.
  if (!/^[2579]\d{8}$/.test(local)) return null;
  return `+996${local}`;
}

export function maskPhone(phone: string): string {
  return phone.replace(/^(\+996)(\d{3})\d{3}(\d{3})$/, "$1 $2 *** $3");
}
