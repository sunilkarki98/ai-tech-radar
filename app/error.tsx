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
    <main className="error-page">
      <span className="error-kicker">Something went wrong</span>
      <h1>The radar could not load this view.</h1>
      <p>The report is public and read-only. You can retry without losing any saved work.</p>
      <button onClick={() => reset()} type="button">
        <RefreshCw size={15} /> Try again
      </button>
    </main>
  );
}