import assert from "node:assert/strict";
import test from "node:test";

const mod = await import("../lib/category-theme.ts").catch(() => null);

test("getCategoryTone returns security for security-related categories", () => {
  assert.ok(mod, "module should exist");
  assert.equal(mod.getCategoryTone("Security"), "security");
  assert.equal(mod.getCategoryTone("Ethical Hacking"), "security");
  assert.equal(mod.getCategoryTone("Penetration Testing"), "security");
  assert.equal(mod.getCategoryTone("Practice Labs"), "security");
  assert.equal(mod.getCategoryTone("Password"), "security");
  assert.equal(mod.getCategoryTone("OSINT"), "security");
  assert.equal(mod.getCategoryTone("Network Discovery"), "security");
  assert.equal(mod.getCategoryTone("Web & API"), "security");
  assert.equal(mod.getCategoryTone("Forensics"), "security");
  assert.equal(mod.getCategoryTone("Threat Detection"), "security");
  assert.equal(mod.getCategoryTone("Vulnerability Assessment"), "security");
});

test("getCategoryTone returns agent for agent-related categories", () => {
  assert.ok(mod, "module should exist");
  assert.equal(mod.getCategoryTone("Agent"), "agent");
  assert.equal(mod.getCategoryTone("MCP"), "agent");
});

test("getCategoryTone returns established for model APIs and inference", () => {
  assert.ok(mod, "module should exist");
  assert.equal(mod.getCategoryTone("Model APIs"), "established");
  assert.equal(mod.getCategoryTone("Inference"), "established");
});

test("getCategoryTone returns demo for speech, design, and hugging face", () => {
  assert.ok(mod, "module should exist");
  assert.equal(mod.getCategoryTone("Speech & Audio"), "demo");
  assert.equal(mod.getCategoryTone("Speech"), "demo");
  assert.equal(mod.getCategoryTone("Design"), "demo");
  assert.equal(mod.getCategoryTone("Hugging Face"), "demo");
});

test("getCategoryTone returns emerging for marketing and generative media", () => {
  assert.ok(mod, "module should exist");
  assert.equal(mod.getCategoryTone("Marketing"), "emerging");
  assert.equal(mod.getCategoryTone("Generative Media"), "discussion");
});

test("getCategoryTone returns active for automation and recently active", () => {
  assert.ok(mod, "module should exist");
  assert.equal(mod.getCategoryTone("Automation & Integrations"), "active");
  assert.equal(mod.getCategoryTone("Recently Active"), "active");
});

test("getCategoryTone returns new for developer tools and new AI", () => {
  assert.ok(mod, "module should exist");
  assert.equal(mod.getCategoryTone("Developer Tools & Infrastructure"), "new");
  assert.equal(mod.getCategoryTone("New AI"), "new");
  assert.equal(mod.getCategoryTone("Hugging Face Paper"), "new");
});

test("getCategoryTone returns watchlist for watchlist category", () => {
  assert.ok(mod, "module should exist");
  assert.equal(mod.getCategoryTone("Watchlist"), "watchlist");
});

test("getCategoryTone returns discussion for hacker news", () => {
  assert.ok(mod, "module should exist");
  assert.equal(mod.getCategoryTone("Hacker News"), "discussion");
});

test("getCategoryTone returns established for established category", () => {
  assert.ok(mod, "module should exist");
  assert.equal(mod.getCategoryTone("Established"), "established");
});

test("getCategoryTone returns emerging for emerging category", () => {
  assert.ok(mod, "module should exist");
  assert.equal(mod.getCategoryTone("Emerging"), "emerging");
});

test("getCategoryTone is case insensitive", () => {
  assert.ok(mod, "module should exist");
  assert.equal(mod.getCategoryTone("SECURITY"), "security");
  assert.equal(mod.getCategoryTone("Agent Tools"), "agent");
});

test("getCategoryTone returns default for unknown category", () => {
  assert.ok(mod, "module should exist");
  assert.equal(mod.getCategoryTone("Unknown Category"), "default");
  assert.equal(mod.getCategoryTone(""), "default");
});