import assert from "node:assert/strict";
import test from "node:test";
import {
  CATEGORIES,
  assignCategories,
  categoriesForSearchTerm,
  categoryFromLegacyParam,
  primaryCategoryLabel,
} from "../lib/categories.ts";
import { buildCatalogEntities, dedupeDuplicateApps } from "../lib/entities.ts";
import { matchesExploreSearch } from "../lib/explore-search.ts";
import { getCategoryEntities, getCategoryHubs, getEligibleCategories } from "../lib/seo-hubs.ts";
import { buildRssFeedXml } from "../lib/rss.ts";

test("exactly 10 visitor categories with unique slugs", () => {
  assert.equal(CATEGORIES.length, 10);
  assert.equal(new Set(CATEGORIES.map((c) => c.slug)).size, 10);
  assert.deepEqual(
    CATEGORIES.map((c) => c.label),
    [
      "Coding & developer tools",
      "AI agents & automation",
      "Video & audio",
      "Images & design",
      "Writing & marketing",
      "Research & documents",
      "Local & private AI",
      "Chat & assistants",
      "Security & safety",
      "Models",
    ],
  );
});

test("audit wrong examples land in the right category", () => {
  const cases = [
    // Suno: music/vocals app previously "Developer tools & infrastructure"
    [{ title: "Suno Studio 2.1", description: "More control over video, vocals, and tools.", kinds: ["apps"], internalCategory: "Developer tools & infrastructure" }, "video-audio"],
    [{ title: "Faceswap / Headswap", description: "Swap faces in photos and video.", kinds: ["apps"], internalCategory: "Developer tools & infrastructure" }, "images-design"],
    [{ title: "Chotu TTS", description: "One-megabyte text-to-speech, running in your browser", tags: ["text-to-speech", "tts", "on-device"], kinds: ["apps"], internalCategory: "Developer tools & infrastructure" }, "video-audio"],
    [{ title: "ZONOS3 Small", description: "Fast text-to-speech model demo", kinds: ["apps"] }, "video-audio"],
    // n8n: workflow automation, not generic agent tools
    [{ title: "n8n", description: "n8n is a workflow automation platform that combines AI capabilities with business process automation.", tags: ["automation", "workflow"], kinds: ["apps"], internalCategory: "Agent tools & integrations" }, "agents-automation"],
    // Qwen-Image: image Space whose mcp-server topic made it "Agent tools"
    [{ title: "Qwen-Image 2.1 Uncensored Omni", description: "Text-to-image and editing, Turbo 8-step or 35-step", tags: ["image-editing", "text-to-image", "mcp-server"], kinds: ["apps"], internalCategory: "Agent tools & integrations" }, "images-design"],
    [{ title: "Eleven Lipsync", description: "Lip sync any video to new audio.", kinds: ["apps"] }, "video-audio"],
    [{ title: "Ming Image Design Studio", description: "Design studio for AI images.", tags: ["image-generation"], kinds: ["apps"] }, "images-design"],
    [{ title: "ArcReel", description: "AI short drama studio.", tags: ["ai-video-generator", "image-to-video", "ai-agent"], kinds: ["apps"] }, "video-audio"],
    [{ title: "leon-ai/leon", description: "Leon is your open-source personal assistant.", tags: ["personal-assistant", "chatbot", "speech-to-text"], kinds: ["repos"], internalCategory: "Generative media & audio" }, "chat-assistants"],
    [{ title: "f/prompts.chat", description: "Share, discover, and collect prompts from the community.", kinds: ["repos"] }, "writing-marketing"],
    [{ title: "Comfy-Org/ComfyUI", description: "The most powerful and modular diffusion model GUI. The fastest local inference engine.", tags: ["stable-diffusion"], kinds: ["repos"] }, "images-design"],
  ];
  for (const [input, expected] of cases) {
    const result = assignCategories(input);
    assert.equal(result[0], expected, `${input.title} -> ${result.join(",")}`);
    assert.ok(result.length <= 3);
  }
});

test("no default bucket: unmatched tools are uncategorized, not Developer tools", () => {
  const result = assignCategories({
    title: "SkillRabbit",
    description: "Run expert methodologies, without needing to be one.",
    kinds: ["apps"],
    internalCategory: "Developer tools & infrastructure",
  });
  assert.deepEqual(result, []);
  assert.equal(primaryCategoryLabel(result), "Uncategorized");
});

test("false positives: passing mentions do not outvote purpose", () => {
  // Telegram bot with its own API key is not a marketing/security tool.
  const bot = assignCategories({
    title: "acme/telegram-coding-bot",
    description: "A coding assistant bot for Telegram. Bring your own API key. Support via WhatsApp.",
    kinds: ["repos"],
  });
  assert.ok(bot.includes("coding"));
  assert.ok(!bot.includes("writing-marketing"));
  assert.ok(!bot.includes("security-safety"));

  // Security research discussing jailbreaks stays security, not chat.
  const research = assignCategories({
    title: "acme/jailbreak-defense",
    description: "Security research on jailbreak detection and prompt injection defense for chatbots.",
    kinds: ["repos"],
  });
  assert.equal(research[0], "security-safety");

  // A Shopify app mentioning marketing copy in passing is not primarily marketing
  // unless copywriting is its purpose.
  const shop = assignCategories({
    title: "acme/shopify-inventory-sync",
    description: "Sync inventory and orders for your Shopify store. Workflow automation for commerce.",
    kinds: ["apps"],
  });
  assert.ok(!shop.includes("writing-marketing"));
});

test("models always include Models, purpose category first", () => {
  const speech = assignCategories({
    title: "openai/whisper-large",
    description: "Speech recognition model.",
    kinds: ["models"],
    pipelineTag: "automatic-speech-recognition",
  });
  assert.deepEqual(speech, ["video-audio", "models"]);

  const gguf = assignCategories({
    title: "unsloth/Qwen-Image-Turbo-GGUF",
    description: "GGUF quantized image model.",
    tags: ["gguf"],
    kinds: ["models"],
    pipelineTag: "text-to-image",
  });
  assert.ok(gguf.includes("images-design"));
  assert.ok(gguf.includes("models"));
  assert.ok(gguf.length <= 3);

  const plain = assignCategories({ title: "acme/mystery", description: "", kinds: ["models"] });
  assert.deepEqual(plain, ["models"]);
});

test("search synonyms map visitor words to categories", () => {
  assert.ok(categoriesForSearchTerm("copywriting").includes("writing-marketing"));
  assert.ok(categoriesForSearchTerm("seo").includes("writing-marketing"));
  assert.ok(categoriesForSearchTerm("marketing").includes("writing-marketing"));
  assert.ok(categoriesForSearchTerm("coding").includes("coding"));

  const entry = {
    title: "f/prompts.chat",
    description: "Share and collect prompts.",
    category: "Writing & marketing",
    categories: ["writing-marketing"],
  };
  assert.equal(matchesExploreSearch(entry, "copywriting"), true);
  assert.equal(matchesExploreSearch(entry, "seo"), true);
  assert.equal(matchesExploreSearch(entry, "marketing"), true);
});

test("legacy audience/task params map to visitor categories", () => {
  assert.equal(categoryFromLegacyParam("marketers"), "writing-marketing");
  assert.equal(categoryFromLegacyParam("developers"), "coding");
  assert.equal(categoryFromLegacyParam("hackers"), "security-safety");
  assert.equal(categoryFromLegacyParam("writing-marketing"), "writing-marketing");
  assert.equal(categoryFromLegacyParam("nonsense"), null);
});

test("duplicate apps collapse, same-name different tools survive", () => {
  const tool = (name, description, url, likes, topics = []) => ({
    name, description, url, categories: ["Developer tools & infrastructure"],
    discovery_sources: [{ type: "huggingface", url }],
    signals: { likes, topics },
  });
  const entities = buildCatalogEntities({
    tools: [
      tool("Chotu TTS", "One-megabyte text-to-speech, running in your browser", "https://huggingface.co/spaces/a/Chotu-TTS", 37, ["text-to-speech", "tts", "on-device"]),
      tool("Chotu TTS", "One-megabyte text-to-speech, running in your browser", "https://huggingface.co/spaces/b/Chotu-TTS", 3, ["text-to-speech", "tts", "on-device"]),
      tool("Chotu TTS", "On-device neural TTS in your browser via WebAssembly", "https://huggingface.co/spaces/c/chotu-tts", 4, ["text-to-speech", "tts", "on-device", "wasm"]),
      tool("Chat", "A chat client for teams.", "https://example.com/chat-a", 5),
      tool("Chat", "Recipes and cooking timers for home chefs.", "https://example.com/chat-b", 9),
    ],
  });
  const chotu = entities.filter((e) => e.title === "Chotu TTS");
  assert.equal(chotu.length, 1);
  assert.equal(chotu[0].likes, 37);
  assert.equal(chotu[0].category, "Video & audio");
  assert.equal(entities.filter((e) => e.title === "Chat").length, 2);
  assert.equal(typeof dedupeDuplicateApps, "function");
});

test("category hubs cover all 10 across apps, repos and models", () => {
  const entities = buildCatalogEntities({
    tools: [{
      name: "Suno Studio", description: "Music generation with vocals.",
      url: "https://example.com/suno", categories: ["Developer tools & infrastructure"],
      discovery_sources: [{ type: "web", url: "https://example.com/suno" }], signals: { likes: 10 },
    }],
    items: [{
      title: "acme/agent-framework", description: "An AI agent framework with MCP server support.",
      url: "https://github.com/acme/agent-framework", category: "AI agent ecosystem",
      agent_ecosystem: true, stars: 5000,
    }],
    modelTrends: [{
      name: "acme/whisper", url: "https://huggingface.co/acme/whisper",
      pipeline_tag: "automatic-speech-recognition", description: "Speech recognition.",
      downloads_30d: 1000, likes: 50, latest_observed: "2026-12-23", tags: [], observations: [],
    }],
  });
  const hubs = getCategoryHubs(entities);
  assert.equal(hubs.length, 10);
  const video = hubs.find((h) => h.id === "video-audio");
  assert.equal(video.itemCount, 2); // app + model
  const agents = getCategoryEntities(entities, "ai-agents-automation");
  assert.equal(agents.length, 1);
  assert.equal(agents[0].title, "acme/agent-framework");
  assert.equal(getCategoryEntities(entities, "nope"), null);
  // Small hubs still exist as pages but stay out of the sitemap set.
  assert.ok(getEligibleCategories(entities).every((h) => h.itemCount >= 3));
});

test("RSS publishes visitor categories and filters by them", () => {
  const report = {
    date: "2026-12-23", collected_at: "2026-12-23T00:00:00Z", total: 2, score_max: 65,
    sources_unavailable: [], top_discoveries: [], sections: [],
    items: [
      {
        title: "acme/mcp-router", url: "https://github.com/acme/mcp-router",
        category: "AI agent ecosystem", agent_ecosystem: true,
        description: "MCP server router for AI agents.", updated: "2026-12-23",
      },
      {
        title: "acme/voice-studio", url: "https://github.com/acme/voice-studio",
        category: "Generative media & audio",
        description: "Text-to-speech voice cloning studio.", updated: "2026-12-23",
      },
    ],
  };
  const xml = buildRssFeedXml(report, { siteUrl: "https://example.com" });
  assert.ok(xml.includes("<category>AI agents &amp; automation</category>"));
  assert.ok(xml.includes("<category>Video &amp; audio</category>"));
  assert.ok(!xml.includes("<category>AI agent ecosystem</category>"));

  const filtered = buildRssFeedXml(report, { siteUrl: "https://example.com", category: "video-audio" });
  assert.ok(filtered.includes("voice-studio"));
  assert.ok(!filtered.includes("mcp-router"));
});
