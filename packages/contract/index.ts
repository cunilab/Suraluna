// generated, do not edit. Made from crates/core: run `pnpm contract`.

export const LANGUAGES = ["id", "en"] as const;
export type Language = (typeof LANGUAGES)[number];

export const ZONES = ["WIB", "WITA", "WIT"] as const;
export type Zone = (typeof ZONES)[number];

export const ERROR_CODES = ["required", "forbidden_character", "one_line", "too_long", "word_too_long", "too_many_lines", "invalid_date", "invalid_time", "end_equals_start", "invalid_map_link", "address_format", "address_reserved", "address_fixed", "address_taken"] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

export const API_ERRORS = ["address_taken", "body_too_large", "conflict", "invalid", "invalid_edit_key", "invalid_json", "invalid_transaction_number", "invitation_closed", "invitation_incomplete", "method_not_allowed", "not_found", "transaction_already_used", "unauthorized", "unavailable", "unsupported_media_type"] as const;
export type ApiError = (typeof API_ERRORS)[number];

export type Person = { call: string, full: string, parents: string, };

export type Event = { name: string, date: string, start: string, 
/**
 * Empty when the event has no set end. A time before the start is on the
 * next day.
 */
end: string, place: string, address: string, map: string, };

export type WeddingContent = { 
/**
 * The language of the fixed texts around what the couple typed.
 */
language: Language, groom: Person, bride: Person, zone: Zone, first: Event, second: Event | null, };

export type FieldError = { code: ErrorCode, 
/**
 * The limit that was passed, for the codes that have one.
 */
max?: number, };

/** The local base host: guests open `<address>.<BASE_HOST>`. */
export const BASE_HOST = "localhost:8788";
/**
 * The address guests open, without the protocol: `<address>.<host>`, or
 * `<host>/<address>` in an environment whose form is `path`.
 */
export const guestAddress = (
  address: string,
  host: string = BASE_HOST,
  form: string = "host",
) => (form === "path" ? `${host}/${address}` : `${address}.${host}`);
export const ADDRESS_MIN = 3;
export const ADDRESS_MAX = 50;
export const RESERVED_ADDRESSES = [
  "404",
  "abuse",
  "account",
  "accounts",
  "admin",
  "administrator",
  "akun",
  "api",
  "app",
  "assets",
  "auth",
  "autoconfig",
  "autodiscover",
  "backup",
  "bantuan",
  "bayar",
  "beranda",
  "beta",
  "billing",
  "blog",
  "bounce",
  "brand",
  "buat",
  "cdn",
  "checkout",
  "contact",
  "create",
  "daftar",
  "dashboard",
  "demo",
  "dev",
  "docs",
  "download",
  "edit",
  "email",
  "en",
  "favicon",
  "files",
  "fonts",
  "ftp",
  "halaman",
  "harga",
  "health",
  "help",
  "hostmaster",
  "id",
  "images",
  "imap",
  "img",
  "index",
  "info",
  "internal",
  "kebijakan",
  "kontak",
  "localhost",
  "login",
  "logs",
  "mail",
  "mailer",
  "masuk",
  "media",
  "metrics",
  "monitor",
  "mta-sts",
  "mx1",
  "mx2",
  "news",
  "newsletter",
  "no-reply",
  "noreply",
  "not-found",
  "ns1",
  "ns2",
  "ns3",
  "ns4",
  "official",
  "openpgpkey",
  "owner",
  "pages",
  "pay",
  "payment",
  "pemilik",
  "pop",
  "portal",
  "postmaster",
  "preview",
  "privacy",
  "privasi",
  "promo",
  "proxy",
  "public",
  "register",
  "resmi",
  "robots",
  "root",
  "sandbox",
  "secure",
  "security",
  "send",
  "server",
  "shop",
  "signin",
  "signup",
  "sitemap",
  "smtp",
  "sso",
  "staging",
  "static",
  "status",
  "support",
  "suraluna",
  "syarat",
  "system",
  "taman",
  "tentang",
  "terms",
  "test",
  "themes",
  "ubah",
  "undangan",
  "upload",
  "uploads",
  "vpn",
  "web",
  "webmail",
  "webmaster",
  "wpad",
  "www",
] as const;

/** Longest texts, in characters, by the field they belong to. */
export const LIMITS = {
  person: { call: 30, full: 60, parents: 120, word: 24 },
  event: {
    name: 40,
    place: 60,
    address: 200,
    addressLines: 4,
    map: 500,
  },
} as const;

export const PRICE_IDR = 149000;
/** Calendar months a payment buys. */
export const ACCESS_MONTHS = 3;
/** Whole days an invitation is kept after its end date or last draft change. */
export const KEEP_DAYS = 30;
/** The days of every rule are counted in Jakarta. */
export const JAKARTA_OFFSET_HOURS = 7;
