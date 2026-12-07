import { stripDecorativeEmoji } from "@/lib/format";

const META_DESCRIPTION_LIMIT = 160;

export function normalizeMetaDescription(
  value: string | null | undefined,
  fallback: string,
): string {
  const description = (stripDecorativeEmoji(value) || stripDecorativeEmoji(fallback))
    .replace(/\s+/g, " ")
    .trim();

  if (description.length <= META_DESCRIPTION_LIMIT) return description;

  const excerpt = description.slice(0, META_DESCRIPTION_LIMIT);
  const sentenceEnd = Math.max(
    excerpt.lastIndexOf(". "),
    excerpt.lastIndexOf("? "),
    excerpt.lastIndexOf("! "),
  );
  if (sentenceEnd >= META_DESCRIPTION_LIMIT * 0.7) {
    return excerpt.slice(0, sentenceEnd + 1).trimEnd();
  }

  const wordEnd = excerpt.lastIndexOf(" ");
  const end = wordEnd > 0 ? wordEnd : META_DESCRIPTION_LIMIT - 1;
  return `${excerpt.slice(0, end).trimEnd().replace(/[,;:—–-]+$/, "")}…`;
}
