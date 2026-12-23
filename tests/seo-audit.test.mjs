import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { buildItemList } from "../lib/breadcrumb-schema.ts";
import {
  isNoindexTitle,
  passesProfileQualityGate,
  profileSitemapLastModified,
  selectIndexableProfiles,
} from "../lib/profile-seo.ts";
import { TASK_GUIDES, matchingTaskGuides } from "../lib/task-recommender.ts";

const root = new URL("..", import.meta.url).pathname;
const read = (relativePath) => readFileSync(join(root, relativePath), "utf8");

const LONG_DESCRIPTION =
  "Workflow automation platform with a visual editor, hundreds of integrations, " +
  "self-hosting support and an active open-source community behind it.";

function entity(overrides = {}) {
  return {
    id: "repo:https://github.com/example/tool",
    slug: "example-tool",
    title: "Example Tool",
    description: LONG_DESCRIPTION,
    kinds: ["repos"],
    category: "Agent tools & integrations",
    sourceHref: "https://github.com/example/tool",
    updatedAt: "2026-12-20T00:00:00.000Z",
    stars: 5_000,
    licenseStatus: "open_source",
    hostingModes: ["self_hosted"],
    costTier: "open_source_free",
    costLabel: "Open-source / Free",
    tasks: ["automation"],
    capabilities: [],
    tags: [],
    ...overrides,
  };
}

test("jailbreak/uncensored titles are noindex, security research still passes", () => {
  assert.equal(isNoindexTitle("verazuo/jailbreak_llms"), true);
  assert.equal(isNoindexTitle("Qwen-Image 2.1 Uncensored Omni"), true);
  assert.equal(isNoindexTitle("AI Safety HOT"), false);

  const jailbreak = entity({ slug: "jailbreak-llms", title: "verazuo/jailbreak_llms" });
  assert.equal(passesProfileQualityGate(jailbreak), false);
  assert.equal(selectIndexableProfiles([jailbreak]).has(jailbreak.slug), false);

  // False-positive guard: discussing jailbreaks in the description is
  // legitimate security research and must stay indexable.
  const security = entity({
    slug: "ai-safety-hot",
    title: "AI Safety HOT",
    description:
      "Daily AI safety news, papers and incidents — jailbreaks, prompt injection, " +
      "alignment, evals and governance, with a website, digest and RSS feed.",
  });
  assert.equal(passesProfileQualityGate(security), true);
});

test("sitemap lastmod falls back to catalog date for ancient/future dates", () => {
  const catalog = new Date("2026-12-23T00:00:00.000Z");
  assert.equal(
    profileSitemapLastModified("2024-12-24T00:00:00.000Z", catalog).toISOString(),
    catalog.toISOString(),
  );
  assert.equal(
    profileSitemapLastModified("2027-06-01T00:00:00.000Z", catalog).toISOString(),
    catalog.toISOString(),
  );
  assert.equal(profileSitemapLastModified("", catalog).toISOString(), catalog.toISOString());
  assert.equal(
    profileSitemapLastModified("2026-12-20T00:00:00.000Z", catalog).toISOString(),
    "2026-12-20T00:00:00.000Z",
  );
  assert.equal(profileSitemapLastModified("2026-12-20T00:00:00.000Z", undefined).toISOString(),
    "2026-12-20T00:00:00.000Z");
});

test("ItemList schema keeps ranking order, dedupes, and skips empty lists", () => {
  const list = buildItemList(
    "Best AI tools for coding",
    "/tasks/coding",
    [
      { name: "Tool A", href: "/tools/a", description: "Assistant: Best free." },
      { name: "Tool B", href: "/tools/b" },
      { name: "Tool A again", href: "/tools/a" },
    ],
    "https://www.aitechradar.dev",
    "Coding picks",
  );
  assert.equal(list["@type"], "ItemList");
  assert.equal(list.numberOfItems, 2);
  assert.equal(list.url, "https://www.aitechradar.dev/tasks/coding");
  assert.deepEqual(
    list.itemListElement.map((entry) => [entry.position, entry.url]),
    [
      [1, "https://www.aitechradar.dev/tools/a"],
      [2, "https://www.aitechradar.dev/tools/b"],
    ],
  );
  assert.equal(buildItemList("Empty", "/tasks/x", [], "https://www.aitechradar.dev"), null);
});

test("matchingTaskGuides links profiles only to genuinely matching tasks", () => {
  const videoTool = entity({
    title: "Video Editor Pro",
    description: "Edit video and make shorts with captions and voiceover",
    kinds: ["apps"],
    tasks: ["video-production"],
  });
  const guides = matchingTaskGuides(videoTool);
  assert.ok(guides.some((guide) => guide.id === "content-creation"));
  assert.ok(guides.length <= 3);

  const jailbreak = entity({ title: "Jailbreak video prompts" });
  assert.deepEqual(matchingTaskGuides(jailbreak), []);
});

test("shared footer links all six task guides and is used site-wide", () => {
  const footer = read("components/layout/site-footer.tsx");
  assert.ok(footer.includes("TASK_GUIDES.map"));
  assert.ok(footer.includes("Best AI tools for"));
  assert.ok(footer.includes('href="/rss.xml"'));
  for (const file of [
    "components/landing/landing-page.tsx",
    "components/news/news-page.tsx",
    "components/trending/trending-page.tsx",
    "app/tasks/[task]/page.tsx",
  ]) {
    assert.ok(read(file).includes("SiteFooter"), `${file} missing SiteFooter`);
  }
  assert.equal(TASK_GUIDES.length, 6);
});

test("README links the live site and task pages near the top", () => {
  const readme = read("README.md");
  const head = readme.slice(0, 1200);
  assert.ok(head.includes("https://www.aitechradar.dev"));
  for (const guide of TASK_GUIDES) {
    assert.ok(head.includes(`/tasks/${guide.id}`), `README missing /tasks/${guide.id}`);
  }
});
