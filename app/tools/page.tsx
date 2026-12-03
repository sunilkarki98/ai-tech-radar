import { Suspense } from "react";
import type { Metadata } from "next";
import { ToolsDirectory } from "@/components/tools/tools-directory";
import { getTrendsReport } from "@/lib/radar";
import { getToolsReport } from "@/lib/tool-discovery";

export const metadata: Metadata = {
  title: "Live Apps & Demos — Ready-to-use AI products",
  description:
    "Browse verified browser-runnable AI web apps, product launches, and interactive Hugging Face Spaces with links to their original live surfaces.",
  alternates: { canonical: "/tools" },
  openGraph: {
    title: "AI Tech Radar — Live Apps & Demos",
    description:
      "A verified discovery feed of browser-runnable AI products, launched web apps, and interactive demos.",
    url: "/tools",
    type: "website",
  },
};

export default async function ToolsPage() {
  const [report, trends] = await Promise.all([getToolsReport(), getTrendsReport()]);
  return (
    <Suspense fallback={null}>
      <ToolsDirectory report={report} trends={trends} />
    </Suspense>
  );
}
