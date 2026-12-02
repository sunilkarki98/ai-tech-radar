"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Search, Wrench } from "lucide-react";
import { TOOL_CATALOG } from "@/data/tool-catalog";
import styles from "./tool-directory.module.css";

const categories = ["All tools", ...new Set(TOOL_CATALOG.map((tool) => tool.category))];

export function ToolDirectory() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All tools");

  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return TOOL_CATALOG.filter((tool) => {
      const matchesCategory = category === "All tools" || tool.category === category;
      const haystack = [
        tool.name,
        tool.category,
        tool.summary,
        tool.useCase,
        ...tool.audience,
        ...tool.tags,
      ].join(" ").toLowerCase();
      return matchesCategory && (!normalized || haystack.includes(normalized));
    });
  }, [query, category]);

  return (
    <main className={styles.shell}>
      <header className={styles.hero}>
        <span className={styles.eyebrow}><Wrench size={14} /> Developer tool directory</span>
        <h1>Tools worth knowing.<br /><span>Understand what they do.</span></h1>
        <p>
          Discover useful AI infrastructure, agent integrations and developer tools.
          Each listing explains the problem it solves and links to its original source.
        </p>
      </header>

      <section className={styles.controls} aria-label="Filter tools">
        <label className={styles.search}>
          <Search size={17} aria-hidden="true" />
          <span className="sr-only">Search tools</span>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search tools, capabilities, or use cases"
          />
        </label>
        <div className={styles.filters} aria-label="Tool categories">
          {categories.map((item) => (
            <button
              className={category === item ? styles.activeFilter : styles.filter}
              key={item}
              onClick={() => setCategory(item)}
              type="button"
            >
              {item}
            </button>
          ))}
        </div>
      </section>

      <div className={styles.resultLine}>
        <strong>{filtered.length} tools</strong>
        <span>Curated listings · verify details at the source</span>
      </div>

      {filtered.length ? (
        <section className={styles.grid} aria-label="Tools">
          {filtered.map((tool) => (
            <article className={styles.card} key={tool.slug}>
              <div className={styles.cardTop}>
                <span className={styles.category}>{tool.category}</span>
                <span className={styles.sourceType}>{tool.sourceLabel}</span>
              </div>
              <h2>{tool.name}</h2>
              <p className={styles.summary}>{tool.summary}</p>
              <div className={styles.useCase}>
                <strong>What it helps with</strong>
                <p>{tool.useCase}</p>
              </div>
              <div className={styles.tags}>
                {tool.tags.map((tag) => <span key={tag}>{tag}</span>)}
              </div>
              <div className={styles.audience}>
                <span>Useful for</span>
                <strong>{tool.audience.join(" · ")}</strong>
              </div>
              <div className={styles.pricing}>
                <strong>Access & pricing</strong>
                <p>{tool.pricingNote}</p>
                <a href={tool.pricingUrl} target="_blank" rel="noreferrer">Check details <ArrowUpRight size={13} /></a>
              </div>
              <footer className={styles.actions}>
                <a className={styles.primaryAction} href={tool.websiteUrl} target="_blank" rel="noreferrer">
                  Explore tool <ArrowUpRight size={14} />
                </a>
                <a className={styles.secondaryAction} href={tool.sourceUrl} target="_blank" rel="noreferrer">
                  Source
                </a>
              </footer>
            </article>
          ))}
        </section>
      ) : (
        <div className={styles.empty}>
          <strong>No matching tools</strong>
          <p>Try another search term or category.</p>
        </div>
      )}

      <p className={styles.note}>
        Listings are curated separately from the automated project radar. Inclusion is not an endorsement;
        check official documentation, terms, security and current pricing before adopting a tool.
      </p>
      <Link className={styles.backLink} href="/dashboard">Back to project discoveries</Link>
    </main>
  );
}
