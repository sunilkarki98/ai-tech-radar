import type { RadarProjectTrend, RadarReport, RadarTrendsReport } from "@/types/radar";
import { getProjectSlug } from "./project-slug.mjs";
import { isAccountResaleListing } from "./trust-filter.ts";

export interface BadgeModel {
  found: boolean;
  labelText: string;
  valueText: string;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function formatCompactStars(count: number): string {
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (count >= 1_000) return `${(count / 1_000).toFixed(1).replace(/\.0$/, "")}k`;
  return String(count);
}

function formatTrendDeltaSegment(trend?: RadarProjectTrend | null): string | null {
  if (!trend) return null;
  if (trend.change_7d?.stars) {
    const delta = trend.change_7d.stars.delta;
    const sign = delta > 0 ? "+" : delta < 0 ? "-" : "";
    return `${sign}${formatCompactStars(Math.abs(delta))} ★ (7d)`;
  }

  const valid = trend.observations.filter((obs) => typeof obs.stars === "number");
  if (valid.length < 2) return null;
  const first = valid[0];
  const last = valid[valid.length - 1];
  const delta = (last.stars ?? 0) - (first.stars ?? 0);
  const days = Math.max(
    1,
    Math.round((Date.parse(`${last.date}T00:00:00Z`) - Date.parse(`${first.date}T00:00:00Z`)) / 86_400_000),
  );
  const sign = delta > 0 ? "+" : delta < 0 ? "-" : "";
  return `${sign}${formatCompactStars(Math.abs(delta))} ★ (${days}d)`;
}

function canonicalGithub(url?: string | null): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (parsed.hostname.toLowerCase().replace(/^www\./, "") !== "github.com") return null;
    const parts = parsed.pathname.split("/").filter(Boolean);
    if (parts.length !== 2) return null;
    return `https://github.com/${parts[0].toLowerCase()}/${parts[1].replace(/\.git$/i, "").toLowerCase()}`;
  } catch {
    return null;
  }
}

export function resolveBadgeModel(
  slug: string,
  report: RadarReport | null,
  trends: RadarTrendsReport | null,
): BadgeModel {
  const normalizedSlug = slug.trim().toLowerCase();
  const labelText = "AI Tech Radar";

  const slugItem = (report?.items ?? []).find((item) => getProjectSlug(item.title) === normalizedSlug);
  // Trust Pack: a resale listing gets no "featured" badge, and must not fall
  // through to the rotated-trend fallback below.
  if (
    slugItem &&
    isAccountResaleListing({
      title: slugItem.title,
      description: slugItem.description,
      url: slugItem.url,
      homepage: slugItem.homepage,
      topics: slugItem.topics,
    })
  ) {
    return { found: false, labelText, valueText: "not tracked" };
  }
  const liveItem = slugItem;
  const trendList = trends?.projects ?? report?.trends?.projects ?? [];

  if (liveItem) {
    const targetUrl = canonicalGithub(liveItem.url) ?? canonicalGithub(liveItem.external_url);
    const matchedTrend = trendList.find(
      (project) =>
        (targetUrl && canonicalGithub(project.url) === targetUrl) ||
        getProjectSlug(project.title) === normalizedSlug,
    );
    const parts: string[] = [];
    if (typeof liveItem.score === "number") {
      parts.push(`${liveItem.score}/${report?.score_max ?? 65}`);
    } else if (typeof liveItem.stars === "number") {
      parts.push(`${formatCompactStars(liveItem.stars)} ★`);
    } else if (typeof liveItem.points === "number") {
      parts.push(`${formatCompactStars(liveItem.points)} pts`);
    } else if (typeof liveItem.likes === "number") {
      parts.push(`${formatCompactStars(liveItem.likes)} likes`);
    } else {
      parts.push("verified");
    }

    const deltaSegment = formatTrendDeltaSegment(matchedTrend);
    if (deltaSegment) parts.push(deltaSegment);

    return {
      found: true,
      labelText,
      valueText: parts.join(" · "),
    };
  }

  const rotatedTrend = trendList.find((project) => getProjectSlug(project.title) === normalizedSlug);
  if (rotatedTrend) {
    const latestStars = [...rotatedTrend.observations]
      .reverse()
      .find((obs) => typeof obs.stars === "number")?.stars;
    const parts: string[] = [];
    if (typeof latestStars === "number") {
      parts.push(`${formatCompactStars(latestStars)} ★`);
    } else {
      parts.push("tracked");
    }
    const deltaSegment = formatTrendDeltaSegment(rotatedTrend);
    if (deltaSegment) parts.push(deltaSegment);

    return {
      found: true,
      labelText,
      valueText: parts.join(" · "),
    };
  }

  return {
    found: false,
    labelText,
    valueText: "not tracked",
  };
}

export function renderBadgeSvg(model: BadgeModel): string {
  const label = escapeXml(model.labelText);
  const value = escapeXml(model.valueText);
  const labelWidth = Math.max(88, model.labelText.length * 6.8 + 18);
  const valueWidth = Math.max(76, model.valueText.length * 6.8 + 18);
  const totalWidth = Math.round(labelWidth + valueWidth);
  const labelX = Math.round(labelWidth / 2);
  const valueX = Math.round(labelWidth + valueWidth / 2);
  const valueFill = model.found ? "#1f5c40" : "#5e635f";

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${totalWidth}" height="20" role="img" aria-label="${label}: ${value}">
  <title>${label}: ${value}</title>
  <clipPath id="r">
    <rect width="${totalWidth}" height="20" rx="4" fill="#fff"/>
  </clipPath>
  <g clip-path="url(#r)">
    <rect width="${Math.round(labelWidth)}" height="20" fill="#1f2421"/>
    <rect x="${Math.round(labelWidth)}" width="${Math.round(valueWidth)}" height="20" fill="${valueFill}"/>
  </g>
  <g fill="#ffffff" text-anchor="middle" font-family="ui-sans-serif,system-ui,-apple-system,Segoe UI,Roboto,sans-serif" font-size="13" font-weight="600">
    <text x="${labelX}" y="14">${label}</text>
    <text x="${valueX}" y="14">${value}</text>
  </g>
</svg>`;
}
