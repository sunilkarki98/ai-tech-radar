import assert from "node:assert/strict";
import test from "node:test";

const schemaModule = await import("../lib/breadcrumb-schema.ts").catch(() => null);

test("builds ordered breadcrumb JSON-LD with absolute links", () => {
  assert.ok(schemaModule, "breadcrumb schema builder should exist");

  const result = schemaModule.buildBreadcrumbList(
    [
      { label: "Explore", href: "/explore" },
      { label: "Tools", href: "/tools" },
      { label: "Example tool" },
    ],
    "https://radar.example",
  );

  assert.deepEqual(result, {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: "Explore",
        item: "https://radar.example/explore",
      },
      {
        "@type": "ListItem",
        position: 2,
        name: "Tools",
        item: "https://radar.example/tools",
      },
      { "@type": "ListItem", position: 3, name: "Example tool" },
    ],
  });
});

test("omits breadcrumb schema for a trail shorter than two items", () => {
  assert.ok(schemaModule, "breadcrumb schema builder should exist");
  assert.equal(schemaModule.buildBreadcrumbList([{ label: "Example tool" }], "https://radar.example"), null);
});

test("omits breadcrumb schema when an ancestor has no link", () => {
  assert.ok(schemaModule, "breadcrumb schema builder should exist");
  assert.equal(
    schemaModule.buildBreadcrumbList(
      [{ label: "Explore" }, { label: "Example tool" }],
      "https://radar.example",
    ),
    null,
  );
});

test("escapes script-breaking characters in JSON-LD serialization", () => {
  assert.ok(schemaModule, "JSON-LD serializer should exist");
  const value = { name: "</script><script>alert(1)</script>" };
  const serialized = schemaModule.serializeJsonLd(value);

  assert.equal(serialized.includes("<"), false);
  assert.deepEqual(JSON.parse(serialized), value);
});
