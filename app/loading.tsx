export default function Loading() {
  return (
    <main className="loading-page" aria-label="Loading AI Tech Radar">
      <div className="loading-brand">
        <span className="loading-mark">⌁</span>
        <span>AI Tech Radar</span>
      </div>
      <div className="loading-copy">
        <span className="loading-line loading-line-short" />
        <span className="loading-line loading-line-title" />
        <span className="loading-line loading-line-body" />
      </div>
      <div className="loading-cards">
        <span /><span /><span /><span />
      </div>
    </main>
  );
}