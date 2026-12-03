import { pathToFileURL } from "node:url";
import { writeRadarReports } from "./radar/report.ts";

async function main(): Promise<void> {
  const { date, total, failures } = await writeRadarReports("reports");
  console.log(`Created reports/${date}.md and reports/latest.json with ${total} unique items.`);
  if (failures.length > 0) {
    console.log("Some sources failed:");
    console.log(failures.join("\n"));
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
