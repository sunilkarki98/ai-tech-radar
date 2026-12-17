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
  assert.equal(
    normalizeWatchlistUrl("https://openrouter.ai/perplexity/model%3Afree"),
    "https://openrouter.ai/perplexity/model:free",
  );
  assert.equal(
    normalizeWatchlistUrl("https://openrouter.ai/perplexity/model:free/"),
    "https://openrouter.ai/perplexity/model:free",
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

test("mergeSavedRadarItem and mergeSavedDiscoveredTool preserve toolkit metadata when catalog snapshot is equal or newer", () => {
  const toolkitFields = {
    status: "Testing",
    purpose: "Evaluate for the internal agent stack.",
    integrationLocation: "staging workspace",
    addedAt: "2026-12-01T08:00:00Z",
    lastCheckedAt: "2026-12-09T09:00:00Z",
    lastCheckResult: { checkedAt: "2026-12-09T09:00:00Z", hasUpdate: true },
  };
  const savedItem = { ...previousItem, ...toolkitFields };
  const catalogItemNewer = {
    ...previousItem,
    stars: 999,
    updated: "2026-12-12T09:00:00Z",
    pushed_at: "2026-12-10T12:00:00Z",
    readme_summary: "Fresh catalog README summary.",
  };

  const mergedEqual = mergeSavedRadarItem(
    { ...savedItem, updated: catalogItemNewer.updated, pushed_at: catalogItemNewer.pushed_at },
    { ...previousItem, readme_summary: "Equal-time catalog summary." },
  );
  assert.equal(mergedEqual.readme_summary, "Equal-time catalog summary.");
  for (const key of Object.keys(toolkitFields)) {
    assert.deepEqual(mergedEqual[key], toolkitFields[key], `equal merge dropped ${key}`);
  }

  const mergedNewer = mergeSavedRadarItem(savedItem, catalogItemNewer);
  assert.equal(mergedNewer.stars, 999);
  assert.equal(mergedNewer.readme_summary, "Fresh catalog README summary.");
  for (const key of Object.keys(toolkitFields)) {
    assert.deepEqual(mergedNewer[key], toolkitFields[key], `newer catalog merge dropped ${key}`);
  }

  const savedTool = {
    name: "Cursor",
    description: "AI editor",
    url: "https://cursor.com/changelog",
    categories: ["Tracked app or changelog"],
    published_at: "2026-12-09T09:00:00Z",
    discovery_sources: [{ type: "web", url: "https://cursor.com/changelog" }],
    signals: { updated_at: "2026-12-09T09:00:00Z", latest_update: "Agent composer update" },
    verification: { status: "verified", method: "watchlist_live_check", verified_at: "2026-12-09T09:01:00Z" },
    ...toolkitFields,
  };
  const newerCatalogTool = {
    ...savedTool,
    description: "Updated catalog description",
    published_at: "2026-12-12T09:00:00Z",
    signals: { updated_at: "2026-12-12T09:00:00Z", latest_update: "Newer release" },
    icon_url: "/app-icons/abcdef1234567890abcdef12.png",
  };
  const mergedTool = mergeSavedDiscoveredTool(savedTool, newerCatalogTool);
  assert.equal(mergedTool.description, "Updated catalog description");
  assert.equal(mergedTool.icon_url, "/app-icons/abcdef1234567890abcdef12.png");
  for (const key of Object.keys(toolkitFields)) {
    assert.deepEqual(mergedTool[key], toolkitFields[key], `newer catalog tool merge dropped ${key}`);
  }
});

test("reconcileLiveCheckResults updates saved Hugging Face model checks, preserves metadata, and alerts on revision changes", () => {
  const savedModel = {
    id: "hf:org/model",
    type: "huggingface",
    modelId: "org/model",
    name: "org/model",
    description: "Original catalog description.",
    url: "https://huggingface.co/org/model",
    status: "Testing",
    purpose: "Compare local inference quality.",
    integrationLocation: "gpu workstation",
    addedAt: "2026-12-01T08:00:00Z",
    lastCheckedAt: "2026-12-08T08:00:00Z",
    lastCheckResult: {
      checkedAt: "2026-12-08T08:00:00Z",
      currentRevision: "oldrev",
      revisionChanged: false,
    },
  };
  const freshCheck = {
    checkedAt: "2026-12-15T09:00:00Z",
    currentRevision: "newrev",
    previousRevision: "oldrev",
    revisionChanged: true,
    hasUpdate: true,
    updateType: "model_updated",
    raw: { likes: 99 },
  };

  const reconciled = reconcileLiveCheckResults({
    savedItems: [],
    savedTools: [],
    savedModels: [savedModel],
    savedProjectUpdates: [],
    modelBaselines: { "org/model": "oldrev" },
    entries: [{
      requested: "https://huggingface.co/org/model",
      canonicalUrl: "https://huggingface.co/org/model",
      model: {
        ...savedModel,
        status: "Considering",
        purpose: undefined,
        integrationLocation: undefined,
        addedAt: "2026-12-15T09:00:00Z",
        description: "Updated catalog description.",
        lastCheckResult: undefined,
      },
      modelCheck: freshCheck,
    }],
  });

  assert.equal(reconciled.checked, 1);
  assert.equal(reconciled.alertsAdded, 1);
  assert.equal(reconciled.savedModels.length, 1);
  const updated = reconciled.savedModels[0];
  assert.equal(updated.status, "Testing");
  assert.equal(updated.purpose, "Compare local inference quality.");
  assert.equal(updated.integrationLocation, "gpu workstation");
  assert.equal(updated.addedAt, "2026-12-01T08:00:00Z");
  assert.equal(updated.description, "Updated catalog description.");
  assert.equal(updated.lastCheckedAt, "2026-12-15T09:00:00Z");
  assert.equal(updated.lastCheckResult.currentRevision, "newrev");
  assert.equal(updated.lastCheckResult.revisionChanged, true);
  assert.equal(updated.lastCheckResult.previousRevision, "oldrev");
  assert.equal(reconciled.modelBaselines["org/model"], "newrev");
  assert.equal(reconciled.savedProjectUpdates.length, 1);
  assert.equal(reconciled.savedProjectUpdates[0].kind, "model_update");
  assert.match(reconciled.savedProjectUpdates[0].message, /newrev/);
});

test("reconcileLiveCheckResults stores model check failures and baselines without raising alerts", () => {
  const savedModel = {
    id: "hf:org/failing",
    type: "huggingface",
    modelId: "org/failing",
    name: "org/failing",
    url: "https://huggingface.co/org/failing",
    status: "Using",
    purpose: "Keep production model.",
    addedAt: "2026-12-01T08:00:00Z",
  };
  const failedCheck = {
    checkedAt: "2026-12-15T09:00:00Z",
    error: "Failed to fetch model info from Hugging Face",
    revisionChanged: false,
    hasUpdate: false,
  };
  const reconciled = reconcileLiveCheckResults({
    savedItems: [],
    savedTools: [],
    savedModels: [savedModel],
    savedProjectUpdates: [],
    entries: [{
      requested: savedModel.url,
      canonicalUrl: savedModel.url,
      modelCheck: failedCheck,
    }],
  });
  assert.equal(reconciled.alertsAdded, 0);
  assert.equal(reconciled.savedModels[0].status, "Using");
  assert.equal(reconciled.savedModels[0].purpose, "Keep production model.");
  assert.equal(reconciled.savedModels[0].lastCheckedAt, "2026-12-15T09:00:00Z");
  assert.equal(reconciled.savedModels[0].lastCheckResult.error, failedCheck.error);
  assert.equal(reconciled.savedModels[0].lastCheckResult.currentRevision, undefined);
  assert.equal(reconciled.savedProjectUpdates.length, 0);
  assert.deepEqual(reconciled.modelBaselines, {});
});

test("reconcileLiveCheckResults can add a newly checked Hugging Face model with addNew", () => {
  const model = {
    id: "hf:org/new-model",
    type: "huggingface",
    modelId: "org/new-model",
    name: "org/new-model",
    url: "https://huggingface.co/org/new-model",
    status: "Considering",
    addedAt: "2026-12-15T09:00:00Z",
  };
  const reconciled = reconcileLiveCheckResults({
    savedItems: [],
    savedTools: [],
    savedModels: [],
    savedProjectUpdates: [],
    addNew: true,
    entries: [{
      requested: model.url,
      canonicalUrl: model.url,
      model,
      modelCheck: {
        checkedAt: "2026-12-15T09:00:00Z",
        currentRevision: "rev1",
        revisionChanged: false,
        hasUpdate: false,
      },
    }],
  });
  assert.equal(reconciled.checked, 1);
  assert.equal(reconciled.alertsAdded, 0);
  assert.equal(reconciled.savedModels.length, 1);
  assert.equal(reconciled.savedModels[0].modelId, "org/new-model");
  assert.equal(reconciled.savedModels[0].lastCheckedAt, "2026-12-15T09:00:00Z");
  assert.equal(reconciled.savedModels[0].lastCheckResult.currentRevision, "rev1");
  assert.equal(reconciled.modelBaselines["org/new-model"], "rev1");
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
