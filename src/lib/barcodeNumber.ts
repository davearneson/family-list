// Barcode numbers: checking a scanned or typed number. No lookups here, so the scanner can use it too.

/** GS1 check digit (EAN-8, UPC-A, EAN-13, GTIN-14 all use it). */
function hasValidCheckDigit(digits: string): boolean {
  const nums = [...digits].map(Number);
  const check = nums.pop();
  const sum = nums.reverse().reduce((s, n, i) => s + n * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === check;
}

/** Short UPC-E barcodes (small packages) → the full 12-digit UPC-A they stand for. */
function expandUpcE(code: string): string | null {
  if (!/^[01]\d{7}$/.test(code)) return null;
  const [ns, a, b, c, d, e, last, check] = code;
  let body: string;
  if ("012".includes(last)) body = `${a}${b}${last}0000${c}${d}${e}`;
  else if (last === "3") body = `${a}${b}${c}00000${d}${e}`;
  else if (last === "4") body = `${a}${b}${c}${d}00000${e}`;
  else body = `${a}${b}${c}${d}${e}0000${last}`;
  const upcA = `${ns}${body}${check}`;
  return hasValidCheckDigit(upcA) ? upcA : null;
}

/**
 * Cleans up a scanned or typed barcode number. Returns null if it isn't a real one
 * (wrong length, or a typo the check digit catches).
 */
export function normalizeBarcode(raw: string): string | null {
  let code = raw.replace(/[\s-]/g, "");
  if (!/^\d+$/.test(code)) return null;
  if (code.length === 14 && code.startsWith("0")) code = code.slice(1);
  if (code.length === 13 && code.startsWith("0")) code = code.slice(1); // UPC-A written as EAN-13
  // 8 digits is either a short US barcode (UPC-E, starts with 0 or 1) or a rarer EAN-8.
  if (code.length === 8) return expandUpcE(code) ?? (hasValidCheckDigit(code) ? code : null);
  if (code.length === 12 || code.length === 13 || code.length === 14) return hasValidCheckDigit(code) ? code : null;
  return null;
}

export const isIsbn = (code: string) => code.length === 13 && /^97[89]/.test(code);

/** Where to send gift-givers when we don't have a product page. */
export const searchLink = (code: string) => `https://www.google.com/search?q=${code}`;
