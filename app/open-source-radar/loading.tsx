export default function OpenSourceRadarLoading() {
  return (
    <main className="dashboard-shell" id="main-content" aria-label="Loading Open-Source Radar">
      <div className="site-header">
        <span className="loading-brand">
          <span className="loading-mark" aria-hidden="true">⌁</span>
          AI Tech Radar
        </span>
      </div>
      <section className="workspace-heading">
        <div>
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