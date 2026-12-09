const defaultSiteUrl = "https://www.aitechradar.dev";
const configuredSiteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();

export const siteUrl = new URL(configuredSiteUrl || defaultSiteUrl).origin;
