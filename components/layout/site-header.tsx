"use client";

import Link from "next/link";
import { Github, Radio } from "lucide-react";

export function SiteHeader() {
  return (
    <header className="site-header">
      <Link className="brand" href="/" aria-label="AI Tech Radar home">
        <span className="brand-mark" aria-hidden="true">
          <Radio size={19} strokeWidth={1.8} />
        </span>
        <span className="brand-name">
          AI Tech <span>Radar</span>
        </span>
      </Link>

      <nav className="header-nav" aria-label="Main navigation">
        <a href="#discoveries">Discoveries</a>
        <a href="#methodology">Methodology</a>
        <a
          className="github-link"
          href="https://github.com/sunilkarki98/ai-tech-radar"
          target="_blank"
          rel="noreferrer"
        >
          <Github size={15} />
          <span>Source code</span>
        </a>
      </nav>
    </header>
  );
}