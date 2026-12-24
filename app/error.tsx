"use client";

import { useEffect } from "react";
import { RefreshCw } from "lucide-react";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("AI Tech Radar application error:", error);
  }, [error]);

  return (
    <main className="error-page" id="main-content" tabIndex={-1}>
      <div className="error-card" role="alert">
        <span className="error-kicker">Something went wrong</span>
        <h1>The radar could not load this view.</h1>
        <p>The report is public and read-only. You can retry without losing any saved work.</p>
        <button className="button-primary" onClick={() => reset()} type="button">
          <RefreshCw size={15} aria-hidden="true" /> Try again
        </button>
      </div>
    </main>
  );
}