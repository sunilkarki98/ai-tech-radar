import type { MetadataRoute } from "next";

const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ?? "https://ai-tech-radar-murex.vercel.app";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    {
      url: siteUrl,
      changeFrequency: "weekly",
      priority: 1,
    },
    {
      url: `${siteUrl}/tools`,
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: `${siteUrl}/open-source-radar`,
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: `${siteUrl}/news`,
      changeFrequency: "hourly",
      priority: 0.85,
    },
  ];
}
