"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

interface BadgeEmbedProps {
  slug: string;
  title: string;
  siteUrl: string;
}

export function BadgeEmbed({ slug, title, siteUrl }: BadgeEmbedProps) {
  const [copied, setCopied] = useState(false);
  const origin = siteUrl.replace(/\/+$/, "");
  const badgePath = `/api/badge/${slug}`;
  const markdown = `[![AI Tech Radar](${origin}${badgePath})](${origin}/tools/${slug})`;

  async function copySnippet() {
    try {
      await navigator.clipboard.writeText(markdown);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <section className="tool-detail-panel badge-embed-panel" aria-labelledby="readme-badge-heading">
      <h2 id="readme-badge-heading">Maintainer README badge</h2>
      <p className="tool-detail-note">
        Embed live signal &amp; star-velocity tracking for {title} in your repository README.
      </p>
      <div className="badge-preview-row">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={badgePath} alt={`AI Tech Radar badge for ${title}`} height={20} />
        <button type="button" className="badge-copy-button" onClick={copySnippet}>
          {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
          <span>{copied ? "Copied" : "Copy Markdown"}</span>
        </button>
      </div>
      <code className="badge-markdown-snippet">{markdown}</code>
    </section>
  );
}
