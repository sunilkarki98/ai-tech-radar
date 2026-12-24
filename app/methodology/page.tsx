import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/layout/site-header";
import styles from "./methodology.module.css";

export const metadata: Metadata = {
  title: "Sources, Scoring & Methodology",
  description:
    "Learn how AI Tech Radar finds public AI projects and apps, what its activity signals mean, and what its verification and ranking do not claim.",
  alternates: { canonical: "/methodology" },
  openGraph: {
    title: "How AI Tech Radar Works",
    description:
      "Sources, discovery rules, ranking signals, and limitations behind AI Tech Radar.",
    url: "/methodology",
    type: "article",
  },
};

export default function MethodologyPage() {
  return (
    <main className="dashboard-shell" id="main-content" tabIndex={-1}>
      <SiteHeader variant="dashboard" activePage={null} />

      <article className={styles.main}>
        <header className={styles.intro}>
          <p className={styles.eyebrow}>Sources and scoring</p>
          <h1>How AI Tech Radar works</h1>
          <p className={styles.lede}>
            AI Tech Radar collects public signals about AI products and open-source projects,
            then links each discovery to its original source so you can inspect the evidence.
          </p>
        </header>

        <div className={styles.content}>
          <section aria-labelledby="method-sources">
            <h2 id="method-sources">Sources and discovery</h2>
            <p>
              The collector uses public APIs and feeds, including GitHub Search and Releases,
              Hacker News, and Hugging Face. Focused searches cover AI repositories, agent
              frameworks and integrations, security projects, interactive Spaces, and research
              papers. The News briefing collects publication and community links separately.
            </p>
            <p>
              Search results are candidate leads, not a complete catalog. The collector removes
              duplicate projects and checks that repository names and descriptions fit the
              categories it uses. Topic tags help discovery, but are not treated as proof by
              themselves.
            </p>
          </section>

          <section aria-labelledby="method-score">
            <h2 id="method-score">How repository signals are ranked</h2>
            <p>
              GitHub repositories receive a bounded signal score to help sort items for
              inspection. The maximum is 65 before archived or disabled repository penalties.
            </p>
            <div className={styles.tableWrap}>
              <table className={styles.scoreTable}>
                <thead>
                  <tr><th>Signal</th><th>Maximum</th></tr>
                </thead>
                <tbody>
                  <tr><td>Recent activity</td><td>25</td></tr>
                  <tr><td>Star adoption</td><td>20</td></tr>
                  <tr><td>Fork activity</td><td>10</td></tr>
                  <tr><td>Repository completeness</td><td>10</td></tr>
                  <tr><td>Archived or disabled penalty</td><td>−25</td></tr>
                </tbody>
              </table>
            </div>
            <p>
              This score is a sorting hint. It does not measure software quality, usefulness,
              security, safety, production readiness, or market demand. Hacker News and Hugging
              Face entries use their own available engagement data rather than the GitHub score.
            </p>
          </section>

          <section aria-labelledby="method-verification">
            <h2 id="method-verification">What verification means</h2>
            <p>
              Verification is limited to the public source check shown on an item. A reachable
              project page or repository is not an endorsement, security review, or guarantee
              that a product works as described. Check the original source, license, maintenance
              history, and security posture before adopting software.
            </p>
          </section>

          <section aria-labelledby="method-trends">
            <h2 id="method-trends">How trends are measured</h2>
            <p>
              Trend pages compare values preserved in dated snapshots, such as repository stars,
              forks, releases, or public app engagement. They describe changes observed by this
              collector over the stated period; they do not represent all activity across the
              market.
            </p>
          </section>

          <section aria-labelledby="method-trust">
            <h2 id="method-trust">Trust rules</h2>
            <p>
              Paid placement never changes rank. There are no sponsored listings or affiliate
              links in the rankings; order comes only from the public signals described above.
            </p>
            <p>
              Stars and downloads can be bought or faked on their home platforms, so anomalous
              growth is dampened: a large star jump with almost no matching fork growth counts
              at a fraction of its face value in Trending. Genuine viral projects gain forks
              alongside stars and are not affected. Account-resale and subscription-shop
              listings are filtered out of discovery surfaces.
            </p>
            <p>
              Cost labels come only from source evidence — a license, a public Space or model,
              or published pricing. When cost is not verified, the profile says so instead of
              guessing. If a listing looks wrong,{" "}
              <a
                href="https://github.com/sunilkarki98/ai-tech-radar/issues/new?title=Report%20listing"
                target="_blank"
                rel="noreferrer"
              >
                report it on GitHub
              </a>{" "}
              and it will be checked.
            </p>
          </section>

          <section aria-labelledby="method-next-steps">
            <h2 id="method-next-steps">Use the source as the final check</h2>
            <p>
              Open the original project or article to confirm current details. Stars, forks, and
              discussion activity do not establish customer demand or suitability for your use.
            </p>
            <p>
              <Link href="/explore">Explore current projects and apps</Link> or read the latest
              <Link href="/news"> AI and technology briefing</Link>, or
              <Link href="/sources"> browse discoveries by source</Link>.
            </p>
          </section>
        </div>

        <footer className={styles.footer}>
          <a href="https://github.com/sunilkarki98/ai-tech-radar/issues" target="_blank" rel="noreferrer">
            Report a correction on GitHub
          </a>
          <span>AI Tech Radar methodology</span>
        </footer>
      </article>
    </main>
  );
}
