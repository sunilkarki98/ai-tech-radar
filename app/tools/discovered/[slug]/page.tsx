import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DiscoveredToolDetails } from "@/components/tools/discovered-tool-details";
import { getDiscoveredToolSlugMap, getProjectSlug } from "@/lib/project-slug";
import { getRadarReport, getTrendsReport } from "@/lib/radar";
import { normalizeMetaDescription } from "@/lib/seo-metadata";
import { getToolsReport } from "@/lib/tool-discovery";
import { getEligibleToolCategories, getEligibleToolSources } from "@/lib/seo-hubs";

type DiscoveredToolPageProps = {
  params: Promise<{ slug: string }>;
};

async function findDiscoveredTool(slug: string) {
  const report = await getToolsReport();
  const toolSlugs = getDiscoveredToolSlugMap(report?.items ?? []);
  return report?.items.find((item) => toolSlugs.get(item.url) === slug) ?? null;
}

export async function generateMetadata({ params }: DiscoveredToolPageProps): Promise<Metadata> {
  const { slug } = await params;
  const tool = await findDiscoveredTool(slug);

  if (!tool) return { title: "Tool not found" };

  const description = normalizeMetaDescription(
    tool.description,
    `Explore ${tool.name} on AI Tech Radar.`,
  );

  return {
    title: tool.name,
    description,
    alternates: { canonical: "/tools/discovered/" + slug },
    openGraph: {
      title: tool.name + " — AI Tech Radar",
      description,
      type: "website",
      url: "/tools/discovered/" + slug,
    },
  };
}

export default async function DiscoveredToolPage({ params }: DiscoveredToolPageProps) {
  const { slug } = await params;
  const [report, trends, radar] = await Promise.all([
    getToolsReport(),
    getTrendsReport(),
    getRadarReport(),
  ]);
  const toolSlugs = getDiscoveredToolSlugMap(report?.items ?? []);
  const matchedTool = report?.items.find((item) => toolSlugs.get(item.url) === slug) ?? null;

  if (!matchedTool) notFound();

  const repoUrls = new Set<string>(
    [matchedTool.url, ...(matchedTool.source_urls ?? [])].map((entry) => entry.toLowerCase().replace(/\.git$/i, "")),
  );
  const matchedRadarItem =
    radar?.items.find((entry) => repoUrls.has(entry.url.toLowerCase().replace(/\.git$/i, ""))) ?? null;

  return (
    <DiscoveredToolDetails
      tool={matchedTool}
      trends={trends}
      radarSlug={matchedRadarItem ? getProjectSlug(matchedRadarItem.title) : null}
      categoryHubs={getEligibleToolCategories(report?.items ?? []).filter((hub) => matchedTool.categories.includes(hub.label))}
      sourceHubs={getEligibleToolSources(report?.items ?? []).filter((hub) => matchedTool.discovery_sources.some((source) => source.type === hub.sourceType))}
      verificationNote={
        report?.verification_note ??
        "Verification confirms the public source was reachable; it is not an endorsement or security review."
      }
    />
  );
}
