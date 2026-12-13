import assert from "node:assert/strict";
import test from "node:test";

const mod = await import("../lib/security-tool-role.ts").catch(() => null);

function item(partial) {
  return {
    title: "",
    description: "",
    readme_summary: "",
    topics: [],
    security_ecosystem: true,
    ...partial,
  };
}

test("getSecurityToolRole returns null when security_ecosystem is false", () => {
  assert.ok(mod, "module should exist");
  assert.equal(mod.getSecurityToolRole(item({ security_ecosystem: false })), null);
});

test("getSecurityToolRole returns null when security_ecosystem is missing", () => {
  assert.ok(mod, "module should exist");
  assert.equal(mod.getSecurityToolRole(item({ security_ecosystem: undefined })), null);
});

test("matches reverse engineering tools", () => {
  assert.ok(mod, "module should exist");
  assert.equal(mod.getSecurityToolRole(item({ title: "Ghidra", description: "RE tool" })), "Reverse engineering & debugging");
  assert.equal(mod.getSecurityToolRole(item({ description: "radare2 based" })), "Reverse engineering & debugging");
  assert.equal(mod.getSecurityToolRole(item({ topics: ["decompiler"] })), "Reverse engineering & debugging");
});

test("matches reconnaissance & OSINT tools", () => {
  assert.ok(mod, "module should exist");
  assert.equal(mod.getSecurityToolRole(item({ title: "Amass", description: "subdomain enumeration" })), "Reconnaissance & OSINT");
  assert.equal(mod.getSecurityToolRole(item({ readme_summary: "OSINT framework" })), "Reconnaissance & OSINT");
});

test("matches network & packet analysis tools", () => {
  assert.ok(mod, "module should exist");
  assert.equal(mod.getSecurityToolRole(item({ title: "Wireshark" })), "Network & packet analysis");
  assert.equal(mod.getSecurityToolRole(item({ description: "packet capture tool" })), "Network & packet analysis");
});

test("matches web application testing tools", () => {
  assert.ok(mod, "module should exist");
  assert.equal(mod.getSecurityToolRole(item({ title: "Burp Suite" })), "Web application testing");
  assert.equal(mod.getSecurityToolRole(item({ description: "OWASP ZAP scanner" })), "Web application testing");
});

test("matches cloud security posture tools", () => {
  assert.ok(mod, "module should exist");
  assert.equal(mod.getSecurityToolRole(item({ title: "Prowler", description: "cloud security posture" })), "Cloud security posture");
});

test("matches container & infrastructure scanning tools", () => {
  assert.ok(mod, "module should exist");
  assert.equal(mod.getSecurityToolRole(item({ title: "Trivy", description: "container scanner" })), "Container & infrastructure scanning");
  assert.equal(mod.getSecurityToolRole(item({ description: "kubernetes security" })), "Container & infrastructure scanning");
});

test("matches code & dependency scanning tools", () => {
  assert.ok(mod, "module should exist");
  assert.equal(mod.getSecurityToolRole(item({ description: "SAST tool" })), "Code & dependency scanning");
  assert.equal(mod.getSecurityToolRole(item({ topics: ["secret scanning"] })), "Code & dependency scanning");
});

test("returns null for non-matching security items", () => {
  assert.ok(mod, "module should exist");
  assert.equal(mod.getSecurityToolRole(item({ title: "Some Random Tool", description: "does something" })), null);
});

test("case insensitive matching", () => {
  assert.ok(mod, "module should exist");
  assert.equal(mod.getSecurityToolRole(item({ title: "GHIDRA" })), "Reverse engineering & debugging");
  assert.equal(mod.getSecurityToolRole(item({ description: "WiFi security" })), "Wireless security assessment");
});

test("word boundary matching prevents false positives", () => {
  assert.ok(mod, "module should exist");
  // "hashcat" should not match "hashcatalyst"
  assert.equal(mod.getSecurityToolRole(item({ title: "Hashcatalyst" })), null);
  // "trivy" should not match "trivyium"
  assert.equal(mod.getSecurityToolRole(item({ title: "Trivyium" })), null);
});