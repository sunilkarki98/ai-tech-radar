import assert from "node:assert/strict";
import test from "node:test";
import { getProjectIdentity } from "../lib/project-identity.ts";

test("classifies collector-validated agent ecosystem items with transparent evidence", () => {
  const identity = getProjectIdentity({
    title: "obra/superpowers",
    url: "https://github.com/obra/superpowers",
    category: "AI agent ecosystem",
    agent_ecosystem: true,
    agent_type: "Agent skills",
  });

  assert.ok(identity);
  assert.equal(identity.role, "Reusable agent skills & workflows");
  assert.ok(identity.useCases.length > 0);
  assert.deepEqual(identity.evidence, ["Collector-validated agent category: Agent skills"]);
});

test("classifies coding agents, agent runtimes, and evaluation benchmarks from repo metadata", () => {
  const codingTui = getProjectIdentity({
    title: "agentty-xyz/agentty",
    url: "https://github.com/agentty-xyz/agentty",
    category: "Emerging AI projects (1–500 stars)",
    description: "Agentic Development Environment (ADE) in your terminal",
  });
  const benchmark = getProjectIdentity({
    title: "TIGER-AI-Lab/WebsiteBench",
    url: "https://github.com/TIGER-AI-Lab/WebsiteBench",
    category: "New AI projects",
    description: "Benchmarking suite to evaluate AI agents on real website reconstruction tasks.",
    topics: ["agent-benchmark", "website-builder"],
  });

  assert.equal(codingTui?.role, "AI coding assistant & code generation");
  assert.equal(benchmark?.role, "LLM evaluation & benchmarking");
});

test("returns null for Hacker News discussions, security items, and curated awesome lists", () => {
  const hnItem = {
    title: "Show HN: New AI workflow builder",
    url: "https://news.ycombinator.com/item?id=12345",
    category: "Hacker News discussions",
    description: "Open-source workflow automation discussion.",
  };
  const secItem = {
    title: "example/netscan",
    url: "https://github.com/example/netscan",
    category: "Security & Ethical Hacking",
    security_ecosystem: true,
    description: "AI coding assistant security test.",
  };
  const awesomeList = {
    title: "someone/awesome-ai-agents",
    url: "https://github.com/someone/awesome-ai-agents",
    category: "Established AI projects",
    description: "A curated list of multi-agent frameworks and coding agents.",
  };
  const vagueProject = {
    title: "someone/mystery-ai",
    url: "https://github.com/someone/mystery-ai",
    category: "New AI projects",
    description: "Next generation AI platform for everything.",
  };

  assert.equal(getProjectIdentity(hnItem), null);
  assert.equal(getProjectIdentity(secItem), null);
  assert.equal(getProjectIdentity(awesomeList), null);
  assert.equal(getProjectIdentity(vagueProject), null);
});
