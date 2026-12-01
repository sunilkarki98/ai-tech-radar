export default function DashboardLoading() {
  return (
    <main className="dashboard-shell" aria-label="Loading discovery workspace">
      <div className="site-header">
        <span className="loading-brand">
          <span className="loading-mark">⌁</span>
          AI Tech Radar
        </span>
      </div>
      <section className="workspace-heading">
        <div>
          <span className="section-kicker">THE DISCOVERY FEED</span>
          <div className="loading-line loading-line-title" />
          <div className="loading-line loading-line-body" />
        </div>
      </section>
      <div className="loading-cards">
        <span /><span /><span /><span />
      </div>
    </main>
  );
}