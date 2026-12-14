import { TASK_DEFINITIONS } from "./taxonomy.mjs";
import { CURATED_WORKFLOWS } from "../data/workflows.mjs";

const FREE_INTENT_PATTERN = /\b(free|open[\s-]?source|foss|local|locally|self[\s-]?host(?:ed)?|zero[\s-]?cost|no[\s-]?cost|budget)\b/i;

const TASK_SYNONYMS = {
  "video-production": ["faceless", "youtube", "reels", "shorts", "tiktok", "video", "edit", "clips", "explainer", "mp4"],
  "image-design": ["image", "thumbnail", "poster", "graphic", "design", "logo", "3d", "ui", "mockup", "banner", "photo", "ad creative"],
  "audio-voice": ["voice", "voiceover", "narration", "podcast", "speech", "tts", "audio", "transcribe", "dubbing"],
  "agents-mcp": ["agent", "agents", "mcp", "multi-agent", "tool calling", "cursor", "claude code", "codex"],
  "local-ai": ["local", "offline", "private", "ollama", "gguf", "mlx", "vram", "gpu", "fine-tune", "finetune", "open weights"],
  automation: ["automate", "automation", "workflow", "scrape", "crawl", "schedule", "digest", "webhook", "n8n"],
  "app-dev": ["website", "web app", "app", "software", "build", "landing page", "code", "coding", "frontend", "cli", "repo"],
  "research-docs": ["paper", "papers", "research", "pdf", "zotero", "citations", "summarize", "knowledge graph", "rag"],
  "marketing-content": ["marketing", "campaign", "ads", "ad", "copy", "seo", "social media", "newsletter", "prompt"],
};

function tokenizeQuery(query) {
  return [...new Set(
    query
      .toLowerCase()
      .split(/[^a-z0-9.+-]+/)
      .filter((token) => token.length >= 2),
  )];
}

export function matchUserIntent(rawQuery, entities = []) {
  const query = String(rawQuery || "").trim();
  const normalized = query.toLowerCase();
  const tokens = tokenizeQuery(query);
  const preferFree = FREE_INTENT_PATTERN.test(normalized);

  if (!query) {
    return {
      query: "",
      preferFree: false,
      matchedTasks: [],
      matchedWorkflows: [],
      matchedEntities: [],
    };
  }

  const taskScores = [];
  for (const task of TASK_DEFINITIONS) {
    const synonyms = TASK_SYNONYMS[task.id] ?? [];
    const combinedKeywords = [...new Set([...task.keywords, ...synonyms])];
    const hits = [];

    for (const kw of combinedKeywords) {
      if (normalized.includes(kw)) hits.push(kw);
    }

    const labelWords = tokenizeQuery(task.label);
    for (const word of labelWords) {
      if (tokens.includes(word) && !hits.includes(word)) hits.push(word);
    }

    if (hits.length > 0) {
      taskScores.push({
        task,
        score: hits.length,
        matchedKeywords: hits.slice(0, 4),
      });
    }
  }

  taskScores.sort((a, b) => b.score - a.score);
  const matchedTaskIds = new Set(taskScores.map((entry) => entry.task.id));

  const matchedWorkflows = CURATED_WORKFLOWS.map((workflow) => {
    let score = 0;
    const reasons = [];
    if (matchedTaskIds.has(workflow.taskId)) {
      const taskRank = taskScores.findIndex((t) => t.task.id === workflow.taskId);
      score += taskRank === 0 ? 8 : 5;
      const taskLabel = TASK_DEFINITIONS.find((t) => t.id === workflow.taskId)?.shortLabel;
      if (taskLabel) reasons.push(`Built for ${taskLabel}`);
    }

    const wfHaystack = `${workflow.title} ${workflow.summary} ${workflow.intendedOutcome} ${workflow.steps.map((s) => `${s.title} ${s.action}`).join(" ")}`.toLowerCase();
    const tokenHits = tokens.filter((token) => wfHaystack.includes(token));
    if (tokenHits.length > 0) {
      score += tokenHits.length * 2;
      reasons.push(`Matches: ${tokenHits.slice(0, 3).join(", ")}`);
    }

    if (preferFree && /free|open|\$0|self-host/i.test(workflow.costProfile)) {
      score += 3;
      reasons.push(workflow.costProfile);
    }

    return { workflow, score, reasons };
  })
    .filter((entry) => entry.score >= 3)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);

  const matchedEntities = entities
    .map((entity) => {
      let score = 0;
      const reasons = [];
      const entityTasks = Array.isArray(entity.tasks) ? entity.tasks : [];

      for (let i = 0; i < taskScores.length; i += 1) {
        if (entityTasks.includes(taskScores[i].task.id)) {
          score += i === 0 ? 6 : 3;
          reasons.push(taskScores[i].task.shortLabel);
        }
      }

      const haystack = `${entity.title} ${entity.description} ${entity.category} ${(entity.capabilities ?? []).join(" ")}`.toLowerCase();
      const termHits = tokens.filter(
        (token) =>
          token !== "free" &&
          token !== "tools" &&
          token !== "using" &&
          token !== "want" &&
          haystack.includes(token),
      );
      if (termHits.length > 0) {
        score += termHits.length * 3;
        reasons.push(`Matches ${termHits.slice(0, 2).join(", ")}`);
      }

      if (preferFree) {
        if (entity.costTier === "open_source_free") {
          score += 5;
          reasons.push("Open-source / Free");
        } else if (entity.costTier === "free_tier" || entity.costTier === "freemium") {
          score += 2;
          reasons.push(entity.costLabel);
        }
      } else if (entity.enrichment) {
        score += 2;
      }

      if (typeof entity.stars === "number" && entity.stars > 1000) score += 1;

      return { entity, score, reasons: [...new Set(reasons)].slice(0, 3) };
    })
    .filter((entry) => entry.score >= (preferFree ? 5 : 4))
    .sort((a, b) => b.score - a.score)
    .slice(0, 8);

  return {
    query,
    preferFree,
    matchedTasks: taskScores.map((entry) => entry.task),
    matchedWorkflows,
    matchedEntities,
  };
}
