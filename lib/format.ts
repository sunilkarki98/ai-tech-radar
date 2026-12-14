/**
 * Shared formatting helpers for counts, dates, release ages, and external text.
 */

export function formatCount(value?: number): string | null {
  return typeof value === "number"
    ? new Intl.NumberFormat("en").format(value)
    : null;
}

export function formatCompactCount(value?: number): string | null {
  if (typeof value !== "number") return null;
  if (value < 1000) return String(value);
  return new Intl.NumberFormat("en", {
    notation: "compact",
    maximumFractionDigits: value >= 100000 ? 0 : 1,
  }).format(value);
}

export function formatCompactTokens(value: string): string {
  const num = Number.parseInt(value, 10);
  if (Number.isNaN(num)) return "0";
  if (num < 1000) return String(num);
  if (num < 1_000_000) return new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(num);
  if (num < 1_000_000_000) return new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(num);
  return new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 2 }).format(num);
}

export function formatDisplayDate(value?: string | null): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;

  const isDateOnly = /^\d{4}-\d{2}-\d{2}$/.test(trimmed);
  const parsed = new Date(isDateOnly ? `${trimmed}T00:00:00Z` : trimmed);
  if (Number.isNaN(parsed.getTime())) return trimmed;

  return new Intl.DateTimeFormat("en", {
    year: "numeric",
    month: "short",
    day: "numeric",
    ...(isDateOnly ? { timeZone: "UTC" } : {}),
  }).format(parsed);
}

export function formatShortDate(value?: string | null): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;

  const isDateOnly = /^\d{4}-\d{2}-\d{2}$/.test(trimmed);
  const parsed = new Date(isDateOnly ? `${trimmed}T00:00:00Z` : trimmed);
  if (Number.isNaN(parsed.getTime())) return trimmed;

  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    ...(isDateOnly ? { timeZone: "UTC" } : {}),
  }).format(parsed);
}

export function formatReleaseAge(days: number): string {
  if (days <= 0) return "Released today";
  if (days === 1) return "1d ago";
  return `${days}d ago`;
}

export function stripDecorativeEmoji(text?: string | null): string {
  if (!text) return "";
  return text
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE00}-\u{FE0F}\u{200D}]/gu, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}
