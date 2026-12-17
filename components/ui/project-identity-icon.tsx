"use client";

import { useState } from "react";
import Image from "next/image";
import { TechIcon } from "@/components/ui/tech-icon";
import { isSafeProductIconUrl } from "@/lib/app-icon-url";
import { openRouterProviderFromUrl, openRouterProviderIconUrl } from "@/lib/model-provider";
import { stripDecorativeEmoji } from "@/lib/format";
import { resolveTechIconKind, type TechIconInput } from "@/lib/tech-icon-kind";

type ProjectKind = "app" | "repository" | "generic";

interface ProjectIdentityIconProps extends TechIconInput {
  name: string;
  url?: string | null;
  iconUrl?: string | null;
  kind: ProjectKind;
  size?: number;
}

function getImageSource(
  url: string | null | undefined,
  iconUrl: string | null | undefined,
  kind: ProjectKind,
  size: number,
) {
  if (isSafeProductIconUrl(iconUrl)) {
    return {
      src: iconUrl,
      imageKind: kind === "app" ? "app" as const : "icon" as const,
    };
  }

  if (kind === "generic") {
    const provider = openRouterProviderFromUrl(url);
    if (!provider) return null;
    return {
      src: openRouterProviderIconUrl(provider),
      imageKind: "brand" as const,
    };
  }

  if (kind === "app" || !url) return null;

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
  iconUrl,
  kind,
  size = 28,
  ...techIconInput
}: ProjectIdentityIconProps) {
  const image = getImageSource(url, iconUrl, kind, size);
  const [failedSource, setFailedSource] = useState<string | null>(null);
  const [loadedSource, setLoadedSource] = useState<string | null>(null);

  const cleanName = stripDecorativeEmoji(name).trim() || name;
  const openRouterProvider = kind === "generic" ? openRouterProviderFromUrl(url) : null;
  const fallbackName = openRouterProvider ?? (kind === "repository" ? githubOwnerName(url) ?? cleanName : cleanName);
  const initials = initialsFor(fallbackName);
  const color = colorFor(openRouterProvider ?? cleanName);
  const glyphSize = size >= 40 ? Math.round(size * 0.44) : Math.max(14, Math.min(20, size - 8));
  const isHuggingFaceIdentity = resolveTechIconKind(techIconInput) === "huggingface";

  if (kind === "generic" && !image && !isHuggingFaceIdentity) {
    return (
      <TechIcon
        size={glyphSize}
        boxSize={size >= 40 ? size : undefined}
        {...techIconInput}
      />
    );
  }

  const sizeTier = size >= 40 ? "lg" : undefined;

  if (image && failedSource !== image.src) {
    const isLoaded = loadedSource === image.src;
    return (
      <span
        className="project-identity-icon"
        data-image-kind={image.imageKind}
        data-size={sizeTier}
        aria-hidden="true"
        style={{ width: size, height: size }}
      >
        {!isLoaded && (
          <span className="project-identity-icon-placeholder project-identity-fallback" data-color={color}>
            {initials}
          </span>
        )}
        <Image
          src={image.src}
          alt=""
          width={size}
          height={size}
          unoptimized
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onLoad={() => setLoadedSource(image.src)}
          onError={() => setFailedSource(image.src)}
        />
      </span>
    );
  }

  return (
    <span
      className="project-identity-fallback"
      data-color={color}
      data-size={sizeTier}
      aria-hidden="true"
      style={{ width: size, height: size }}
    >
      {initials}
    </span>
  );
}
