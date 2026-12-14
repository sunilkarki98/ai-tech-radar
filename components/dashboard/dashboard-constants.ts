import {
  Bookmark,
  Clock3,
  Code2,
  Compass,
  Lightbulb,
  Megaphone,
  Microscope,
  Palette,
  Sparkles,
  Video,
} from "lucide-react";
import { EXTENDED_ROLE_DEFINITIONS, audienceSignalValue } from "@/lib/radar-categories";
import type { AudienceFilter, ExtendedAudienceKey, RadarItem } from "@/types/radar";

export const PAGE_SIZE = 24;
export const MAX_COMPARE_ITEMS = 4;

export type SortOption = "signal" | "rising" | "recent" | "engagement" | "name";
export type PersonalView = "discover" | "for-you" | "new" | "saved";
export type WatchlistCategory = "all" | "repositories" | "apps" | "models";
export type LayoutMode = "card" | "list";

const EXTENDED_ROLE_ICONS: Record<ExtendedAudienceKey, typeof Code2> = {
  researchers: Microscope,
  designers: Palette,
  marketers: Megaphone,
};

export const AUDIENCE_OPTIONS: {
  id: AudienceFilter;
  label: string;
  shortLabel: string;
  description: string;
  icon: typeof Code2;
}[] = [
  {
    id: "all",
    label: "All discoveries",
    shortLabel: "All",
    description: "Unfiltered view across every source.",
    icon: Compass,
  },
  {
    id: "developers",
    label: "For developers",
    shortLabel: "Developers",
    description: "Language, license, and release readiness.",
    icon: Code2,
  },
  {
    id: "founders",
    label: "For startup founders",
    shortLabel: "Founders",
    description: "Capabilities and problem spaces to validate.",
    icon: Lightbulb,
  },
  {
    id: "creators",
    label: "For technology creators",
    shortLabel: "Creators",
    description: "Research angles, threads, and creative repos.",
    icon: Video,
  },
  ...EXTENDED_ROLE_DEFINITIONS.map((role) => ({
    id: role.id,
    label: role.label,
    shortLabel: role.shortLabel,
    description: role.description,
    icon: EXTENDED_ROLE_ICONS[role.id],
  })),
];

export const PERSONAL_VIEWS: {
  id: PersonalView;
  label: string;
  icon: typeof Compass;
}[] = [
  { id: "discover", label: "Discover", icon: Compass },
  { id: "for-you", label: "For you", icon: Sparkles },
  { id: "saved", label: "Watchlist", icon: Bookmark },
  { id: "new", label: "New", icon: Clock3 },
];

export const SHORT_CATEGORY_NAMES: Record<string, string> = {
  "New AI projects": "New this week",
  "Emerging AI projects (1–500 stars)": "Early breakouts",
  "Established AI projects": "Popular staples",
  "Recently active projects": "Active updates",
  "Hacker News discussions": "HN discussions",
  "Hugging Face AI demos": "HF demos",
  "Hugging Face AI papers": "AI papers",
  "AI Security & Guardrails": "AI security",
};

export function isAudienceFilter(value: string | null): value is AudienceFilter {
  return value !== null && AUDIENCE_OPTIONS.some((option) => option.id === value);
}

export function isPersonalView(value: string | null): value is PersonalView {
  return (
    value === "discover" ||
    value === "for-you" ||
    value === "new" ||
    value === "saved"
  );
}

export function isSortOption(value: string | null): value is SortOption {
  return (
    value === "signal" ||
    value === "rising" ||
    value === "recent" ||
    value === "engagement" ||
    value === "name"
  );
}

export function sortValue(item: RadarItem, sort: SortOption, audience: AudienceFilter) {
  if (sort === "recent") {
    return Date.parse(item.updated ?? item.pushed_at ?? item.published_at ?? "") || 0;
  }
  if (sort === "engagement") return item.stars ?? item.points ?? item.likes ?? 0;
  return audienceSignalValue(item, audience);
}

export function searchableText(item: RadarItem) {
  return [
    item.title,
    item.description,
    item.readme_summary,
    item.category,
    ...(item.categories ?? []),
    item.agent_type,
    ...(item.agent_types ?? []),
    item.security_type,
    ...(item.security_types ?? []),
    item.language,
    item.license,
    ...(item.topics ?? []),
    ...(item.tags ?? []),
    ...(item.audience_evidence?.developers ?? []),
    ...(item.audience_evidence?.founders ?? []),
    ...(item.audience_evidence?.creators ?? []),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

export function getDashboardEmptyState(personalView: PersonalView, hasInterests: boolean) {
  if (personalView === "new") {
    return {
      title: "No new projects to review.",
      description: "Newly discovered projects will appear here after a future collection.",
      action: "Browse discoveries",
    };
  }
  if (personalView === "saved") {
    return {
      title: "Your watchlist is empty.",
      description: "Search above to pin repos you use, or click Save on any card to track releases and commits.",
      action: "Explore discoveries",
    };
  }
  if (personalView === "for-you" && hasInterests) {
    return {
      title: "No matches for these interests yet.",
      description: "Try adding another topic or explore the full feed.",
      action: "Edit interests",
    };
  }
  return {
    title: "No matching discoveries.",
    description: "Try another search or clear the active filters.",
    action: "Show all discoveries",
  };
}
