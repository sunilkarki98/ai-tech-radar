import type { RadarItem } from "@/types/radar";

const roleRules: { label: string; pattern: RegExp }[] = [
  {
    label: "Reverse engineering & debugging",
    pattern: /\b(ghidra|radare2|rizin|cutter|pwndbg|x64dbg|ida pro|decompiler|disassembler|reverse engineering)\b/i,
  },
  {
    label: "Reconnaissance & OSINT",
    pattern: /\b(theharvester|amass|subfinder|osint|subdomain enumeration|attack surface mapping|asset discovery|reconnaissance)\b/i,
  },
  {
    label: "Network & packet analysis",
    pattern: /\b(wireshark|suricata|arkime|malcolm|packet capture|packet analyzer|network traffic analysis|network discovery)\b/i,
  },
  {
    label: "Web application testing",
    pattern: /\b(burp suite|owasp zap|zaproxy|intercepting proxy|web application scanner|api security testing|web application firewall|waf)\b/i,
  },
  {
    label: "Cloud security posture",
    pattern: /\b(prowler|cloud security posture|cloud compliance|cloud misconfiguration|cspm)\b/i,
  },
  {
    label: "Container & infrastructure scanning",
    pattern: /\b(trivy|container scanner|container image scanning|kubernetes security|iac security)\b/i,
  },
  {
    label: "Code & dependency scanning",
    pattern: /\b(sast|secret scanning|dependency scanning|software composition analysis|sbom|code security)\b/i,
  },
  {
    label: "Security monitoring & response",
    pattern: /\b(wazuh|siem|xdr|threat hunting|intrusion detection|security monitoring|incident response)\b/i,
  },
  {
    label: "Password & hash auditing",
    pattern: /\b(hashcat|john the ripper|hashtopolis|password hash|password auditing|password recovery)\b/i,
  },
  {
    label: "Mobile application analysis",
    pattern: /\b(mobsf|apktool|androguard|mobile application security|android app analysis|ios security)\b/i,
  },
  {
    label: "Penetration testing automation",
    pattern: /\b(ai pentester|penetration testing frameworks?|automated penetration|pentest framework|offensive security|red[- ]team)\b/i,
  },
  {
    label: "Wireless security assessment",
    pattern: /\b(aircrack|wireless security|wifi security|wireless auditing|bluetooth security)\b/i,
  },
  {
    label: "Practice lab & sandbox",
    pattern: /\b(intentionally vulnerable|deliberately vulnerable|ctf platform|security lab|vulnerable banking application)\b/i,
  },
  {
    label: "Forensic investigation",
    pattern: /\b(digital forensics|memory forensics|forensic analysis|forensics timeline)\b/i,
  },
];

export function getSecurityToolRole(item: RadarItem): string | null {
  if (!item.security_ecosystem) return null;

  const searchable = [
    item.title,
    item.description,
    item.readme_summary,
    ...(item.topics ?? []),
    item.security_type,
    ...(item.security_types ?? []),
  ]
    .filter(Boolean)
    .join(" ")
    .replace(/[-_/]+/g, " ");

  return roleRules.find((rule) => rule.pattern.test(searchable))?.label ?? null;
}
