import Link from "next/link";
import { buildBreadcrumbList, serializeJsonLd, type BreadcrumbItem } from "@/lib/breadcrumb-schema";
import { siteUrl } from "@/lib/site-url";

export function Breadcrumbs({ items }: { items: BreadcrumbItem[] }) {
  const breadcrumbList = buildBreadcrumbList(items, siteUrl);

  return (
    <>
      <nav className="breadcrumb" aria-label="Breadcrumb">
        {items.map((item, index) => {
          const isCurrent = index === items.length - 1;

          return (
            <span className="breadcrumb-item" key={`${item.label}-${index}`}>
              {index > 0 && <span aria-hidden="true">/</span>}
              {item.href && !isCurrent ? (
                <Link href={item.href}>{item.label}</Link>
              ) : (
                <span aria-current={isCurrent ? "page" : undefined}>{item.label}</span>
              )}
            </span>
          );
        })}
      </nav>
      {breadcrumbList && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbList) }}
        />
      )}
    </>
  );
}
