import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

const root = new URL("..", import.meta.url).pathname;

function read(relativePath) {
  return readFileSync(join(root, relativePath), "utf8");
}

function sourceFiles(dir) {
  return readdirSync(join(root, dir), { withFileTypes: true }).flatMap((entry) => {
    const relative = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(relative);
    return /\.(ts|tsx)$/.test(entry.name) ? [relative] : [];
  });
}

test("branded SVG app icon and generated apple icon exist", () => {
  const icon = read("app/icon.svg");
  assert.match(icon, /^<svg[\s>]/);
  assert.match(icon, /#16442f/);
  assert.ok(existsSync(join(root, "app/apple-icon.tsx")));
  assert.match(read("app/apple-icon.tsx"), /ImageResponse/);
});

test("branded 404 page links home, explore, trending and search", () => {
  const notFound = read("app/not-found.tsx");
  assert.match(notFound, /index: false/);
  for (const href of ['href="/"', 'href="/explore"', 'href="/trending"', 'action="/explore"']) {
    assert.ok(notFound.includes(href), `not-found missing ${href}`);
  }
});

test("homepage hero states the value proposition plainly", () => {
  const landing = read("components/landing/landing-page.tsx");
  assert.ok(landing.includes("Find AI tools worth using — updated every day."));
  assert.ok(landing.includes("No sign-up"));
});

test("no personal Gmail address is published in app or components", () => {
  for (const file of [...sourceFiles("app"), ...sourceFiles("components")]) {
    assert.ok(!read(file).includes("@gmail.com"), `${file} still publishes a Gmail address`);
  }
});

test("RSS feed is linked from landing, news, and trending footers", () => {
  // Footers are the shared SiteFooter since the SEO audit fix; it owns
  // the RSS link and every page below renders it.
  assert.ok(read("components/layout/site-footer.tsx").includes('href="/rss.xml"'));
  for (const file of [
    "components/landing/landing-page.tsx",
    "components/news/news-page.tsx",
    "components/trending/trending-page.tsx",
  ]) {
    assert.ok(read(file).includes("SiteFooter"), `${file} missing shared footer`);
  }
  assert.ok(statSync(join(root, "app/rss.xml/route.ts")).isFile());
});
