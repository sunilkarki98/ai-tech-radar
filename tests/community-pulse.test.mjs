import assert from "node:assert/strict";
import test from "node:test";
import { isGeneralHnDiscussion, splitRadarFeed } from "../lib/community-pulse.ts";

test("isGeneralHnDiscussion separates general HN threads from Show HN launches and repo links", () => {
  const showHn = {
    title: "Show HN: Pump Up – Build agentic workflows",
    url: "https://pumpup.com",
    external_url: "https://pumpup.com",
    discussion_url: "https://news.ycombinator.com/item?id=1",
    category: "Hacker News discussions",
    points: 12,
    comments: 9,
  };
  const hnGithub = {
    title: "Cool open-source MCP server",
    url: "https://github.com/owner/mcp-server",
    external_url: "https://github.com/owner/mcp-server",
    discussion_url: "https://news.ycombinator.com/item?id=2",
    category: "Hacker News discussions",
    points: 40,
    comments: 15,
  };
  const hnEssay = {
    title: "The Rights Monster: Legal Problems with AI Personhood",
    url: "https://therightsmonster.org/",
    external_url: "https://therightsmonster.org/",
    discussion_url: "https://news.ycombinator.com/item?id=3",
    category: "Hacker News discussions",
    points: 127,
    comments: 10,
  };
  const githubRepo = {
    title: "owner/ai-tool",
    url: "https://github.com/owner/ai-tool",
    category: "New AI projects",
    score: 50,
  };

  assert.equal(isGeneralHnDiscussion(showHn), false);
  assert.equal(isGeneralHnDiscussion(hnGithub), false);
  assert.equal(isGeneralHnDiscussion(hnEssay), true);
  assert.equal(isGeneralHnDiscussion(githubRepo), false);
});

test("splitRadarFeed keeps Show HN in projectItems and caps discussionPulse at 5 sorted by engagement", () => {
  const essays = Array.from({ length: 7 }, (_, i) => ({
    title: `Essay ${i}`,
    url: `https://example.com/essay-${i}`,
    external_url: `https://example.com/essay-${i}`,
    discussion_url: `https://news.ycombinator.com/item?id=${100 + i}`,
    category: "Hacker News discussions",
    points: 10 + i * 5,
    comments: i,
  }));
  const showHn = {
    title: "Show HN: Agent UI",
    url: "https://agentui.example.com",
    external_url: "https://agentui.example.com",
    discussion_url: "https://news.ycombinator.com/item?id=200",
    category: "Hacker News discussions",
    points: 20,
    comments: 4,
  };
  const repo = {
    title: "owner/repo",
    url: "https://github.com/owner/repo",
    category: "New AI projects",
    score: 48,
  };

  const { projectItems, discussionPulse } = splitRadarFeed([...essays, showHn, repo]);
  assert.deepEqual(projectItems.map((i) => i.title), ["Show HN: Agent UI", "owner/repo"]);
  assert.equal(discussionPulse.length, 5);
  assert.equal(discussionPulse[0].title, "Essay 6");
  assert.equal(discussionPulse[4].title, "Essay 2");
});
