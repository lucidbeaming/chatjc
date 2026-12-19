import { appConfig } from "../config/index.js";

// Deterministic checks on the model's response before it reaches the visitor.
// The system prompt asks the model not to share contact details or invent
// links, but prompts can be talked around; these checks hold regardless.

export type RedactionKind = "email" | "phone" | "street_address" | "link";

export interface OutputFilterResult {
  text: string;
  redacted: RedactionKind[];
}

export const CONTACT_REPLACEMENT =
  "[contact details removed; see joshuacurry.dev]";
export const LINK_REPLACEMENT = "[link removed]";

// The TLD must be letters so package specifiers like "zod@4.6.7" don't match.
const EMAIL = /[\w.+-]+@(?:[\w-]+\.)+[A-Za-z]{2,}\b/g;

// North American numbers (408-555-1234, (408) 555 1234, +1 408.555.1234) and
// international numbers written with a leading "+".
const PHONE =
  /(?<![\w+])(?:\+?1[\s.-]?)?(?:\(\d{3}\)\s?|\d{3}[\s.-])\d{3}[\s.-]\d{4}(?!\w)|\+\d{1,3}(?:[\s.-]?\d{2,4}){2,5}(?!\w)/g;

// A house number followed by one to three capitalized words and a street type.
const STREET_ADDRESS =
  /\b\d{1,6}\s+(?:[A-Z][\w'-]*\s+){1,3}(?:Street|St|Avenue|Ave|Boulevard|Blvd|Road|Rd|Lane|Ln|Terrace|Ter|Court|Ct|Place|Pl)\b\.?/g;

// The URL may contain one level of balanced parentheses, as in
// "javascript:alert(1)" or Wikipedia links.
const MARKDOWN_LINK =
  /\[([^\]]*)\]\(\s*<?((?:[^\s()<>]|\([^\s()]*\))+)>?(?:\s+"[^"]*")?\s*\)/g;
const BARE_URL = /\bhttps?:\/\/[^\s<>()[\]"'`]+/gi;
const TRAILING_PUNCTUATION = /[.,;:!?]+$/;

// URLs that appear in the loaded context documents are allowed as-is.
let contextUrls = new Set<string>();

function normalizeUrl(raw: string): string | null {
  try {
    const url = new URL(raw.replace(TRAILING_PUNCTUATION, ""));
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    const host = url.hostname.toLowerCase().replace(/^www\./, "");
    const path = url.pathname.replace(/\/+$/, "").toLowerCase();
    return `${host}${path}${url.search}`;
  } catch {
    return null;
  }
}

export function setContextUrls(documents: string[]): void {
  const urls = new Set<string>();
  for (const doc of documents) {
    for (const match of doc.matchAll(BARE_URL)) {
      const normalized = normalizeUrl(match[0]);
      if (normalized) urls.add(normalized);
    }
  }
  contextUrls = urls;
}

function allowedPrefixes(): string[] {
  return appConfig.ALLOWED_LINK_PREFIXES.split(",")
    .map((p) =>
      p
        .trim()
        .toLowerCase()
        .replace(/^www\./, "")
        .replace(/\/+$/, ""),
    )
    .filter(Boolean);
}

export function isAllowedUrl(raw: string): boolean {
  const normalized = normalizeUrl(raw);
  if (!normalized) return false;
  if (contextUrls.has(normalized)) return true;

  const noQuery = normalized.split("?")[0];
  return allowedPrefixes().some((prefix) => {
    if (!prefix.includes("/")) {
      // A bare domain allows the domain, its subdomains and every path.
      const host = noQuery.split("/")[0];
      return host === prefix || host.endsWith(`.${prefix}`);
    }
    // A domain with a path allows that path and anything below it.
    return noQuery === prefix || noQuery.startsWith(`${prefix}/`);
  });
}

export function filterOutput(response: string): OutputFilterResult {
  const redacted = new Set<RedactionKind>();
  let text = response;

  const redact = (
    pattern: RegExp,
    kind: RedactionKind,
    replacement: string,
  ) => {
    text = text.replace(pattern, () => {
      redacted.add(kind);
      return replacement;
    });
  };

  // Links first, so an email or phone number inside a URL is removed with it.
  text = text.replace(MARKDOWN_LINK, (whole, label: string, url: string) => {
    if (isAllowedUrl(url)) return whole;
    redacted.add("link");
    return label.trim() || LINK_REPLACEMENT;
  });
  text = text.replace(BARE_URL, (url) => {
    if (isAllowedUrl(url)) return url;
    redacted.add("link");
    const trailing = url.match(TRAILING_PUNCTUATION)?.[0] ?? "";
    return LINK_REPLACEMENT + trailing;
  });

  redact(EMAIL, "email", CONTACT_REPLACEMENT);
  redact(PHONE, "phone", CONTACT_REPLACEMENT);
  redact(STREET_ADDRESS, "street_address", CONTACT_REPLACEMENT);

  return { text, redacted: [...redacted] };
}
