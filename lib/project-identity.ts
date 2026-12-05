import type { RadarItem } from "@/types/radar";

export interface ProjectIdentity {
  role: string;
  useCases: string[];
  evidence: string[];
}

interface IdentityRule {
  role: string;
  patterns: RegExp[];
  useCases: string[];
}

const agentIdentities: Record<string, Omit<ProjectIdentity, "evidence">> = {
  "Agent skills": {
    role: "Reusable agent skills & workflows",
    useCases: [
      "Give AI agents reusable instructions for repeatable tasks",
      "Package task-specific workflows for compatible agents",
    ],
  },
  "Agent frameworks": {
    role: "AI agent framework & orchestration",
    useCases: [
      "Build and coordinate single-agent or multi-agent applications",
      "Manage agent state, tools and execution flow",
    ],
  },
  "Agent tools & integrations": {
    role: "Tools & integrations for AI agents",
    useCases: [
      "Let agents call external tools and services",
      "Connect agent workflows to APIs, browsers or applications",
    ],
  },
  "MCP servers & integrations": {
    role: "Model Context Protocol integration",
    useCases: [
      "Expose external tools or data to MCP-compatible clients",
      "Connect AI assistants to services through a standard protocol",
    ],
  },
  "Agent memory & retrieval": {
    role: "Agent memory & knowledge retrieval",
    useCases: [
      "Store and retrieve context across agent sessions",
      "Give agents access to relevant knowledge and conversation history",
    ],
  },
  "Agent evaluation & observability": {
    role: "Agent evaluation & observability",
    useCases: [
      "Evaluate agent outputs and task success",
      "Trace, monitor and debug agent workflows",
    ],
  },
  "Agent security & guardrails": {
    role: "AI & agent security guardrails",
    useCases: [
      "Defend LLM and agent workflows against prompt injection and jailbreaks",
      "Audit agent tool permissions, sandboxes, and red-team safety",
    ],
  },
};

const identityRules: IdentityRule[] = [
  {
    role: "AI coding assistant & code generation",
    patterns: [
      /\bAI coding assistant\b/i,
      /\bcoding agents?\b/i,
      /\bAI code editor\b/i,
      /\bAI coding (?:TUI|CLI|IDE)\b/i,
      /\bagentic development environment\b/i,
      /\bcode completion\b/i,
      /\bcode generation\b/i,
      /\bcode review\b/i,
    ],
    useCases: [
      "Generate or complete application code",
      "Assist with code review, debugging or development tasks",
    ],
  },
  {
    role: "AI agent framework & runtime",
    patterns: [
      /\bagent runtime\b/i,
      /\bmulti[- ]agent (?:framework|orchestration|shared context|system)\b/i,
      /\bagentic (?:framework|orchestration|workflows?)\b/i,
      /\bagent harness\b/i,
    ],
    useCases: [
      "Run and coordinate single-agent or multi-agent applications",
      "Manage agent state, shared context and tool execution",
    ],
  },
  {
    role: "Website & app builder",
    patterns: [
      /\bwebsite builder\b/i,
      /\bweb app builder\b/i,
      /\bapp builder\b/i,
      /\btext[- ]to[- ]app\b/i,
      /\bgenerate websites?\b/i,
      /\bgenerate web apps?\b/i,
    ],
    useCases: [
      "Build websites or web applications from prompts or visual tools",
      "Prototype interfaces and app workflows",
    ],
  },
  {
    role: "Document & productivity workspace",
    patterns: [
      /\boffice suite\b/i,
      /\bdocument editor\b/i,
      /\bspreadsheet assistant\b/i,
      /\bAI spreadsheet\b/i,
      /\bAI presentations?\b/i,
      /\bdocuments?, spreadsheets? and presentations?\b/i,
    ],
    useCases: [
      "Create or edit documents, spreadsheets or presentations",
      "Add AI assistance to everyday knowledge-work tasks",
    ],
  },
  {
    role: "Workflow automation",
    patterns: [
      /\bworkflow automation\b/i,
      /\bworkflow builder\b/i,
      /\bautomation platform\b/i,
      /\bno[- ]code automation\b/i,
      /\bvisual automation\b/i,
    ],
    useCases: [
      "Automate repeatable multi-step business or developer workflows",
      "Connect services and trigger actions without manual hand-offs",
    ],
  },
  {
    role: "Browser automation & testing",
    patterns: [
      /\bbrowser automation\b/i,
      /\bbrowser use\b/i,
      /\bweb automation\b/i,
      /\bautomated browser testing\b/i,
      /\bbrowser agent\b/i,
    ],
    useCases: [
      "Automate browser-based tasks and interactions",
      "Test websites or run repeatable browser workflows",
    ],
  },
  {
    role: "RAG & knowledge retrieval",
    patterns: [
      /\bretrieval[- ]augmented generation\b/i,
      /\bRAG pipeline\b/i,
      /\bvector database\b/i,
      /\bvector search\b/i,
      /\bsemantic search\b/i,
      /\bknowledge retrieval\b/i,
      /\bpersistent memory\b.*\b(?:AI )?agents?\b/i,
    ],
    useCases: [
      "Search private or domain-specific knowledge",
      "Retrieve relevant context for AI-generated answers",
    ],
  },
  {
    role: "Local model runtime & inference",
    patterns: [
      /\blocal LLM inference\b/i,
      /\blocal inference\b/i,
      /\binference engine\b/i,
      /\bmodel serving\b/i,
      /\bOpenAI-compatible server\b/i,
      /\bLLM runtime\b/i,
      /\brun(?:s|ning)? (?:large language models|LLMs|models) locally\b/i,
    ],
    useCases: [
      "Run or serve AI models on local or self-managed hardware",
      "Expose model inference through an application-compatible API",
    ],
  },
  {
    role: "LLM evaluation & benchmarking",
    patterns: [
      /\bLLM evaluation\b/i,
      /\bmodel evaluation\b/i,
      /\bagent evaluation\b/i,
      /\bprompt evaluation\b/i,
      /\bLLM benchmark(?:ing|s)?\b/i,
      /\bmodel benchmark(?:ing|s)?\b/i,
      /\bagent benchmark(?:ing|s)?\b/i,
      /\b(?:evaluate|benchmark) (?:AI |coding )?agents?\b/i,
    ],
    useCases: [
      "Compare model or prompt performance against test cases",
      "Measure quality, reliability or task success before deployment",
    ],
  },
  {
    role: "Model fine-tuning & training",
    patterns: [
      /\bmodel fine[- ]tuning\b/i,
      /\bLLM fine[- ]tuning\b/i,
      /\bparameter[- ]efficient fine[- ]tuning\b/i,
      /\bLoRA fine[- ]tuning\b/i,
      /\bmodel training framework\b/i,
    ],
    useCases: [
      "Adapt a pretrained model to a specialised task or dataset",
      "Run or manage model training and fine-tuning workflows",
    ],
  },
  {
    role: "Image generation & editing",
    patterns: [
      /\btext[- ]to[- ]image\b/i,
      /\bimage generation\b/i,
      /\bAI image generator\b/i,
      /\bimage editing model\b/i,
    ],
    useCases: [
      "Generate images from text or reference inputs",
      "Edit, transform or enhance visual assets",
    ],
  },
  {
    role: "Speech & audio AI",
    patterns: [
      /\btext[- ]to[- ]speech\b/i,
      /\bspeech synthesis\b/i,
      /\bspeech recognition\b/i,
      /\bautomatic speech recognition\b/i,
      /\baudio generation\b/i,
      /\bvoice cloning\b/i,
    ],
    useCases: [
      "Generate or process speech and audio",
      "Transcribe spoken content or build voice-enabled workflows",
    ],
  },
  {
    role: "Video generation & processing",
    patterns: [
      /\btext[- ]to[- ]video\b/i,
      /\bvideo generation\b/i,
      /\bAI video generator\b/i,
      /\bvideo understanding model\b/i,
    ],
    useCases: [
      "Generate video from text, images or other inputs",
      "Process, analyse or transform video content",
    ],
  },
  {
    role: "LLM observability & tracing",
    patterns: [
      /\bLLM observability\b/i,
      /\bLLM tracing\b/i,
      /\btracing for LLM applications\b/i,
      /\bmonitor LLM applications\b/i,
    ],
    useCases: [
      "Trace model calls and multi-step AI application workflows",
      "Monitor latency, errors and application behaviour",
    ],
  },
];

function sourceText(item: RadarItem): string {
  return [
    item.title,
    item.description,
    item.readme_summary,
    ...(item.topics ?? []),
    ...(item.tags ?? []),
  ]
    .filter((value): value is string => Boolean(value && value.trim()))
    .join(" ");
}

function isResourceList(item: RadarItem): boolean {
  const title = item.title ?? "";
  const description = item.description ?? "";
  return (
    /\bawesome[- ]/i.test(title) ||
    /\b(curated list|awesome list|collection of|reading list)\b/i.test(description)
  );
}

/**
 * Return a narrow, source-backed description of a project's practical role.
 * Generic AI wording and category names alone are not enough to classify it.
 */
export function getProjectIdentity(item: RadarItem): ProjectIdentity | null {
  if (item.category.toLowerCase().includes("hacker news")) return null;

  const agentType = item.agent_type || item.agent_types?.[0];
  if (item.agent_ecosystem && agentType) {
    const identity = agentIdentities[agentType];
    if (!identity) return null;

    return {
      ...identity,
      evidence: [`Collector-validated agent category: ${agentType}`],
    };
  }

  if (item.security_ecosystem || isResourceList(item)) return null;

  const searchable = sourceText(item);
  if (!searchable.trim()) return null;

  const matches = identityRules
    .map((rule) => ({
      rule,
      evidence: rule.patterns
        .map((pattern) => searchable.match(pattern)?.[0])
        .filter((match): match is string => Boolean(match)),
    }))
    .filter((match) => match.evidence.length > 0)
    .sort((a, b) => b.evidence.length - a.evidence.length);

  const best = matches[0];
  if (!best) return null;

  return {
    role: best.rule.role,
    useCases: best.rule.useCases,
    evidence: [...new Set(best.evidence)].slice(0, 3),
  };
}
