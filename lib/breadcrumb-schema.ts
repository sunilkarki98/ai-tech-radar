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
