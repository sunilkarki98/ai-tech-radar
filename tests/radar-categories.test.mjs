import assert from "node:assert/strict";
import test from "node:test";
import {
  AGENT_CATEGORY,
  SECURITY_CATEGORY,
  matchesAgentSubcategory,
  matchesAudience,
  matchesCategory,
  matchesSecuritySubcategory,
} from "../lib/radar-categories.ts";

test("matchesCategory checks both primary category and multi-category array", () => {
  const multiCatItem = {
    title: "obra/superpowers",
    url: "https://github.com/obra/superpowers",
    category: "Established AI projects",
    categories: [
      "Established AI projects",
      "Recently active watchlist",
      "AI agent ecosystem",
    ],
  };

  assert.equal(matchesCategory(multiCatItem, "Established AI projects"), true);
  assert.equal(matchesCategory(multiCatItem, AGENT_CATEGORY), true);
  assert.equal(matchesCategory(multiCatItem, SECURITY_CATEGORY), false);
});

test("matchesAgentSubcategory checks agent_types array in addition to primary agent_type", () => {
  const mcpAndToolItem = {
    title: "DeusData/codebase-memory-mcp",
    url: "https://github.com/DeusData/codebase-memory-mcp",
    category: AGENT_CATEGORY,
    agent_ecosystem: true,
    agent_type: "Agent tools & integrations",
    agent_types: ["Agent tools & integrations", "MCP servers & integrations"],
  };

  assert.equal(matchesAgentSubcategory(mcpAndToolItem, "all"), true);
  assert.equal(matchesAgentSubcategory(mcpAndToolItem, "Agent tools & integrations"), true);
  assert.equal(matchesAgentSubcategory(mcpAndToolItem, "MCP servers & integrations"), true);
  assert.equal(matchesAgentSubcategory(mcpAndToolItem, "Agent skills"), false);
});

test("matchesSecuritySubcategory checks security_types array in addition to primary security_type", () => {
  const secItem = {
    title: "example/scanner",
    url: "https://github.com/example/scanner",
    category: SECURITY_CATEGORY,
    security_ecosystem: true,
    security_type: "Web & API security",
    security_types: ["Web & API security", "Vulnerability assessment"],
  };

  assert.equal(matchesSecuritySubcategory(secItem, "all"), true);
  assert.equal(matchesSecuritySubcategory(secItem, "Web & API security"), true);
  assert.equal(matchesSecuritySubcategory(secItem, "Vulnerability assessment"), true);
  assert.equal(matchesSecuritySubcategory(secItem, "Recon & OSINT"), false);
});

test("matchesAudience differentiates Developers, Founders, and Creators", () => {
  const secTool = {
    title: "NationalSecurityAgency/ghidra",
    url: "https://github.com/NationalSecurityAgency/ghidra",
    category: SECURITY_CATEGORY,
    security_ecosystem: true,
    security_type: "Digital forensics & reverse engineering",
  };
  const hfDemo = {
    title: "example/image-studio",
    url: "https://huggingface.co/spaces/example/image-studio",
    category: "Hugging Face AI demos",
    likes: 40,
  };
  const awesomeList = {
    title: "VoltAgent/awesome-agent-skills",
    url: "https://github.com/VoltAgent/awesome-agent-skills",
    category: AGENT_CATEGORY,
    agent_ecosystem: true,
    agent_type: "Agent skills",
    description: "A curated collection of 1000+ agent skills.",
  };

  assert.equal(matchesAudience(secTool, "developers"), true);
  assert.equal(matchesAudience(secTool, "founders"), false);
  assert.equal(matchesAudience(secTool, "creators"), false);

  assert.equal(matchesAudience(hfDemo, "developers"), false);
  assert.equal(matchesAudience(hfDemo, "founders"), true);
  assert.equal(matchesAudience(hfDemo, "creators"), true);

  assert.equal(matchesAudience(awesomeList, "developers"), true);
  assert.equal(matchesAudience(awesomeList, "founders"), false);
  assert.equal(matchesAudience(awesomeList, "creators"), false);
});
