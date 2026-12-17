export const DEFAULT_EXPLORE_PAGE_SIZE = 50;
export const MAX_EXPLORE_PAGE_SIZE = 100;

function toFiniteTruncated(value: unknown, fallback: number): number {
  if (typeof value === "number") {
    return Number.isFinite(value) ? Math.trunc(value) : fallback;
  }
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? Math.trunc(parsed) : fallback;
  }
  return fallback;
}

export function normalizeExplorePagination(
  rawPage: unknown = 1,
  rawPageSize: unknown = DEFAULT_EXPLORE_PAGE_SIZE,
): { page: number; pageSize: number } {
  const page = Math.max(1, toFiniteTruncated(rawPage, 1));
  const pageSize = Math.min(
    MAX_EXPLORE_PAGE_SIZE,
    Math.max(1, toFiniteTruncated(rawPageSize, DEFAULT_EXPLORE_PAGE_SIZE)),
  );
  return { page, pageSize };
}

export function parseExplorePagination(
  searchParams: Pick<URLSearchParams, "get">,
): { page: number; pageSize: number } {
  return normalizeExplorePagination(
    searchParams.get("page") ?? 1,
    searchParams.get("pageSize") ?? DEFAULT_EXPLORE_PAGE_SIZE,
  );
}
