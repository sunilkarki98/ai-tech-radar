import assert from "node:assert/strict";
import test from "node:test";

const hubsModule = await import("../lib/seo-hubs.ts").catch(() => null);

const categoryLabels = [
  "Developer tools & infrastructure",
  "Generative media",
  "Agent tools & integrations",
  "Model APIs & inference",
  "Marketing & growth",
];

function tool(id, categories) {
  return {
    name: id,
    description: `Description for ${id}`,
    url: `https://apps.example/${id}`,
    categories,
    discovery_sources: [],
  };
}

test("publishes the five populated category hubs with stable slugs", () => {
  assert.ok(hubsModule, "SEO hub helpers should exist");
  const tools = categoryLabels.flatMap((label, categoryIndex) =>
    Array.from({ length: 3 }, (_, itemIndex) => tool(`category-${categoryIndex}-${itemIndex}`, [label])),
  );

  assert.deepEqual(
    hubsModule.getEligibleToolCategories(tools).map(({ slug, label, itemCount }) => ({ slug, label, itemCount })),
    [
      { slug: "developer-tools-infrastructure", label: "Developer tools & infrastructure", itemCount: 3 },
      { slug: "generative-media", label: "Generative media", itemCount: 3 },
      { slug: "agent-tools-integrations", label: "Agent tools & integrations", itemCount: 3 },
      { slug: "model-apis-inference", label: "Model APIs & inference", itemCount: 3 },
      { slug: "marketing-growth", label: "Marketing & growth", itemCount: 3 },
    ],
  );
});

test("counts each tool once and excludes categories below the three-tool threshold", () => {
  assert.ok(hubsModule, "SEO hub helpers should exist");
  const tools = [
    tool("dev-1", [categoryLabels[0], categoryLabels[0]]),
    tool("dev-1", [categoryLabels[0]]),
    tool("dev-2", [categoryLabels[0]]),
    tool("dev-3", [categoryLabels[0]]),
    tool("media-1", [categoryLabels[1]]),
    tool("media-2", [categoryLabels[1]]),
  ];

  assert.deepEqual(
    hubsModule.getEligibleToolCategories(tools).map(({ slug, itemCount }) => ({ slug, itemCount })),
    [{ slug: "developer-tools-infrastructure", itemCount: 3 }],
  );
  assert.equal(hubsModule.getCategoryTools(tools, "generative-media"), null);
  assert.equal(hubsModule.getCategoryTools(tools, "unknown-category"), null);
  assert.equal(hubsModule.getCategoryTools(tools, "developer-tools-infrastructure").length, 3);
});

test("maps each discovery source to its stable hub slug", () => {
  assert.equal(typeof hubsModule?.getEligibleToolSources, "function");
  const sourceTypes = ["github", "huggingface", "hacker_news", "product_hunt"];
  const tools = sourceTypes.flatMap((type, sourceIndex) =>
    Array.from({ length: 5 }, (_, itemIndex) => ({
      ...tool(`source-${sourceIndex}-${itemIndex}`, []),
      discovery_sources: [{ type, url: `https://sources.example/${type}/${itemIndex}` }],
    })),
  );

  assert.deepEqual(
    hubsModule.getEligibleToolSources(tools).map(({ slug, label, sourceType }) => ({ slug, label, sourceType })),
    [
      { slug: "github", label: "GitHub", sourceType: "github" },
      { slug: "huggingface", label: "Hugging Face", sourceType: "huggingface" },
      { slug: "hacker-news", label: "Hacker News", sourceType: "hacker_news" },
      { slug: "product-hunt", label: "Product Hunt", sourceType: "product_hunt" },
    ],
  );
});

test("counts a tool once per source and hides sources below the five-tool threshold", () => {
  assert.equal(typeof hubsModule?.getSourceTools, "function");
  const tools = [
    ...Array.from({ length: 5 }, (_, index) => ({
      ...tool(`github-${index}`, []),
      discovery_sources: [{ type: "github", url: `https://github.com/example/${index}` }],
    })),
    {
      ...tool("github-0", []),
      discovery_sources: [
        { type: "github", url: "https://github.com/example/0" },
        { type: "github", url: "https://github.com/example/0/discussion" },
      ],
    },
    ...Array.from({ length: 4 }, (_, index) => ({
      ...tool(`hf-${index}`, []),
      discovery_sources: [{ type: "huggingface", url: `https://huggingface.co/spaces/example/${index}` }],
    })),
  ];

  assert.deepEqual(
    hubsModule.getEligibleToolSources(tools).map(({ slug, itemCount }) => ({ slug, itemCount })),
    [{ slug: "github", itemCount: 5 }],
  );
  assert.equal(hubsModule.getSourceTools(tools, "github").length, 5);
  assert.equal(hubsModule.getSourceTools(tools, "huggingface"), null);
  assert.equal(hubsModule.getSourceTools(tools, "unknown"), null);
});
