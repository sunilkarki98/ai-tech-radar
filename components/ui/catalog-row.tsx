import { Fragment, type ReactNode } from "react";
import Link from "next/link";
import { ExternalLink, Tag } from "lucide-react";
import styles from "./catalog-row.module.css";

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
  headingLevel?: 2 | 3;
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
  headingLevel = 2,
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
      {typeof rank === "number" ? <span className={styles.rank}>{rank}.</span> : null}
      <span className={styles.titleText}>{title}</span>
      {external && <ExternalLink size={14} className={styles.titleExternal} aria-hidden="true" />}
    </>
  );

  return (
    <li className={styles.row}>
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
              <Fragment key={`${tag.label}-${index}`}>
                {index > 0 && (
                  <span className={styles.tagSep} aria-hidden="true">
                    ·
                  </span>
                )}
                <span className={`${styles.tagItem}${tag.accent ? ` ${styles.tagAccent}` : ""}`}>
                  {tag.icon}
                  {tag.label}
                </span>
              </Fragment>
            ))}
          </div>
        )}
      </div>

      {(trailing || tiles.length > 0 || actionSlot) && (
        <div className={styles.right}>
          {trailing ? <div className={styles.trailing}>{trailing}</div> : null}
          <div className={styles.tiles}>
            {tiles.map((tile) => {
              if (tile.href) {
                return tile.external ? (
                  <a
                    key={tile.key}
                    href={tile.href}
                    target="_blank"
                    rel="noreferrer"
                    className={`${styles.tileButton}${tile.active ? ` ${styles.tileActive}` : ""}`}
                    aria-label={tile.ariaLabel ?? tile.label}
                    title={tile.title ?? tile.label}
                  >
                    {tile.icon}
                    <span>{tile.label}</span>
                  </a>
                ) : (
                  <Link
                    key={tile.key}
                    href={tile.href}
                    className={`${styles.tileButton}${tile.active ? ` ${styles.tileActive}` : ""}`}
                    aria-label={tile.ariaLabel ?? tile.label}
                    title={tile.title ?? tile.label}
                  >
                    {tile.icon}
                    <span>{tile.label}</span>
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
                    className={`${styles.tileButton}${tile.active ? ` ${styles.tileActive}` : ""}`}
                  >
                    {tile.icon}
                    <span>{tile.label}</span>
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
