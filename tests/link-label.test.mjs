import assert from "node:assert/strict";
import test from "node:test";
import { isCodeRepoUrl, resolveSecondaryAction } from "../lib/link-label.ts";

test("isCodeRepoUrl identifies GitHub and git forge repositories", () => {
  assert.equal(isCodeRepoUrl("https://github.com/owner/repo"), true);
  assert.equal(isCodeRepoUrl("https://codefloe.com/yeikoff/pipiti"), true);
  assert.equal(isCodeRepoUrl("https://gitlab.com/group/project"), true);
  assert.equal(isCodeRepoUrl("https://pumpup.com"), false);
  assert.equal(isCodeRepoUrl(null), false);
});

test("resolveSecondaryAction labels git repo links as Repository instead of Visit site", () => {
  const hnRepo = resolveSecondaryAction({
    isHackerNews: true,
    isHuggingFace: false,
    externalUrl: "https://github.com/owner/mcp-tool",
    primaryHref: "https://news.ycombinator.com/item?id=123",
  });
  assert.deepEqual(hnRepo, {
    href: "https://github.com/owner/mcp-tool",
    label: "Repository",
    isRepo: true,
  });

  const hnCodefloe = resolveSecondaryAction({
    isHackerNews: true,
    isHuggingFace: false,
    externalUrl: "https://codefloe.com/yeikoff/pipiti",
    primaryHref: "https://news.ycombinator.com/item?id=50733633",
  });
  assert.deepEqual(hnCodefloe, {
    href: "https://codefloe.com/yeikoff/pipiti",
    label: "Repository",
    isRepo: true,
  });

  const hnProductSite = resolveSecondaryAction({
    isHackerNews: true,
    isHuggingFace: false,
    externalUrl: "https://pumpup.com",
    primaryHref: "https://news.ycombinator.com/item?id=50733032",
  });
  assert.deepEqual(hnProductSite, {
    href: "https://pumpup.com",
    label: "Visit site",
    isRepo: false,
  });

  const githubWithGithubHomepage = resolveSecondaryAction({
    isHackerNews: false,
    isHuggingFace: false,
    homepage: "https://github.com/owner/repo",
    primaryHref: "https://github.com/owner/repo",
  });
  assert.equal(githubWithGithubHomepage, null);
});
