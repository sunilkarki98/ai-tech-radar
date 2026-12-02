import type { Metadata } from "next";
import { ToolsDirectory } from "@/components/tools/tools-directory";
import { getToolsReport } from "@/lib/tool-discovery";

export const metadata: Metadata = {
  title: "AI developer tools directory",
  description:
    "Explore automatically discovered AI agents, model APIs, inference tools, speech systems and developer infrastructure with links to their original public sources.",
  alternates: { canonical: "/tools" },
  openGraph: {
    title: "AI Tech Radar — Developer tools",
    description:
      "A source-linked discovery feed of AI and developer tools, automatically collected from public repositories and launch discussions.",
    url: "/tools",
    type: "website",
  },
};

export default async function ToolsPage() {
  const report = await getToolsReport();
  return <ToolsDirectory report={report} />;
}
