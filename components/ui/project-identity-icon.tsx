"use client";

import { useState } from "react";
import Image from "next/image";
import { TechIcon } from "@/components/ui/tech-icon";
import { stripDecorativeEmoji } from "@/lib/format";
import type { TechIconInput } from "@/lib/tech-icon-kind";

type ProjectKind = "app" | "repository" | "generic";

interface ProjectIdentityIconProps extends TechIconInput {
  name: string;
  url?: string | null;
  kind: ProjectKind;
  size?: number;
}

function getImageSource(url: string | null | undefined, kind: ProjectKind, size: number) {
  if (!url || kind === "generic") return null;

  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "").replace(/\.$/, "");
    const isPublicDnsName =
      host.includes(".") &&
      !host.endsWith(".local") &&
      !host.endsWith(".localhost") &&
      !host.endsWith(".internal") &&
      !/^\d{1,3}(\.\d{1,3}){3}$/.test(host) &&
      !host.includes(":");
    if (parsed.protocol !== "https:" || !isPublicDnsName) return null;

    if (host === "github.com") {
      const owner = parsed.pathname.split("/").filter(Boolean)[0];
      if (!owner || !/^[a-zA-Z0-9-]+$/.test(owner)) return null;
      return {
        src: `https://github.com/${encodeURIComponent(owner)}.png?size=${Math.max(48, size * 2)}`,
        imageKind: "avatar" as const,
      };
    }

    if (kind === "app") {
      const sharedPlatformHosts = ["huggingface.co", "producthunt.com", "news.ycombinator.com", "openrouter.ai"];
      if (sharedPlatformHosts.some((platformHost) => host === platformHost || host.endsWith(`.${platformHost}`))) {
        return null;
      }
      return {
        src: new URL("/favicon.ico", parsed.origin).toString(),
        imageKind: "favicon" as const,
      };
    }
  } catch {
    return null;
  }

  return null;
}

function initialsFor(name: string) {
  const words = name.trim().split(/[\s/_-]+/).filter(Boolean);
  if (words.length > 1) return `${words[0][0]}${words[1][0]}`.toUpperCase();
  return (words[0] ?? "AI").slice(0, 2).toUpperCase();
}

function githubOwnerName(url: string | null | undefined) {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (parsed.hostname.toLowerCase().replace(/^www\./, "") !== "github.com") return null;
    const owner = parsed.pathname.split("/").filter(Boolean)[0];
    return owner && /^[a-zA-Z0-9-]+$/.test(owner) ? owner : null;
  } catch {
    return null;
  }
}

function colorFor(name: string) {
  let hash = 0;
  for (const char of name.toLowerCase()) hash = (hash * 31 + char.charCodeAt(0)) | 0;
  return String(Math.abs(hash) % 8);
}

export function ProjectIdentityIcon({
  name,
  url,
  kind,
  size = 28,
  ...techIconInput
}: ProjectIdentityIconProps) {
  const image = getImageSource(url, kind, size);
  const [failedSource, setFailedSource] = useState<string | null>(null);

  if (kind === "generic") {
    return <TechIcon size={Math.max(14, Math.min(20, size - 8))} {...techIconInput} />;
  }

  if (image && failedSource !== image.src) {
    return (
      <span
        className="project-identity-icon"
        data-image-kind={image.imageKind}
        aria-hidden="true"
        style={{ width: size, height: size }}
      >
        {/* Site icons live on their own origin; suppress page referrers. */}
        <Image
          src={image.src}
          alt=""
          width={size}
          height={size}
          unoptimized
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailedSource(image.src)}
        />
      </span>
    );
  }

  const cleanName = stripDecorativeEmoji(name).trim() || name;
  const fallbackName = kind === "repository" ? githubOwnerName(url) ?? cleanName : cleanName;
  return (
    <span
      className="project-identity-fallback"
      data-color={colorFor(cleanName)}
      aria-hidden="true"
      style={{ width: size, height: size }}
    >
      {initialsFor(fallbackName)}
    </span>
  );
}
