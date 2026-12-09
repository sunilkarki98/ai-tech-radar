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

const categoryEvidence = {
  "Developer tools & infrastructure": "A developer SDK and TypeScript library for building software.",
  "Generative media": "An AI image generation and video editing application for creators.",
  "Agent tools & integrations": "AI agent tools and MCP integrations for automated workflows.",
  "Model APIs & inference": "A model inference API gateway and model serving platform.",
  "Marketing & growth": "An SEO marketing and lead generation platform for businesses.",
};

function tool(id, categories) {
  return {
    name: id,
    description: categories.length ? categoryEvidence[categories[0]] : `Description for ${id}`,
    url: `https://apps.example/${id}`,
    categories,
    discovery_sources: [],
  };
}

test("publishes populated category hubs using the unified labels and stable legacy slugs", () => {
  assert.ok(hubsModule, "SEO hub helpers should exist");
  const tools = categoryLabels.flatMap((label, categoryIndex) =>
    Array.from({ length: 3 }, (_, itemIndex) => tool(`category-${categoryIndex}-${itemIndex}`, [label])),
  );

  assert.deepEqual(
    hubsModule.getEligibleToolCategories(tools).map(({ slug, label, itemCount }) => ({ slug, label, itemCount })),
    [
      { slug: "agent-tools-integrations", label: "Agents & automation", itemCount: 3 },
      { slug: "model-apis-inference", label: "Models & inference", itemCount: 3 },
      { slug: "developer-tools-infrastructure", label: "Developer tools & infrastructure", itemCount: 3 },
      { slug: "generative-media", label: "Generative media", itemCount: 3 },
      { slug: "marketing-growth", label: "Business & marketing", itemCount: 3 },
    ],
  );
});

test("uses a legacy category when the product description has no specific capability evidence", () => {
  const tools = [
    ...Array.from({ length: 3 }, (_, index) => ({
      ...tool(`inference-${index}`, ["Model APIs & inference"]),
      description: "A simple hosted product for teams.",
    })),
  ];

  assert.deepEqual(
    hubsModule.getEligibleToolCategories(tools).map(({ slug, label }) => ({ slug, label })),
    [{ slug: "model-apis-inference", label: "Models & inference" }],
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
    [
      { slug: "developer-tools-infrastructure", itemCount: 3 },
    ],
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
