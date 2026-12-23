import Link from "next/link";
import { TASK_GUIDES } from "@/lib/task-recommender";

/**
 * Shared site footer. The task-guide links are the point: task pages
 * were only reachable from homepage buttons (SEO audit 2026-12-23), so
 * every page that renders this footer now links all six task guides
 * with keyword-rich anchor text.
 */
export function SiteFooter({
  variant = "dashboard",
  label,
}: {
  variant?: "marketing" | "dashboard";
  label?: string;
}) {
  return (
    <footer className={variant === "marketing" ? "marketing-footer" : "dashboard-footer"}>
      <span>{label ?? "AI Tech Radar — find AI tools worth using, updated every day."}</span>
      <nav className="marketing-footer-links" aria-label="Best AI tools by task">
        {TASK_GUIDES.map((guide) => (
          <Link key={guide.id} href={`/tasks/${guide.id}`}>
            Best AI tools for {guide.label.toLowerCase()}
          </Link>
        ))}
        <Link href="/methodology">Methodology</Link>
        <a href="/rss.xml">RSS Feed</a>
        <a
          href="https://github.com/sunilkarki98/ai-tech-radar"
          target="_blank"
          rel="noreferrer"
        >
          GitHub
        </a>
      </nav>
    </footer>
  );
}
