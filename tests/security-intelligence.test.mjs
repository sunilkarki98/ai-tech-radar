import assert from "node:assert/strict";
import test from "node:test";
import { buildCatalogEntities } from "../lib/entities.ts";
import {
  SECURITY_CATEGORIES,
  matchSecurityTypes,
  withInferredSecurity,
} from "../lib/security-classification.ts";
import { getSecurityToolRole } from "../lib/security-tool-role.ts";
import { TASK_DEFINITIONS, classifyEntityTasks } from "../lib/taxonomy.mjs";

const decepticonItem = {
  title: "BitterSecurity/Decepticon",
  url: "https://github.com/BitterSecurity/Decepticon",
  description: "Autonomous Hacking Agent for Red Team",
  category: "Recently active projects",
  topics: [
    "agent",
    "ai",
    "ai-penetration-testing",
    "autonomous-exploit-testing",
    "cybersecurity",
    "hacking",
    "langchain",
    "pentest",
  ],
  stars: 17268,
  license: "Apache-2.0",
  updated: "2026-12-16",
  homepage: "https://decepticon.red",
  language: "Python",
};

test("security taxonomy exposes a security task category", () => {
  const securityTask = TASK_DEFINITIONS.find((task) => task.id === "security-testing");
  assert.ok(securityTask, "security-testing task should be registered");
  assert.ok(securityTask.capabilities.includes("Penetration testing"));
});

test("security tools classify into the security task with concrete capabilities", () => {
  const result = classifyEntityTasks({
    title: decepticonItem.title,
    description: decepticonItem.description,
    category: decepticonItem.category,
    radarItem: { ...decepticonItem, security_ecosystem: true, security_types: ["Penetration testing frameworks"] },
  });
  assert.ok(result.tasks.includes("security-testing"));
  assert.ok(result.capabilities.includes("Penetration testing"));
  assert.ok(result.capabilities.includes("Vulnerability & exploit assessment"));
});

test("matchSecurityTypes detects penetration testing frameworks from title and description", () => {
  const types = matchSecurityTypes(decepticonItem);
  assert.ok(types.includes("Penetration testing frameworks"));
  assert.ok(types.every((type) => SECURITY_CATEGORIES.includes(type)));
});

test("matchSecurityTypes ignores noisy non-security topics", () => {
  const videoTool = {
    title: "JuneYaooo/rea-video",
    description: "Reverse-engineer any video, shot by shot, and how to remake it in the open VIDEO.md format.",
    topics: ["reverse-engineering", "video-editing", "remotion"],
  };
  assert.deepEqual(matchSecurityTypes(videoTool), []);
  const socialSearch = {
    title: "mvanhorn/last30days-skill",
    description: "An agentic social search engine researching any topic across Reddit, X and YouTube.",
    topics: ["osint", "artificial-intelligence", "social"],
  };
  assert.deepEqual(matchSecurityTypes(socialSearch), []);
});

test("withInferredSecurity fills missing security tags without overwriting existing ones", () => {
  const inferred = withInferredSecurity(decepticonItem);
  assert.equal(inferred.security_ecosystem, true);
  assert.equal(inferred.security_type, "Penetration testing frameworks");
  assert.deepEqual(inferred.security_types, ["Penetration testing frameworks"]);

  const curated = withInferredSecurity({
    ...decepticonItem,
    security_ecosystem: true,
    security_type: "Custom type",
    security_types: ["Custom type"],
  });
  assert.equal(curated.security_type, "Custom type");
  assert.deepEqual(curated.security_types, ["Custom type"]);
});

test("entity catalog restores security category, focus, and role for snapshot-only security repos", () => {
  const [entity] = buildCatalogEntities({ items: [decepticonItem] });
  assert.equal(entity.category, "Security & safety");
  assert.ok(entity.categories.includes("security-safety"));
  assert.equal(entity.sourceCategory, "Security & Ethical Hacking");
  assert.equal(entity.radarItem?.security_ecosystem, true);
  assert.deepEqual(entity.radarItem?.security_types, ["Penetration testing frameworks"]);
  assert.ok(entity.tasks.includes("security-testing"));
  assert.equal(getSecurityToolRole(entity.radarItem), "Penetration testing automation");
});

test("getSecurityToolRole resolves taxonomy security types when topics are sparse", () => {
  const role = getSecurityToolRole({
    title: "Example tester",
    description: "Generic utility",
    security_ecosystem: true,
    security_type: "Penetration testing frameworks",
    security_types: ["Penetration testing frameworks"],
    topics: [],
  });
  assert.equal(role, "Penetration testing automation");
});
