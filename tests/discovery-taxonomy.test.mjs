import assert from "node:assert/strict";
import test from "node:test";
import {
  DISCOVERY_CATEGORIES,
  classifyDiscoveryCategory,
  normalizeDiscoveryCategory,
  resolveDiscoveryCategory,
  resolveProductDiscoveryCategory,
} from "../lib/discovery-taxonomy.ts";

test("defines a small, stable set of user-facing discovery categories", () => {
  assert.equal(DISCOVERY_CATEGORIES.length, 7);
  assert.equal(new Set(DISCOVERY_CATEGORIES.map((entry) => entry.id)).size, 7);
  assert.equal(new Set(DISCOVERY_CATEGORIES.map((entry) => entry.slug)).size, 7);
});

test("classifies products by what they do, not the lane that discovered them", () => {
  const cases = [
    ["Agent Reach", "Connect AI agents to useful external tools and sources.", "Agents & automation"],
    ["OmniRoute", "Route model inference requests across multiple LLM APIs and providers.", "Models & inference"],
    ["fal.ai", "APIs for image generation, video generation and creative media workloads.", "Generative media"],
    ["autoclip", "An AI video editor that turns long recordings into short clips.", "Generative media"],
    ["Daily Stock Analysis", "An LLM-powered multi-market stock analysis and business intelligence tool.", "Business & marketing"],
    ["OpenVINO", "An inference engine and model serving toolkit for optimized AI models.", "Models & inference"],
    ["Figma helper", "A UI design system and wireframe prototyping tool.", "Design & creativity"],
    ["Research assistant", "A scientific research workflow for papers and literature review.", "Research & science"],
    ["Agent evaluation harness", "Evaluate and trace tool-calling workflows for autonomous AI agents.", "Agents & automation"],
    ["TypeScript SDK", "A developer SDK and library for building software.", "Developer tools & infrastructure"],
  ];

  for (const [name, description, expected] of cases) {
    assert.equal(
      classifyDiscoveryCategory(`${name} ${description}`).label,
      expected,
      `unexpected category for ${name}`,
    );
  }
});

test("normalizes legacy category values to the stable taxonomy", () => {
  const cases = [
    ["Agent tools & integrations", "Agents & automation"],
    ["Automation & integrations", "Agents & automation"],
    ["Speech & audio", "Generative media"],
    ["Design & UI/UX", "Design & creativity"],
    ["Marketing & growth", "Business & marketing"],
    ["Model APIs & inference", "Models & inference"],
    ["Hugging Face AI papers", "Research & science"],
  ];

  for (const [legacy, expected] of cases) {
    assert.equal(normalizeDiscoveryCategory(legacy)?.label, expected);
  }
});

test("does not promote collection lanes to technology categories", () => {
  assert.equal(normalizeDiscoveryCategory("New AI projects"), null);
  assert.equal(normalizeDiscoveryCategory("Recently active projects"), null);
  assert.equal(
    resolveDiscoveryCategory(null, "MROffice is an AI office workflow assistant").label,
    "Developer tools & infrastructure",
  );
});

test("uses legacy app categories only when capability evidence cannot classify the product", () => {
  assert.equal(
    resolveProductDiscoveryCategory(["Model APIs & inference"], "A simple platform for teams.").label,
    "Models & inference",
  );
  assert.equal(
    resolveProductDiscoveryCategory(
      ["Marketing & growth", "Agent tools & integrations"],
      "AI agent orchestration and MCP integrations.",
    ).label,
    "Agents & automation",
  );
  assert.equal(
    resolveProductDiscoveryCategory([], "A generic internal utility."),
    classifyDiscoveryCategory(""),
  );
});
