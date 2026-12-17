import { ArrowUpRight } from "lucide-react";
import { GithubIcon, isGithubUrl } from "./github-icon";
import { HuggingFaceIcon, isHuggingFaceUrl } from "./hugging-face-icon";
import { OpenRouterIcon, isOpenRouterUrl } from "./openrouter-icon";

/** Whether a source URL has a dedicated brand mark instead of the generic open arrow. */
export function hasBrandSourceIcon(url?: string | null): boolean {
  return isGithubUrl(url) || isHuggingFaceUrl(url) || isOpenRouterUrl(url);
}

export function SourceLinkIcon({ url, size = 14 }: { url?: string | null; size?: number }) {
  if (isGithubUrl(url)) return <GithubIcon size={size} />;
  if (isHuggingFaceUrl(url)) return <HuggingFaceIcon size={size} />;
  if (isOpenRouterUrl(url)) return <OpenRouterIcon size={size} />;
  return <ArrowUpRight size={size} aria-hidden="true" />;
}
