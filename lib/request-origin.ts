/**
 * Fail-closed same-origin check for browser-facing mutation routes.
 *
 * Browsers send `Origin` on same-origin POST requests. Requests with neither
 * `Origin` nor `Referer` are rejected rather than trusted, and fetch metadata
 * explicitly identifying a cross-site or same-site request takes precedence.
 */
export function isAllowedOrigin(request: Request): boolean {
  const secFetchSite = request.headers.get("sec-fetch-site")?.toLowerCase();
  if (secFetchSite === "cross-site" || secFetchSite === "same-site") return false;

  const expectedOrigin = new URL(request.url).origin;
  const originHeader = request.headers.get("origin");
  if (originHeader) {
    try {
      return new URL(originHeader).origin === expectedOrigin;
    } catch {
      return false;
    }
  }

  const refererHeader = request.headers.get("referer");
  if (refererHeader) {
    try {
      return new URL(refererHeader).origin === expectedOrigin;
    } catch {
      return false;
    }
  }

  return false;
}
