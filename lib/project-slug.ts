export function getProjectSlug(title: string): string {
  return title
    .trim()
    .toLowerCase()
    .split("/")
    .join("--")
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-{3,}/g, "--")
    .replace(/^-+|-+$/g, "");
}
