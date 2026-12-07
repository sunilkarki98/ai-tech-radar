import { SiteHeader } from "@/components/layout/site-header";
import type { ActiveSitePage } from "@/components/layout/site-header";

export function WorkspaceLoading({
  title,
  status,
  activePage,
}: {
  title: string;
  status: string;
  activePage?: ActiveSitePage;
}) {
  return (
    <main className="dashboard-shell" id="main-content" aria-busy="true">
      <SiteHeader variant="dashboard" activePage={activePage} />
      <div className="workspace-layout">
        <section className="workspace-main" aria-labelledby="workspace-loading-title">
          <div className="workspace-topbar">
            <div className="workspace-topbar-title">
              <h1 id="workspace-loading-title">{title}</h1>
              <p className="workspace-freshness" role="status">{status}</p>
            </div>
          </div>
          <div className="loading-cards" aria-hidden="true">
            <span /><span /><span /><span />
          </div>
        </section>
      </div>
    </main>
  );
}
