// Barcode lookups for the Add form: store barcodes (UPC/EAN) and book barcodes (ISBN).
// Runs on the server only. The lookup services see this server's address and a barcode number,
// never who scanned it or whose list it's for.

import { isIsbn, searchLink } from "./barcodeNumber";

export type BarcodeLookup =
  | { found: true; title: string; url: string; image?: string; price?: string }
  | { found: false; reason: "not_found" | "unavailable" };

const clean = (s: unknown, max: number) => (typeof s === "string" ? s.replace(/\s+/g, " ").trim().slice(0, max) : "");

/** Some product names come in ALL CAPS; make those easier to read. */
const softenCaps = (s: string) =>
  /[a-z]/.test(s) ? s : s.toLowerCase().replace(/(^|[\s(/&-])(\p{L})/gu, (_, sep, c) => sep + c.toUpperCase());

const https = (u: unknown) =>
  typeof u === "string" && /^https?:\/\//i.test(u) ? u.replace(/^http:/i, "https:") : undefined;

async function getJson(url: string, timeoutMs: number): Promise<{ status: number; body: unknown }> {
  const res = await fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(timeoutMs) });
  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    // not JSON (error page); status tells us what happened
  }
  return { status: res.status, body };
}

type Found = Extract<BarcodeLookup, { found: true }>;

/**
 * Books, free from Open Library. Null when it doesn't know the ISBN. It often takes 2–5 seconds and
 * sometimes much longer, so give up after 4 and let the (fast) product database try instead.
 */
async function lookUpBook(isbn: string): Promise<Found | null> {
  const { status, body } = await getJson(
    `https://openlibrary.org/api/books?bibkeys=ISBN:${isbn}&format=json&jscmd=data`,
    4000,
  );
  if (status !== 200) throw new Error(`Open Library ${status}`);
  const book = (body as Record<string, Record<string, unknown>> | null)?.[`ISBN:${isbn}`];
  const title = clean(book?.title, 160);
  if (!book || !title) return null;
  const authors = Array.isArray(book.authors)
    ? book.authors.map((a: { name?: unknown }) => clean(a?.name, 60)).filter(Boolean)
    : [];
  const by = authors.length > 2 ? `${authors[0]} and others` : authors.join(" and ");
  const cover = book.cover as Record<string, unknown> | undefined;
  return {
    found: true,
    title: (by ? `${title} by ${by}` : title).slice(0, 200),
    url: https(book.url) ?? searchLink(isbn),
    image: https(cover?.large) ?? https(cover?.medium),
  };
}

type UpcItem = {
  title?: unknown;
  images?: unknown;
  asin?: unknown;
  offers?: { price?: unknown; currency?: unknown }[];
};

/**
 * Everything else, from UPCitemdb's free tier (100 lookups a day for this server, no sign-up).
 * Null when it doesn't know the product; throws when it can't be reached or the day's limit is used up.
 */
async function lookUpProduct(code: string): Promise<Found | null> {
  const { status, body } = await getJson(`https://api.upcitemdb.com/prod/trial/lookup?upc=${code}`, 8000);
  if (status === 400 || status === 404) return null; // INVALID_UPC / not found
  if (status !== 200) throw new Error(`UPCitemdb ${status}`);
  const item = ((body as { items?: UpcItem[] } | null)?.items ?? [])[0];
  const title = softenCaps(clean(item?.title, 200));
  if (!item || !title) return null;

  const images = Array.isArray(item.images) ? item.images.filter((u) => typeof u === "string") : [];
  const image = images.find((u) => u.startsWith("https://")) ?? https(images[0]);

  const prices = (item.offers ?? [])
    .filter((o) => !o.currency || o.currency === "USD")
    .map((o) => Number(o.price))
    .filter((n) => Number.isFinite(n) && n > 0);
  const price = prices.length ? `$${Math.min(...prices).toFixed(2)}` : undefined;

  const asin = typeof item.asin === "string" && /^[A-Z0-9]{10}$/.test(item.asin) ? item.asin : null;
  return {
    found: true,
    title,
    url: asin ? `https://www.amazon.com/dp/${asin}` : searchLink(code),
    image,
    price,
  };
}

// Remember answers for a day so scanning the same thing twice doesn't use up the daily allowance.
const cache = new Map<string, { at: number; result: BarcodeLookup }>();
const DAY = 24 * 60 * 60 * 1000;

/** Looks up an already-normalized barcode (see normalizeBarcode). */
export async function lookUpBarcode(code: string): Promise<BarcodeLookup> {
  const hit = cache.get(code);
  if (hit && Date.now() - hit.at < DAY) return hit.result;

  let result: BarcodeLookup;
  try {
    let found: Found | null = null;
    if (isIsbn(code)) {
      found = await lookUpBook(code).catch(() => null); // fall through to the product database
    }
    found ??= await lookUpProduct(code);
    result = found ?? { found: false, reason: "not_found" };
  } catch {
    return { found: false, reason: "unavailable" }; // don't remember: it may work in a minute
  }

  if (cache.size >= 500) cache.delete(cache.keys().next().value!);
  cache.set(code, { at: Date.now(), result });
  return result;
}
