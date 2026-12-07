import fs from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { fetchPublicJson } from "./shared/http.ts";
import { clean } from "./shared/text.ts";

export const MAX_MODELS = 200;

export interface HuggingFaceModelSnapshotItem {
  id: string;
  url: string;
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

export async function collectHuggingFaceModels(
  fetchPublic: typeof fetchPublicJson = fetchPublicJson,
  generatedAt: string = new Date().toISOString(),
): Promise<HuggingFaceModelsSnapshot> {
  const params = new URLSearchParams({
    sort: "downloads",
    direction: "-1",
    limit: String(MAX_MODELS),
  });
  for (const field of ["downloads", "downloadsAllTime", "likes", "pipeline_tag", "tags", "cardData"]) {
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

    seen.add(id.toLowerCase());
    items.push({
      id,
      url: `https://huggingface.co/${id}`,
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
  return { date, generated_at: generatedAt, items };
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
  const snapshotPath = await saveModelSnapshot(snapshot);
  console.log(`Saved ${snapshot.items.length} Hugging Face model records to ${snapshotPath}.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
