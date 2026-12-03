const CODE_REPO_HOSTS = new Set([
  "github.com",
  "gitlab.com",
  "codeberg.org",
  "codefloe.com",
  "bitbucket.org",
]);

export function isCodeRepoUrl(url?: string | null): boolean {
  if (!url) return false;
  try {
    const host = new URL(url).hostname.toLowerCase().replace(/^www\./, "");
    return CODE_REPO_HOSTS.has(host);
  } catch {
    return false;
  }
}

export interface SecondaryAction {
  href: string;
  label: "Repository" | "Visit site" | "Demo";
  isRepo: boolean;
}

export function resolveSecondaryAction(options: {
  isHackerNews: boolean;
  isHuggingFace: boolean;
  externalUrl?: string | null;
  homepage?: string | null;
  primaryHref: string;
}): SecondaryAction | null {
  const { isHackerNews, isHuggingFace, externalUrl, homepage, primaryHref } = options;

  if (
    isHackerNews &&
    externalUrl &&
    !externalUrl.includes("news.ycombinator.com") &&
    externalUrl !== primaryHref
  ) {
    if (isCodeRepoUrl(externalUrl)) {
      return { href: externalUrl, label: "Repository", isRepo: true };
    }
    return { href: externalUrl, label: "Visit site", isRepo: false };
  }

  if (homepage && !isHuggingFace && !isCodeRepoUrl(homepage) && homepage !== primaryHref) {
    return { href: homepage, label: "Demo", isRepo: false };
  }

  return null;
}
