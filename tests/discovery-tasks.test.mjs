import assert from "node:assert/strict";
import test from "node:test";
const { DISCOVERY_TASKS, matchesDiscoveryTask } = await import("../lib/discovery-tasks.ts");

test("task presets have unique IDs and usable search terms", () => {
  const ids = DISCOVERY_TASKS.map((task) => task.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const task of DISCOVERY_TASKS) {
    assert.ok(task.label.length > 0);
    assert.ok(task.searchTerms.length > 0);
  }
});

test("audio task matches speech and transcription tools, not unrelated entries", () => {
  const speechTool = {
    title: "Voice Desk",
    description: "A speech transcription assistant.",
    category: "Productivity",
    tool: { categories: ["Speech & audio"], signals: { topics: ["transcription"] } },
  };
  const codeTool = { title: "Code Runner", description: "A coding environment.", category: "Developer tools" };
  assert.equal(matchesDiscoveryTask(speechTool, "audio"), true);
  assert.equal(matchesDiscoveryTask(codeTool, "audio"), false);
});

test("agent task finds MCP and automation projects", () => {
  const project = { title: "Workflow Bridge", description: "Connects MCP servers and agent workflows.", category: "Developer tools" };
  assert.equal(matchesDiscoveryTask(project, "agents"), true);
});
