import assert from "node:assert/strict";
import test from "node:test";
import { resolveTechIconKind } from "../lib/tech-icon-kind.ts";

test("resolveTechIconKind selects accurate tech icons for sources, languages, agents, and tool categories", () => {
  assert.equal(resolveTechIconKind({ category: "Hugging Face AI demos" }), "huggingface");
  assert.equal(resolveTechIconKind({ category: "Hugging Face AI papers" }), "paper");
  assert.equal(resolveTechIconKind({ category: "OpenRouter model" }), "openrouter");
  assert.equal(resolveTechIconKind({ sourceTypes: ["openrouter"] }), "openrouter");
  assert.equal(resolveTechIconKind({ category: "Hacker News discussions" }), "hackernews");
  assert.equal(resolveTechIconKind({ agentEcosystem: true, agentType: "MCP servers & integrations" }), "mcp");
  assert.equal(resolveTechIconKind({ language: "TypeScript" }), "typescript");
  assert.equal(resolveTechIconKind({ language: "Python" }), "python");
  assert.equal(resolveTechIconKind({ language: "Rust" }), "rust");
  assert.equal(resolveTechIconKind({ toolCategory: "Design & UI/UX" }), "design");
  assert.equal(resolveTechIconKind({ toolCategory: "Marketing & growth" }), "marketing");
  assert.equal(resolveTechIconKind({ toolCategory: "Speech & audio" }), "audio");
  assert.equal(resolveTechIconKind({}), "code");
});
