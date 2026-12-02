import type { Metadata } from "next";
import { SiteHeader } from "@/components/layout/site-header";
import { ToolDirectory } from "@/components/tools/tool-directory";

export const metadata: Metadata = {
  title: "Developer Tools Directory",
  description:
    "Discover useful AI developer tools, agent integrations, model routing and generative media infrastructure.",
  alternates: { canonical: "/tools" },
};

export default function ToolsPage() {
  return (
    <div className="dashboard-shell">
      <SiteHeader variant="dashboard" />
      <ToolDirectory />
    </div>
  );
}
