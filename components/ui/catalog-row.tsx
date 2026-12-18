import { isValidElement, type ReactNode } from "react";
import Link from "next/link";
import { ExternalLink, Tag } from "lucide-react";
import { GithubIcon, isGithubUrl } from "./github-icon";
import { HuggingFaceIcon, isHuggingFaceUrl } from "./hugging-face-icon";
import { OpenRouterIcon, isOpenRouterUrl } from "./openrouter-icon";
import { SourceLinkIcon } from "./source-link-icon";
import styles from "./catalog-row.module.css";

function brandTileClass(icon: ReactNode): string {
  if (!isValidElement(icon)) return "";
  const url = (icon.props as { url?: string | null }).url;
  const isSourceLink = icon.type === SourceLinkIcon;
  if (icon.type === GithubIcon || (isSourceLink && isGithubUrl(url))) return styles.tileBrandGithub;
  if (icon.type === HuggingFaceIcon || (isSourceLink && isHuggingFaceUrl(url))) return styles.tileBrandHuggingFace;
  if (icon.type === OpenRouterIcon || (isSourceLink && isOpenRouterUrl(url))) return styles.tileBrandOpenRouter;
  return "";
}

export interface CatalogRowTag {
  label: string;
  accent?: boolean;
  icon?: ReactNode;
}

export interface CatalogRowTile {
  key: string;
  icon: ReactNode;
  label: string;
  title?: string;
  href?: string;
  external?: boolean;
  onClick?: () => void;
  active?: boolean;
  disabled?: boolean;
  ariaLabel?: string;
  ariaPressed?: boolean;
  tone?: "neutral" | "accent";
}

export interface CatalogRowProps {
  icon: ReactNode;
  title: string;
  href: string;
  external?: boolean;
  rank?: number;
  rankVariant?: "plain" | "badge";
  headingLevel?: 2 | 3;
  stackAtTablet?: boolean;
  stackAtWideTablet?: boolean;
  description: string;
  tags: CatalogRowTag[];
  trailing?: ReactNode;
  tiles?: CatalogRowTile[];
  actionSlot?: ReactNode;
  below?: ReactNode;
}

export const catalogRowStyles = styles;

export function CatalogRow({
  icon,
  title,
  href,
  external = false,
  rank,
  rankVariant = "plain",
  headingLevel = 2,
  stackAtTablet = false,
  stackAtWideTablet = false,
  description,
  tags,
  trailing,
  tiles = [],
  actionSlot,
  below,
}: CatalogRowProps) {
  const Heading = headingLevel === 3 ? "h3" : "h2";
  const visibleTags = tags.filter((tag) => tag.label.trim().length > 0);

  const titleInner = (
    <>
      {typeof rank === "number" ? (
        rankVariant === "badge"
          ? <span className={styles.rankBadge}>#{rank}</span>
          : <span className={styles.rank}>{rank}.</span>
      ) : null}
      <span className={styles.titleText}>{title}</span>
      {external && (isGithubUrl(href) ? (
        <GithubIcon size={14} className={styles.titleExternal} />
      ) : (
        <ExternalLink size={14} className={styles.titleExternal} aria-hidden="true" />
      ))}
    </>
  );

  return (
    <li className={`${styles.row}${stackAtTablet ? ` ${styles.rowStackAtTablet}` : ""}${stackAtWideTablet ? ` ${styles.rowStackAtWideTablet}` : ""}`}>
      {external ? (
        <a
          href={href}
          target="_blank"
          rel="noreferrer"
          className={styles.iconLink}
          tabIndex={-1}
          aria-hidden="true"
        >
          {icon}
        </a>
      ) : (
        <Link href={href} className={styles.iconLink} tabIndex={-1} aria-hidden="true">
          {icon}
        </Link>
      )}

      <div className={styles.content}>
        <Heading className={styles.heading}>
          {external ? (
            <a href={href} target="_blank" rel="noreferrer" className={styles.titleLink}>
              {titleInner}
            </a>
          ) : (
            <Link href={href} className={styles.titleLink}>
              {titleInner}
            </Link>
          )}
        </Heading>

        <p className={styles.description}>{description}</p>

        {visibleTags.length > 0 && (
          <div className={styles.tags}>
            <Tag size={13} className={styles.tagLeadIcon} aria-hidden="true" />
            {visibleTags.map((tag, index) => (
              <span
                key={`${tag.label}-${index}`}
                className={`${styles.tagItem}${tag.accent ? ` ${styles.tagAccent}` : ""}`}
              >
                {tag.icon}
                {tag.label}
                {index < visibleTags.length - 1 && (
                  <span className={styles.tagSep} aria-hidden="true">
                    ·
                  </span>
                )}
              </span>
            ))}
          </div>
        )}
      </div>

      {(trailing || tiles.length > 0 || actionSlot) && (
        <div className={styles.right}>
          {trailing ? <div className={styles.trailing}>{trailing}</div> : null}
          <div className={styles.tiles}>
            {tiles.map((tile) => {
              const brandIconClass = !tile.label ? brandTileClass(tile.icon) : "";
              const tileButtonClassName = `${styles.tileButton}${brandIconClass ? ` ${styles.tileBrandIcon} ${brandIconClass}` : ""}${tile.active ? ` ${styles.tileActive}` : ""}`;

              if (tile.href) {
                return tile.external ? (
                  <a
                    key={tile.key}
                    href={tile.href}
                    target="_blank"
                    rel="noreferrer"
                    className={tileButtonClassName}
                    aria-label={tile.ariaLabel ?? tile.label}
                    title={tile.title ?? tile.label}
                  >
                    {tile.icon}
                    {tile.label ? <span>{tile.label}</span> : null}
                  </a>
                ) : (
                  <Link
                    key={tile.key}
                    href={tile.href}
                    className={tileButtonClassName}
                    aria-label={tile.ariaLabel ?? tile.label}
                    title={tile.title ?? tile.label}
                  >
                    {tile.icon}
                    {tile.label ? <span>{tile.label}</span> : null}
                  </Link>
                );
              }

              if (tile.onClick) {
                return (
                  <button
                    key={tile.key}
                    type="button"
                    onClick={tile.onClick}
                    disabled={tile.disabled}
                    aria-label={tile.ariaLabel ?? tile.label}
                    aria-pressed={tile.ariaPressed}
                    title={tile.title ?? tile.label}
                    className={tileButtonClassName}
                  >
                    {tile.icon}
                    {tile.label ? <span>{tile.label}</span> : null}
                  </button>
                );
              }

              return (
                <div
                  key={tile.key}
                  title={tile.title}
                  className={`${styles.tile} ${tile.tone === "accent" ? styles.tileStatAccent : styles.tileStat}`}
                >
                  {tile.icon}
                  <span>{tile.label}</span>
                </div>
              );
            })}
            {actionSlot}
          </div>
        </div>
      )}

      {below ? <div className={styles.below}>{below}</div> : null}
    </li>
  );
}
