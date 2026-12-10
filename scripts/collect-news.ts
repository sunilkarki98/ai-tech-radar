import fs from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { collectNews } from "../lib/news.ts";
import { fetchPublicText } from "./shared/http.ts";

async function main(): Promise<void> {
  const report = await collectNews({
    fetchText: (url) => fetchPublicText(url),
  });
  const outputDir = path.resolve("reports");
  await fs.mkdir(outputDir, { recursive: true });
  const outputPath = path.join(outputDir, "news.json");
  if (report.items.length === 0) {
    const hasExisting = await fs.stat(outputPath).then(() => true).catch(() => false);
    if (hasExisting) {
      console.warn("No news articles collected; preserving existing reports/news.json.");
      return;
    }
  }
  await fs.writeFile(outputPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
  console.log(`Created reports/news.json with ${report.total} articles.`);
  if (report.sources_unavailable.length > 0) {
    console.log("Unavailable feeds:", report.sources_unavailable.join(", "));
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
