import assert from "node:assert/strict";
import test from "node:test";
import { getProjectIdentity } from "../lib/project-identity.ts";

function item(overrides = {}) {
  return {
    title: "example/project",
    url: "https://github.com/example/project",
    category: "Emerging AI projects",
    ...overrides,
  };
}

test("classifies local inference from explicit source evidence", () => {
  const identity = getProjectIdentity(
    item({
      title: "opensetlabs/openset-llm",
      description: "Fast local LLM inference on plain CPUs with an OpenAI-compatible server.",
      topics: ["cpu-inference", "llm"],
    }),
  );

  assert.equal(identity?.role, "Local model runtime & inference");
  assert.ok(identity?.evidence.includes("local LLM inference"));
  assert.match(identity?.useCases.join(" "), /local or self-managed hardware/);
});

test("distinguishes coding assistants from general AI projects", () => {
  const identity = getProjectIdentity(
    item({
      description: "An AI coding assistant with code completion and code review.",
    }),
  );

  assert.equal(identity?.role, "AI coding assistant & code generation");
  assert.ok(identity?.evidence.length >= 2);
});

test("identifies RAG and retrieval tools by concrete terminology", () => {
  const identity = getProjectIdentity(
    item({
      description: "A vector database for semantic search and retrieval-augmented generation.",
    }),
  );

  assert.equal(identity?.role, "RAG & knowledge retrieval");
});

test("uses collector-validated agent subcategories", () => {
  const identity = getProjectIdentity(
    item({
      category: "AI agent ecosystem",
      agent_ecosystem: true,
      agent_type: "MCP servers & integrations",
    }),
  );

  assert.equal(identity?.role, "Model Context Protocol integration");
  assert.ok(identity?.evidence[0].includes("MCP servers & integrations"));
});

test("does not infer a role from generic AI language or category names", () => {
  assert.equal(
    getProjectIdentity(
      item({
        category: "New AI projects",
        description: "An AI-powered tool for developers.",
      }),
    ),
    null,
  );
});

test("keeps Hacker News discussions and security entries on their dedicated paths", () => {
  assert.equal(
    getProjectIdentity(item({ category: "Hacker News discussions", description: "A discussion about code generation." })),
    null,
  );
  assert.equal(
    getProjectIdentity(item({ security_ecosystem: true, description: "A web application security scanner." })),
    null,
  );
});

test("returns useful distinctions for productivity software", () => {
  const identity = getProjectIdentity(
    item({
      description: "An AI office suite with document editors, spreadsheets and presentations.",
    }),
  );

  assert.equal(identity?.role, "Document & productivity workspace");
});
