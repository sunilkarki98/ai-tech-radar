export const MANAGED_APP_ICON_PATH =
  /^\/app-icons\/[a-f0-9]{24}\.(?:avif|bmp|gif|ico|jpe?g|png|svg|webp)$/i;

const TRUSTED_PRODUCT_ICON_HOSTS = new Set([
  "cdn-avatars.huggingface.co",
  "cdn-thumbnails.huggingface.co",
]);

/** Whether a value is a locally cached icon path managed by the collectors. */
export function isManagedAppIconUrl(value: unknown): value is string {
  return typeof value === "string" && MANAGED_APP_ICON_PATH.test(value);
}

/** Whether a value is safe to render as a product identity image. */
export function isSafeProductIconUrl(value: unknown): value is string {
  if (isManagedAppIconUrl(value)) return true;
  if (typeof value !== "string" || !value.trim()) return false;
  try {
    const parsed = new URL(value.trim());
    return (
      parsed.protocol === "https:" &&
      !parsed.username &&
      !parsed.password &&
      TRUSTED_PRODUCT_ICON_HOSTS.has(parsed.hostname.toLowerCase())
    );
  } catch {
    return false;
  }
}
