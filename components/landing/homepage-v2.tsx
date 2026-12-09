import Link from "next/link";
import { Inter, Manrope } from "next/font/google";
import { ArrowUpRight, Bot, BookOpen, Code2, Image as ImageIcon, Layers, Mic, Video } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { SiteHeader } from "@/components/layout/site-header";
import type { FrontPageHighlights } from "@/lib/front-page";
import { DISCOVERY_TASKS, type DiscoveryTaskId } from "@/lib/discovery-tasks";
import type { NewsArticle } from "@/types/radar";
import styles from "./homepage-v2.module.css";

const pageBodyFont = Inter({ subsets: ["latin"], variable: "--font-page-body", display: "swap" });
const pageDisplayFont = Manrope({ subsets: ["latin"], variable: "--font-page-display", display: "swap" });

const taskVisuals: Record<DiscoveryTaskId, {
  description: string;
  icon: LucideIcon;
  tone: "violet" | "coral" | "blue" | "green" | "amber" | "slate";
}> = {
  video: { description: "Video generation, editing and short-form clips.", icon: Video, tone: "violet" },
  images: { description: "Image models, design tools and visual creation.", icon: ImageIcon, tone: "coral" },
  audio: { description: "Voice, speech, music and transcription tools.", icon: Mic, tone: "blue" },
  agents: { description: "Agent frameworks, MCP servers and automation.", icon: Bot, tone: "green" },
  coding: { description: "Coding assistants, developer tools and runtimes.", icon: Code2, tone: "amber" },
  research: { description: "Papers, models and ideas worth understanding.", icon: BookOpen, tone: "slate" },
};

const audiences = [
  { label: "Developers", value: "developers" },
  { label: "Creators", value: "creators" },
  { label: "Marketers", value: "marketers" },
  { label: "Founders", value: "founders" },
  { label: "Researchers", value: "researchers" },
  { label: "Designers", value: "designers" },
  { label: "Hackers", value: "hackers" },
] as const;

function compactCount(value: number): string {
  return new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(value);
}

function displayDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Recently";
  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric", timeZone: "UTC" }).format(date);
}

export function HomepageV2({
  highlights,
  newsItems,
}: {
  highlights: FrontPageHighlights;
  newsItems: NewsArticle[];
}) {
  const apps = highlights.trendingApps.slice(0, 3);
  const repos = highlights.trendingRepos.slice(0, 3);
  const stories = newsItems.slice(0, 3);

  return (
    <main className={`${styles.page} ${pageBodyFont.variable} ${pageDisplayFont.variable}`} id="main-content">
      <SiteHeader variant="marketing" />
      <div className={styles.container}>
        <section className={styles.hero} aria-labelledby="homepage-title">
          <div className={styles.heroCopy}>
            <span className={styles.eyebrow}><span className={styles.eyebrowMark} aria-hidden="true" />AI and emerging technology discovery</span>
            <h1 id="homepage-title">Start with the work. Find the tools.</h1>
            <p className={styles.heroDescription}>
              Tell us what you want to create, build or understand. Explore useful AI apps,
              open-source projects, research and real sources — without digging through endless lists.
            </p>
            <div className={styles.heroActions}>
              <Link className={styles.primaryAction} href="/explore">Explore all discoveries <ArrowUpRight size={16} aria-hidden="true" /></Link>
              <Link className={styles.secondaryAction} href="/methodology">How we evaluate</Link>
            </div>
            <div className={styles.stats} aria-label="Catalog size">
              <div><strong>{compactCount(highlights.totalApps)}</strong><span>apps and demos</span></div>
              <div><strong>{compactCount(highlights.totalRepos)}</strong><span>projects and papers</span></div>
              <div><strong>{compactCount(highlights.trackedTrends)}</strong><span>projects tracked for change</span></div>
            </div>
          </div>
          <aside className={styles.heroAside} aria-label="How AI Tech Radar helps">
            <span className={styles.asideLabel}>A clearer way to explore</span>
            <ol className={styles.steps}>
              <li><span>01</span><div><strong>Choose a task</strong><p>Start with the outcome you need.</p></div></li>
              <li><span>02</span><div><strong>Compare what fits</strong><p>Check categories, activity and context.</p></div></li>
              <li><span>03</span><div><strong>Verify the source</strong><p>Open the original project or product.</p></div></li>
            </ol>
            <p className={styles.asideNote}>Activity signals show momentum, not quality.</p>
          </aside>
        </section>

        <section className={styles.section} aria-labelledby="tasks-title">
          <div className={styles.sectionHeading}>
            <div><span className={styles.sectionEyebrow}>Start here</span><h2 id="tasks-title">What are you trying to do?</h2><p>Choose a task to see relevant tools, projects and research.</p></div>
            <Link href="/explore" className={styles.sectionLink}>Browse everything <ArrowUpRight size={15} aria-hidden="true" /></Link>
          </div>
          <div className={styles.taskGrid}>
            {DISCOVERY_TASKS.map((task) => {
              const visual = taskVisuals[task.id];
              const Icon = visual.icon;
              return (
                <Link key={task.id} className={styles.taskCard} href={`/explore?task=${task.id}`}>
                  <span className={styles.taskIcon} data-tone={visual.tone}><Icon size={21} strokeWidth={1.8} aria-hidden="true" /></span>
                  <span className={styles.taskCopy}><strong>{task.label}</strong><span>{visual.description}</span></span>
                  <ArrowUpRight className={styles.taskArrow} size={16} aria-hidden="true" />
                </Link>
              );
            })}
          </div>
        </section>

        <section className={styles.section} aria-labelledby="discoveries-title">
          <div className={styles.sectionHeading}>
            <div><span className={styles.sectionEyebrow}>Signal, not hype</span><h2 id="discoveries-title">Worth a closer look</h2><p>Recently discovered apps and projects gaining attention.</p></div>
            <Link href="/trending" className={styles.sectionLink}>See what is trending <ArrowUpRight size={15} aria-hidden="true" /></Link>
          </div>
          <div className={styles.discoveryColumns}>
            <div className={styles.discoveryGroup}>
              <div className={styles.groupHeading}><Layers size={17} aria-hidden="true" /><h3>AI apps and demos</h3><span>{highlights.totalApps}</span></div>
              {apps.length > 0 ? (
                <ul className={styles.discoveryList}>
                  {apps.map((app) => <li key={app.liveUrl}><a href={app.liveUrl} target="_blank" rel="noreferrer">
                    <span className={styles.discoveryText}><strong>{app.name}</strong><span>{app.description}</span><small>{app.category} · {app.surfaceLabel}</small></span>
                    <ArrowUpRight size={16} aria-hidden="true" />
                  </a></li>)}
                </ul>
              ) : <p className={styles.emptyNote}>New apps will appear here as they are verified.</p>}
            </div>
            <div className={styles.discoveryGroup}>
              <div className={styles.groupHeading}><Code2 size={17} aria-hidden="true" /><h3>Open-source projects</h3><span>{highlights.totalRepos}</span></div>
              {repos.length > 0 ? (
                <ul className={styles.discoveryList}>
                  {repos.map((repo) => <li key={repo.url}><a href={repo.url} target="_blank" rel="noreferrer">
                    <span className={styles.discoveryText}><strong>{repo.title}</strong><span>{repo.description}</span><small>{repo.category}{typeof repo.stars === "number" ? ` · ${compactCount(repo.stars)} stars` : ""}</small></span>
                    <ArrowUpRight size={16} aria-hidden="true" />
                  </a></li>)}
                </ul>
              ) : <p className={styles.emptyNote}>New projects will appear here as they are collected.</p>}
            </div>
          </div>
        </section>

        <section className={styles.audienceSection} aria-labelledby="audience-title">
          <div><span className={styles.sectionEyebrow}>Relevant to your work</span><h2 id="audience-title">Explore from your perspective.</h2></div>
          <div className={styles.audienceLinks}>
            {audiences.map((audience) => <Link key={audience.value} href={`/explore?audience=${audience.value}`}>{audience.label}</Link>)}
          </div>
        </section>

        <section className={styles.newsSection} aria-labelledby="news-title">
          <div className={styles.sectionHeading}>
            <div><span className={styles.sectionEyebrow}>Keep up with the field</span><h2 id="news-title">Latest AI and technology news</h2></div>
            <Link href="/news" className={styles.sectionLink}>All stories <ArrowUpRight size={15} aria-hidden="true" /></Link>
          </div>
          {stories.length > 0 ? (
            <ul className={styles.newsList}>
              {stories.map((story) => <li key={story.id}><a href={story.url} target="_blank" rel="noreferrer">
                <span className={styles.newsMeta}>{story.sourceName} · {displayDate(story.published_at)}</span>
                <strong>{story.title}</strong><span className={styles.newsSummary}>{story.summary}</span>
              </a></li>)}
            </ul>
          ) : <p className={styles.emptyNote}>The latest stories will appear here when the news feeds are available.</p>}
        </section>

        <footer className={styles.footer}>
          <Link href="/" className={styles.footerBrand}>AI Tech Radar</Link>
          <span>Discover useful technology. Check the original source. Decide for yourself.</span>
          <div><Link href="/methodology">Sources and methodology</Link><Link href="/rss.xml">RSS</Link><Link href="https://github.com/sunilkarki98/ai-tech-radar" target="_blank" rel="noreferrer">GitHub</Link></div>
          <small>{highlights.updatedDate ? `Catalog updated ${displayDate(highlights.updatedDate)}` : "Public technology discovery"}</small>
        </footer>
      </div>
    </main>
  );
}
