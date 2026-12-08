"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Flame,
  Radar,
  Sparkles,
  TrendingUp,
  Zap,
} from "lucide-react";
import { ProjectIdentityIcon } from "@/components/ui/project-identity-icon";
import { getCategoryTone } from "@/lib/category-theme";
import { stripDecorativeEmoji } from "@/lib/format";

export type TrendingCarouselVariant = "apps" | "repos" | "explore" | "tools";

export interface CarouselCardItem {
  key: string;
  title: string;
  description: string;
  detailHref: string;
  externalUrl: string;
  externalLabel: string;
  badge: string;
  tone?: string;
  velocityText?: string | null;
  secondaryMetric?: string | null;
  metaText?: string | null;
  iconProps: {
    iconUrl?: string | null;
    category?: string | null;
    toolCategory?: string | null;
    language?: string | null;
    sourceTypes?: string[];
  };
}

interface TrendingCarouselProps {
  id?: string;
  variant?: TrendingCarouselVariant;
  kicker: string;
  title: string;
  subtitle?: string;
  viewAllHref?: string;
  viewAllLabel?: string;
  compact?: boolean;
  items: CarouselCardItem[];
}

function VariantKickerIcon({ variant }: { variant: TrendingCarouselVariant }) {
  if (variant === "tools") return <Zap size={13} aria-hidden="true" />;
  if (variant === "explore") return <Flame size={13} aria-hidden="true" />;
  if (variant === "repos") return <Radar size={13} aria-hidden="true" />;
  return <Sparkles size={13} aria-hidden="true" />;
}

function projectKindForVariant(variant: TrendingCarouselVariant) {
  return variant === "repos" || variant === "explore" ? "repository" as const : "app" as const;
}

export function TrendingCarousel({
  id,
  variant = "apps",
  kicker,
  title,
  subtitle,
  viewAllHref,
  viewAllLabel = "View all",
  compact = false,
  items,
}: TrendingCarouselProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [canScrollPrev, setCanScrollPrev] = useState(false);
  const [canScrollNext, setCanScrollNext] = useState(items.length > 1);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;

    function syncScrollButtons() {
      if (!track) return;
      const { scrollLeft, scrollWidth, clientWidth } = track;
      setCanScrollPrev(scrollLeft > 4);
      setCanScrollNext(scrollLeft + clientWidth < scrollWidth - 4);
    }

    syncScrollButtons();
    track.addEventListener("scroll", syncScrollButtons, { passive: true });
    window.addEventListener("resize", syncScrollButtons);
    return () => {
      track.removeEventListener("scroll", syncScrollButtons);
      window.removeEventListener("resize", syncScrollButtons);
    };
  }, [items.length]);

  function scrollByStep(direction: -1 | 1) {
    const track = trackRef.current;
    if (!track) return;
    const usesPageSizedCards = Boolean(track.closest('[data-variant="tools"], [data-variant="explore"]'));
    const step = usesPageSizedCards
      ? track.clientWidth
      : Math.max(280, Math.round(track.clientWidth * 0.78));
    track.scrollBy({ left: direction * step, behavior: "smooth" });
  }

  if (items.length === 0) return null;

  return (
    <section
      className={`trending-carousel-section is-variant-${variant} ${compact ? "is-compact" : ""}`}
      data-variant={variant}
      id={id}
      aria-label={title}
    >
      <div className="trending-carousel-head">
        <div className="trending-carousel-copy">
          <span className="trending-carousel-kicker">
            <VariantKickerIcon variant={variant} />
            <span>{kicker}</span>
          </span>
          <h2>{title}</h2>
          {subtitle && <p>{subtitle}</p>}
        </div>

        <div className="trending-carousel-actions">
          <div className="trending-carousel-arrows" role="group" aria-label={`Scroll ${title}`}>
            <button
              type="button"
              className="trending-carousel-arrow"
              onClick={() => scrollByStep(-1)}
              disabled={!canScrollPrev}
              aria-label={`Previous ${title}`}
            >
              <ChevronLeft size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="trending-carousel-arrow"
              onClick={() => scrollByStep(1)}
              disabled={!canScrollNext}
              aria-label={`Next ${title}`}
            >
              <ChevronRight size={16} aria-hidden="true" />
            </button>
          </div>
          {viewAllHref && (
            <Link className="trending-carousel-viewall" href={viewAllHref}>
              {viewAllLabel} <ArrowUpRight size={14} aria-hidden="true" />
            </Link>
          )}
        </div>
      </div>

      <div className="trending-carousel-track" ref={trackRef} tabIndex={0}>
        {items.map((item, index) => (
          <article
            className="trending-carousel-card"
            data-tone={item.tone ?? getCategoryTone(item.badge)}
            key={item.key}
          >
            <div className="trending-carousel-card-top">
              <div className="trending-carousel-card-labels">
                <span className="trending-carousel-rank" aria-label={`Trending rank ${index + 1}`}>
                  #{index + 1}
                </span>
                <span className="trending-carousel-badge" title={item.badge}>
                  {item.badge}
                </span>
              </div>
              {item.velocityText ? (
                <span className="trending-carousel-velocity">
                  <TrendingUp size={12} aria-hidden="true" />
                  <span>{item.velocityText}</span>
                </span>
              ) : item.secondaryMetric ? (
                <span className="trending-carousel-metric">{item.secondaryMetric}</span>
              ) : null}
            </div>

            <div className="trending-carousel-card-body">
              <h3>
                <Link href={item.detailHref} className="title-with-tech-icon">
                  <ProjectIdentityIcon
                    size={28}
                    name={item.title}
                    url={item.externalUrl}
                    kind={projectKindForVariant(variant)}
                    {...item.iconProps}
                  />
                  <span>{stripDecorativeEmoji(item.title) || item.title}</span>
                </Link>
              </h3>
              <p>{stripDecorativeEmoji(item.description) || item.description}</p>
            </div>

            <div className="trending-carousel-card-footer">
              <span className="trending-carousel-meta" title={item.metaText ?? undefined}>
                {item.metaText || "\u00a0"}
              </span>
              <div className="trending-carousel-card-links">
                <Link href={item.detailHref} className="trending-carousel-details">
                  Details
                </Link>
                <a
                  href={item.externalUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="trending-carousel-cta"
                >
                  {item.externalLabel} <ArrowUpRight size={13} aria-hidden="true" />
                </a>
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
