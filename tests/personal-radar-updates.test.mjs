import assert from "node:assert/strict";
import test from "node:test";
import {
  detectSavedProjectUpdates,
  detectSavedToolUpdates,
  isSavedProjectUpdate,
  mergeSavedDiscoveredTool,
  mergeSavedRadarItem,
  normalizeWatchlistUrl,
  reconcileLiveCheckResults,
} from "../lib/personal-radar-updates.ts";

const previousItem = {
  title: "example/tool",
  url: "https://github.com/example/tool",
  category: "Established AI projects",
  description: "An example developer tool.",
  stars: 100,
  forks: 20,
  updated: "2026-11-20T09:00:00Z",
  pushed_at: "2026-11-18T12:00:00Z",
  latest_release_tag: "v1.0.0",
  latest_release_published_at: "2026-11-10T10:00:00Z",
  latest_release_url: "https://github.com/example/tool/releases/tag/v1.0.0",
  release_lookup_status: "found",
};

test("detects a newer published release", () => {
  const current = {
    ...previousItem,
    latest_release_tag: "v1.1.0",
    latest_release_published_at: "2026-11-25T10:00:00Z",
    latest_release_url: "https://github.com/example/tool/releases/tag/v1.1.0",
  };

  const updates = detectSavedProjectUpdates(previousItem, current);
  assert.equal(updates.length, 1);
  assert.equal(updates[0].kind, "release");
  assert.equal(updates[0].message, "Published a new release: v1.1.0.");
  assert.equal(updates[0].linkUrl, current.latest_release_url);
});

test("detects newer Git push activity without claiming a release", () => {
  const current = {
    ...previousItem,
    pushed_at: "2026-11-29T14:30:00Z",
  };

  const updates = detectSavedProjectUpdates(previousItem, current);
  assert.equal(updates.length, 1);
  assert.equal(updates[0].kind, "activity");
  assert.match(updates[0].message, /2026-11-29/);
});

test("does not report star counts, descriptions or generic metadata edits", () => {
  const current = {
    ...previousItem,
    stars: 500,
    description: "A changed repository description.",
    updated: "2026-11-30T09:00:00Z",
  };

  assert.deepEqual(detectSavedProjectUpdates(previousItem, current), []);
});

test("does not report a release unless the source confirms a published release", () => {
  const current = {
    ...previousItem,
    latest_release_tag: "v1.1.0",
    latest_release_published_at: "2026-11-25T10:00:00Z",
    release_lookup_status: "unavailable",
  };

  assert.deepEqual(detectSavedProjectUpdates(previousItem, current), []);
});

test("does not report a release whose published date has not advanced", () => {
  const current = {
    ...previousItem,
    latest_release_tag: "v1.1.0",
    latest_release_published_at: "2026-11-10T10:00:00Z",
  };

  assert.deepEqual(detectSavedProjectUpdates(previousItem, current), []);
});

test("does not compare different repositories", () => {
  const current = {
    ...previousItem,
    url: "https://github.com/another/tool",
    latest_release_tag: "v2.0.0",
  };

  assert.deepEqual(detectSavedProjectUpdates(previousItem, current), []);
});

test("validates saved update records read from browser storage", () => {
  const update = {
    id: "https://github.com/example/tool::release::v1.1.0",
    kind: "release",
    item: previousItem,
    message: "Published a new release: v1.1.0.",
    occurredAt: "2026-11-25T10:00:00Z",
    linkUrl: "https://github.com/example/tool/releases/tag/v1.1.0",
  };

  assert.equal(isSavedProjectUpdate(update), true);
  assert.equal(isSavedProjectUpdate({ ...update, kind: "unknown" }), false);
  assert.equal(isSavedProjectUpdate({ ...update, item: null }), false);
  assert.equal(isSavedProjectUpdate({ ...update, linkUrl: "javascript:alert(1)" }), false);
  assert.equal(
    isSavedProjectUpdate({ ...update, item: { ...previousItem, url: "javascript:alert(1)" } }),
    false,
  );
});

test("detectSavedToolUpdates reports live app/Space updates only when timestamp advances", () => {
  const previousTool = {
    name: "Propello",
    description: "Launch full-stack AI apps from coding agent sessions.",
    url: "https://www.producthunt.com/products/propello",
    categories: ["Developer tools & infrastructure"],
    published_at: "2026-12-03T10:00:00Z",
    discovery_sources: [{ type: "product_hunt", url: "https://www.producthunt.com/products/propello" }],
    signals: { likes: 40, updated_at: "2026-12-03T10:00:00Z", latest_update: "v1.0 launch" },
    verification: { status: "verified", method: "http_get", verified_at: "2026-12-03T12:00:00Z" },
  };

  assert.deepEqual(
    detectSavedToolUpdates(previousTool, {
      ...previousTool,
      signals: { ...previousTool.signals, likes: 112 },
    }),
    [],
  );

  const updatedTool = {
    ...previousTool,
    published_at: "2026-12-04T09:00:00Z",
    signals: {
      ...previousTool.signals,
      updated_at: "2026-12-04T09:00:00Z",
      latest_update: "v1.2 adds Claude Opus support",
    },
  };
  const alerts = detectSavedToolUpdates(previousTool, updatedTool);
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].kind, "app_update");
  assert.match(alerts[0].message, /v1\.2 adds Claude Opus support/);
});

test("normalizeWatchlistUrl folds GitHub owner/repo casing and trailing slashes without altering non-GitHub path case", () => {
  assert.equal(
    normalizeWatchlistUrl("https://www.github.com/Example/Tool.git/"),
    "https://github.com/example/tool",
  );
  assert.equal(
    normalizeWatchlistUrl("https://www.cursor.com/Changelog/"),
    "https://cursor.com/Changelog",
  );
});

test("mergeSavedRadarItem and mergeSavedDiscoveredTool do not regress newer live telemetry with stale catalog snapshots", () => {
  const liveSavedItem = {
    ...previousItem,
    pushed_at: "2026-12-09T12:00:00Z",
    latest_release_tag: "v1.2.0",
    latest_release_published_at: "2026-12-09T10:00:00Z",
    stars: 245,
  };
  const staleCatalogItem = {
    ...previousItem,
    stars: 200,
    readme_summary: "Structured README summary from catalog.",
  };

  const merged = mergeSavedRadarItem(liveSavedItem, staleCatalogItem);
  assert.equal(merged.latest_release_tag, "v1.2.0");
  assert.equal(merged.stars, 245);
  assert.equal(merged.readme_summary, "Structured README summary from catalog.");

  const liveSavedTool = {
    name: "Cursor",
    description: "AI editor",
    url: "https://cursor.com/changelog",
    categories: ["Tracked app or changelog"],
    published_at: "2026-12-09T09:00:00Z",
    discovery_sources: [{ type: "web", url: "https://cursor.com/changelog" }],
    signals: { updated_at: "2026-12-09T09:00:00Z", latest_update: "Agent composer update" },
    verification: { status: "verified", method: "watchlist_live_check", verified_at: "2026-12-09T09:01:00Z" },
  };
  const staleCatalogTool = {
    ...liveSavedTool,
    icon_url: "/app-icons/1234567890abcdef12345678.png",
    published_at: "2026-12-05T09:00:00Z",
    signals: { updated_at: "2026-12-05T09:00:00Z", latest_update: "Older update" },
  };

  const mergedTool = mergeSavedDiscoveredTool(liveSavedTool, staleCatalogTool);
  assert.equal(mergedTool.signals?.latest_update, "Agent composer update");
  assert.equal(mergedTool.icon_url, "/app-icons/1234567890abcdef12345678.png");
});

test("reconcileLiveCheckResults matches redirected canonical URLs without creating duplicates", () => {
  const savedBeforeRename = {
    ...previousItem,
    url: "https://github.com/OldOwner/Tool",
    latest_release_tag: "v1.0.0",
    latest_release_published_at: "2026-12-01T10:00:00Z",
  };
  const liveRenamed = {
    ...previousItem,
    title: "NewOwner/Tool",
    url: "https://github.com/NewOwner/Tool",
    latest_release_tag: "v1.1.0",
    latest_release_published_at: "2026-12-09T10:00:00Z",
    latest_release_url: "https://github.com/NewOwner/Tool/releases/tag/v1.1.0",
    release_lookup_status: "found",
  };

  const reconciled = reconcileLiveCheckResults({
    savedItems: [savedBeforeRename],
    savedTools: [],
    savedProjectUpdates: [],
    entries: [{
      requested: "https://github.com/OldOwner/Tool",
      canonicalUrl: "https://github.com/NewOwner/Tool",
      item: liveRenamed,
    }],
  });

  assert.equal(reconciled.checked, 1);
  assert.equal(reconciled.alertsAdded, 1);
  assert.equal(reconciled.savedItems.length, 1);
  assert.equal(reconciled.savedItems[0].url, "https://github.com/NewOwner/Tool");
  assert.equal(reconciled.savedProjectUpdates[0].message, "Published a new release: v1.1.0.");
});
