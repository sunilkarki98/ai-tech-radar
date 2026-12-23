import assert from "node:assert/strict";
import test from "node:test";
import {
  buildBadgeEmbed,
  buildShareMetadata,
  defaultOpenGraphImage,
  latestValidDate,
} from "../lib/sharing.ts";

test("buildShareMetadata carries the site preview image into Open Graph and Twitter cards", () => {
  const metadata = buildShareMetadata({
    title: "Trending AI Apps, Repos & Models — AI Tech Radar",
    description: "What’s moving now.",
    url: "/trending",
  });

  assert.equal(metadata.openGraph.title, "Trending AI Apps, Repos & Models — AI Tech Radar");
  assert.equal(metadata.openGraph.url, "/trending");
  assert.equal(metadata.openGraph.type, "website");
  assert.deepEqual(metadata.openGraph.images, [{ ...defaultOpenGraphImage }]);
  assert.equal(metadata.twitter.card, "summary_large_image");
  assert.equal(metadata.twitter.title, metadata.openGraph.title);
  assert.deepEqual(metadata.twitter.images, [defaultOpenGraphImage.url]);

  const article = buildShareMetadata({
    title: "owner/repo — AI Tech Radar",
    description: "A project.",
    url: "/tools/owner--repo",
    type: "article",
  });
  assert.equal(article.openGraph.type, "article");
  assert.equal(article.openGraph.images[0].url, "/opengraph-image");
});

test("latestValidDate picks the newest parseable value and ignores junk", () => {
  assert.equal(
    latestValidDate(["2026-12-20", null, "not-a-date", "2026-12-22T10:00:00Z", undefined])?.toISOString(),
    "2026-12-22T10:00:00.000Z",
  );
  assert.equal(
    latestValidDate([new Date("2026-12-21T00:00:00Z"), "2026-12-20"])?.toISOString(),
    "2026-12-21T00:00:00.000Z",
  );
  assert.equal(latestValidDate([]), undefined);
  assert.equal(latestValidDate([null, undefined, "", "nope"]), undefined);
});

test("buildBadgeEmbed builds Markdown and HTML snippets linking badge to profile", () => {
  const embed = buildBadgeEmbed({
    siteUrl: "https://www.aitechradar.dev/",
    slug: "owner--repo",
  });

  assert.equal(embed.badgeUrl, "https://www.aitechradar.dev/api/badge/owner--repo");
  assert.equal(embed.profileUrl, "https://www.aitechradar.dev/tools/owner--repo");
  assert.equal(
    embed.markdown,
    "[![Featured on AI Tech Radar](https://www.aitechradar.dev/api/badge/owner--repo)](https://www.aitechradar.dev/tools/owner--repo)",
  );
  assert.equal(
    embed.html,
    '<a href="https://www.aitechradar.dev/tools/owner--repo"><img src="https://www.aitechradar.dev/api/badge/owner--repo" alt="Featured on AI Tech Radar" /></a>',
  );
});

test("buildBadgeEmbed encodes slugs that need escaping", () => {
  const embed = buildBadgeEmbed({
    siteUrl: "https://www.aitechradar.dev",
    slug: 'weird "slug" & <co>',
  });

  assert.equal(embed.badgeUrl.includes('"'), false);
  assert.equal(embed.html.includes("<co>"), false);
  assert.ok(embed.markdown.includes(encodeURIComponent('weird "slug" & <co>')));
});
