export type TechIconKind =
  | "huggingface"
  | "openrouter"
  | "hackernews"
  | "paper"
  | "mcp"
  | "agent"
  | "design"
  | "marketing"
  | "audio"
  | "media"
  | "typescript"
  | "python"
  | "rust"
  | "go"
  | "terminal"
  | "code";

export interface TechIconInput {
  category?: string | null;
  language?: string | null;
  sdk?: string | null;
  agentEcosystem?: boolean;
  agentType?: string | null;
  toolCategory?: string | null;
  sourceTypes?: string[];
}

export function resolveTechIconKind(input: TechIconInput): TechIconKind {
  const cat = (input.category ?? "").toLowerCase();
  const toolCat = (input.toolCategory ?? "").toLowerCase();
  const agentType = (input.agentType ?? "").toLowerCase();
  const lang = (input.language ?? "").toLowerCase().trim();

  if (cat.includes("hugging face") && cat.includes("paper")) return "paper";
  if (cat.includes("hugging face") || input.sourceTypes?.includes("huggingface")) return "huggingface";
  if (cat.includes("openrouter") || input.sourceTypes?.includes("openrouter")) return "openrouter";
  if (cat.includes("hacker news") || input.sourceTypes?.includes("hacker_news")) return "hackernews";

  if (toolCat.includes("design")) return "design";
  if (toolCat.includes("marketing")) return "marketing";
  if (toolCat.includes("speech") || toolCat.includes("audio")) return "audio";
  if (toolCat.includes("generative media")) return "media";

  if (agentType.includes("mcp")) return "mcp";
  if (input.agentEcosystem || cat.includes("agent") || toolCat.includes("agent")) return "agent";

  if (lang === "typescript" || lang === "javascript") return "typescript";
  if (lang === "python") return "python";
  if (lang === "rust") return "rust";
  if (lang === "go") return "go";
  if (lang === "shell" || lang === "bash" || lang === "makefile") return "terminal";

  return "code";
}
