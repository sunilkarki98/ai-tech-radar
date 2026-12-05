export type CategoryTone =
  | "new"
  | "emerging"
  | "established"
  | "active"
  | "watchlist"
  | "discussion"
  | "demo"
  | "agent"
  | "security"
  | "default";

/** Assigns a consistent visual identity to each discovery lane. */
export function getCategoryTone(category: string): CategoryTone {
  const value = category.toLowerCase();

  if (
    value.includes("security") || value.includes("ethical hacking") ||
    value.includes("penetration testing") || value.includes("practice labs") || value.includes("password") ||
    value.includes("osint") || value.includes("network discovery") ||
    value.includes("web & api") || value.includes("forensics") ||
    value.includes("threat detection") || value.includes("vulnerability assessment")
  ) return "security";
  if (value.includes("agent") || value.includes("mcp")) return "agent";
  if (value.includes("model apis") || value.includes("inference")) return "established";
  if (value.includes("speech & audio") || value.includes("speech")) return "demo";
  if (value.includes("design")) return "demo";
  if (value.includes("marketing")) return "emerging";
  if (value.includes("generative media")) return "discussion";
  if (value.includes("automation & integrations")) return "active";
  if (value.includes("developer tools & infrastructure")) return "new";
  if (value.includes("hacker news")) return "discussion";
  if (value.includes("hugging face") && value.includes("paper")) return "new";
  if (value.includes("hugging face")) return "demo";
  if (value.includes("emerging")) return "emerging";
  if (value.includes("established")) return "established";
  if (value.includes("watchlist")) return "watchlist";
  if (value.includes("recently active")) return "active";
  if (value.includes("new ai")) return "new";

  return "default";
}
