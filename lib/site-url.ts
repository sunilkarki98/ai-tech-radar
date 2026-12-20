const defaultSiteUrl = "https://www.aitechradar.dev";

function resolveSiteOrigin(): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (!configured) return new URL(defaultSiteUrl).origin;
  try {
    return new URL(configured).origin;
  } catch {
    // A malformed value must not crash the build or the request that loads
    // this module; fall back to the documented default instead.
    console.warn(
      `Ignoring invalid NEXT_PUBLIC_SITE_URL value (${JSON.stringify(configured)}); using ${defaultSiteUrl}.`,
    );
    return new URL(defaultSiteUrl).origin;
  }
}

export const siteUrl = resolveSiteOrigin();
