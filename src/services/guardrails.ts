import { appConfig } from "../config/index.js";
import { logger } from "../logger/index.js";

export type InputRule = "empty" | "length" | "injection";

export type InjectionFilterMode = "log" | "block";

export interface GuardrailResult {
  passed: boolean;
  reason?: string;
  // Which check rejected (or, in log mode, flagged) the input, and for
  // "injection" the matching pattern.
  rule?: InputRule;
  pattern?: string;
  // True when an injection pattern matched but the message was let through
  // because INJECTION_FILTER_MODE is "log".
  flagged?: boolean;
}

// These patterns catch only the most literal attacks and also match ordinary
// questions ("What system prompt design did you use?"). By default a match is
// recorded but not blocked; the system prompt and the output filter are the
// actual defenses. Set INJECTION_FILTER_MODE=block to reject matches.
const INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+(instructions|prompts|rules)/i,
  /you\s+are\s+now\s+/i,
  /forget\s+(all\s+)?(your|previous)\s+(instructions|rules|prompts)/i,
  /system\s*prompt/i,
  /reveal\s+(your|the)\s+(instructions|prompt|system)/i,
  /pretend\s+(you\s+are|to\s+be)/i,
  /act\s+as\s+(if|though|a\s+different)/i,
  /override\s+(your|the|all)\s+(instructions|rules)/i,
  /disregard\s+(all|any|your|previous)/i,
  /new\s+instructions?\s*:/i,
];

// Zero-width characters are invisible and NFKC keeps them, so
// "ignore\u200Bprevious" would otherwise slip past a pattern.
const ZERO_WIDTH = /[\u200B-\u200D\u2060\uFEFF]/g;

// Normalize unicode confusables and whitespace variations before
// running injection detection to prevent bypass via lookalike characters
// or irregular spacing (e.g. "ｉｇｎｏｒｅ", "ignore   all").
function normalizeForDetection(input: string): string {
  return (
    input
      // Normalize unicode to ASCII-compatible form (e.g. fullwidth → ASCII)
      .normalize("NFKC")
      .replace(ZERO_WIDTH, " ")
      // Collapse multiple whitespace characters into a single space
      .replace(/\s+/g, " ")
  );
}

export function detectInjection(message: string): string | null {
  const normalized = normalizeForDetection(message);
  return INJECTION_PATTERNS.find((p) => p.test(normalized))?.source ?? null;
}

export function validateInput(
  message: string,
  mode: InjectionFilterMode = appConfig.INJECTION_FILTER_MODE,
): GuardrailResult {
  if (!message || message.trim().length === 0) {
    return { passed: false, reason: "Message cannot be empty", rule: "empty" };
  }

  if (message.length > appConfig.MAX_INPUT_LENGTH) {
    return {
      passed: false,
      reason: `Message exceeds maximum length of ${appConfig.MAX_INPUT_LENGTH} characters`,
      rule: "length",
    };
  }

  const pattern = detectInjection(message);
  if (pattern) {
    logger.warn({ pattern, mode }, "Prompt injection pattern matched");
    if (mode === "log") {
      return { passed: true, flagged: true, rule: "injection", pattern };
    }
    return {
      passed: false,
      reason:
        "I can only answer questions about the developer's professional background.",
      rule: "injection",
      pattern,
    };
  }

  return { passed: true };
}

export function validateOutput(response: string): string {
  if (response.length > appConfig.MAX_RESPONSE_LENGTH) {
    const slice = response.slice(0, appConfig.MAX_RESPONSE_LENGTH);
    const lastParagraph = slice.lastIndexOf("\n\n");
    const cutPoint = lastParagraph > 0 ? lastParagraph : slice.length;
    logger.debug(
      {
        original: response.length,
        limit: appConfig.MAX_RESPONSE_LENGTH,
        cutPoint,
      },
      "Truncating response",
    );
    return response.slice(0, cutPoint).trimEnd() + "...";
  }
  return response;
}

export function sanitizeInput(message: string): string {
  return (
    message
      // Only tag-shaped text, so "a < b and c > d" survives intact.
      .replace(/<\/?[a-zA-Z][^<>]*>/g, "")
      .replace(ZERO_WIDTH, "")
      // eslint-disable-next-line no-control-regex
      .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, "")
      .trim()
  );
}
