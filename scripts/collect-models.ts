import fs from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { fetchPublicJson, fetchPublicText } from "./shared/http.ts";
import { clean, extractHuggingFaceModelDescription } from "./shared/text.ts";
import { cacheHuggingFaceModelIcons } from "./shared/app-icons.ts";

export const MAX_MODELS = 200;
export const MODEL_README_CONCURRENCY = 3;
const MODEL_README_TIMEOUT_MS = 6_000;

export interface HuggingFaceModelSnapshotItem {
  id: string;
  url: string;
  author?: string;
  icon_url?: string;
  downloads: number | null;
  downloadsAllTime: number;
  likes: number | null;
  pipeline_tag: string | null;
  description: string | null;
  tags: string[];
}

export interface HuggingFaceModelsSnapshot {
  date: string;
  generated_at: string;
  items: HuggingFaceModelSnapshotItem[];
}

function optionalCount(value: unknown): number | null {
  if (typeof value === "boolean" || value === null || value === undefined || value === "") return null;
  const count = Number(value);
  return Number.isInteger(count) && Number.isFinite(count) && count >= 0 ? count : null;
}

function isModelId(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const parts = value.trim().split("/");
  return parts.length === 2 && parts.every((part) => /^[\w.-]+$/.test(part));
}

function stringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value
    .filter((entry): entry is string => typeof entry === "string")
    .map((entry) => clean(entry, 60))
    .filter(Boolean))].slice(0, 12);
}

async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let nextIndex = 0;
  const workerCount = Math.max(1, Math.min(concurrency, items.length));
  await Promise.all(Array.from({ length: workerCount }, async () => {
    while (nextIndex < items.length) {
      const index = nextIndex;
      nextIndex += 1;
      results[index] = await worker(items[index]);
    }
  }));
  return results;
}

/** Fetch and summarize a model card's README; returns null when unavailable or gated. */
export async function fetchHuggingFaceModelDescription(
  modelId: string,
  fetchText: typeof fetchPublicText = fetchPublicText,
): Promise<string | null> {
  try {
    const encodedPath = modelId.split("/").map(encodeURIComponent).join("/");
    const markdown = await fetchText(
      `https://huggingface.co/${encodedPath}/raw/main/README.md`,
      { timeoutMs: MODEL_README_TIMEOUT_MS },
    );
    return extractHuggingFaceModelDescription(markdown);
  } catch {
    return null;
  }
}

/** Fill missing model descriptions from Hugging Face model-card READMEs. */
export async function fillHuggingFaceModelDescriptions(
  items: HuggingFaceModelSnapshotItem[],
  fetchText: typeof fetchPublicText = fetchPublicText,
  concurrency: number = MODEL_README_CONCURRENCY,
): Promise<HuggingFaceModelSnapshotItem[]> {
  const missingIndexes = items.flatMap((item, index) => (item.description ? [] : [index]));
  if (missingIndexes.length === 0) return items;
  const enriched = [...items];
  await mapWithConcurrency(missingIndexes, concurrency, async (index) => {
    const description = await fetchHuggingFaceModelDescription(enriched[index].id, fetchText);
    if (description) {
      enriched[index] = { ...enriched[index], description };
    }
  });
  return enriched;
}

export async function collectHuggingFaceModels(
  fetchPublic: typeof fetchPublicJson = fetchPublicJson,
  generatedAt: string = new Date().toISOString(),
  fetchText: typeof fetchPublicText = fetchPublicText,
): Promise<HuggingFaceModelsSnapshot> {
  const params = new URLSearchParams({
    sort: "downloads",
    direction: "-1",
    limit: String(MAX_MODELS),
  });
  for (const field of ["author", "downloads", "downloadsAllTime", "likes", "pipeline_tag", "tags", "cardData"]) {
    params.append("expand[]", field);
  }

  const payload = await fetchPublic<Array<Record<string, unknown>>>(
    `https://huggingface.co/api/models?${params.toString()}`,
  );
  if (!Array.isArray(payload)) throw new Error("Hugging Face Models API returned an unexpected response.");

  const items: HuggingFaceModelSnapshotItem[] = [];
  const seen = new Set<string>();
  for (const model of payload) {
    if (!model || typeof model !== "object" || model.disabled === true || !isModelId(model.id)) continue;
    const id = model.id.trim();
    const downloadsAllTime = optionalCount(model.downloadsAllTime ?? model.downloads_all_time);
    if (downloadsAllTime === null || seen.has(id.toLowerCase())) continue;

    const cardData = model.cardData && typeof model.cardData === "object"
      ? model.cardData as Record<string, unknown>
      : {};
    const description = clean(cardData.description ?? model.description, 500) || null;
    const pipelineTag = typeof model.pipeline_tag === "string" && model.pipeline_tag.trim()
      ? clean(model.pipeline_tag, 80)
      : null;
    const author = typeof model.author === "string" && model.author.trim()
      ? clean(model.author, 100)
      : clean(id.split("/")[0], 100);

    seen.add(id.toLowerCase());
    items.push({
      id,
      url: `https://huggingface.co/${id}`,
      ...(author ? { author } : {}),
      downloads: optionalCount(model.downloads),
      downloadsAllTime,
      likes: optionalCount(model.likes),
      pipeline_tag: pipelineTag,
      description,
      tags: stringList(model.tags),
    });
  }

  if (items.length === 0) throw new Error("Hugging Face Models API returned no usable model records.");
  const date = /^\d{4}-\d{2}-\d{2}/.test(generatedAt)
    ? generatedAt.slice(0, 10)
    : new Date().toISOString().slice(0, 10);
  const enrichedItems = await fillHuggingFaceModelDescriptions(items, fetchText);
  return { date, generated_at: generatedAt, items: enrichedItems };
}

export async function saveModelSnapshot(
  snapshot: HuggingFaceModelsSnapshot,
  snapshotsDir = "reports/model-snapshots",
): Promise<string> {
  const resolvedDir = path.resolve(snapshotsDir);
  await fs.mkdir(resolvedDir, { recursive: true });
  const snapshotPath = path.join(resolvedDir, `${snapshot.date}.json`);
  await fs.writeFile(snapshotPath, `${JSON.stringify(snapshot, null, 2)}\n`, "utf8");
  return snapshotPath;
}

async function main(): Promise<void> {
  const snapshot = await collectHuggingFaceModels();
  const iconCount = await cacheHuggingFaceModelIcons(snapshot.items);
  const snapshotPath = await saveModelSnapshot(snapshot);
  console.log(`Saved ${snapshot.items.length} Hugging Face model records to ${snapshotPath} with ${iconCount} cached author icons.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
