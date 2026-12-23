export type BreadcrumbItem = {
  label: string;
  href?: string;
};

type BreadcrumbListItem = {
  "@type": "ListItem";
  position: number;
  name: string;
  item?: string;
};

export type BreadcrumbList = {
  "@context": "https://schema.org";
  "@type": "BreadcrumbList";
  itemListElement: BreadcrumbListItem[];
};

export function buildBreadcrumbList(
  items: BreadcrumbItem[],
  baseUrl: string,
): BreadcrumbList | null {
  if (items.length < 2 || items.slice(0, -1).some((item) => !item.href)) return null;

  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.label,
      ...(index < items.length - 1 && item.href
        ? { item: new URL(item.href, baseUrl).toString() }
        : {}),
    })),
  };
}

export function serializeJsonLd(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

/**
 * Render a JSON-LD `<script>` payload without `dangerouslySetInnerHTML`.
 *
 * React escapes text children, so emitting the (already `\u003c`-escaped)
 * string as a child of `<script type="application/ld+json">` cannot break
 * out of the script element. This keeps the standard, audit-friendly
 * pattern for structured data in server components.
 */
export function jsonLdScriptAttributes(value: unknown): {
  type: "application/ld+json";
  children: string;
} {
  return { type: "application/ld+json", children: serializeJsonLd(value) };
}

export type ItemListEntry = {
  name: string;
  href: string;
  description?: string;
};

export type ItemList = {
  "@context": "https://schema.org";
  "@type": "ItemList";
  name: string;
  description?: string;
  url: string;
  numberOfItems: number;
  itemListElement: Array<{
    "@type": "ListItem";
    position: number;
    name: string;
    url: string;
    description?: string;
  }>;
};

/**
 * ItemList JSON-LD for ranked list pages (task guides, category hubs).
 * Entries keep the page's own ranking order; duplicates by URL collapse
 * to their first (best) position. Returns null for an empty list so
 * callers never emit schema for a page with nothing to list.
 */
export function buildItemList(
  name: string,
  pageHref: string,
  entries: ItemListEntry[],
  baseUrl: string,
  description?: string,
): ItemList | null {
  const seen = new Set<string>();
  const unique = entries.filter((entry) => {
    if (seen.has(entry.href)) return false;
    seen.add(entry.href);
    return true;
  });
  if (unique.length === 0) return null;
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name,
    ...(description ? { description } : {}),
    url: new URL(pageHref, baseUrl).toString(),
    numberOfItems: unique.length,
    itemListElement: unique.map((entry, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: entry.name,
      url: new URL(entry.href, baseUrl).toString(),
      ...(entry.description ? { description: entry.description } : {}),
    })),
  };
}
