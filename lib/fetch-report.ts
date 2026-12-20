/**
 * Shared fetch-with-local-fallback utility for report loading.
 * All report loaders (radar, trends, news, tools) follow the same pattern:
 * 1. Read local cached report
 * 2. Fetch remote with revalidate + timeout
 * 3. Validate remote
 * 4. Prefer remote unless empty; fall back to local on error/empty
 */

export interface FetchReportOptions<T> {
  /** Remote URL (can be overridden by env var) */
  remoteUrl: string;
  /** Local file path relative to process.cwd() */
  localPath: string;
  /** Validate and transform the parsed JSON */
  validate: (data: unknown) => T;
  /** Check if a report is "empty" and should trigger fallback */
  isEmpty: (report: T) => boolean;
  /** Compare timestamps: true if local is newer than remote */
  isLocalNewer: (localTimestamp: string | null | undefined, remoteTimestamp: string | null | undefined) => boolean;
  /** Get timestamp from report for comparison */
  getTimestamp: (report: T) => string | null | undefined;
  /** Next.js revalidate seconds */
  revalidate?: number;
  /** Fetch timeout in ms */
  timeoutMs?: number;
  /** Custom fetch init overrides */
  fetchInit?: RequestInit;
  /** Console context for warnings */
  context: string;
}

export async function fetchReportWithFallback<T>({
  remoteUrl,
  localPath,
  validate,
  isEmpty,
  isLocalNewer,
  getTimestamp,
  revalidate = 300,
  timeoutMs = 5000,
  fetchInit = {},
  context,
}: FetchReportOptions<T>): Promise<T | null> {
  const fs = await import("node:fs/promises");
  const path = await import("node:path");

  // 1. Read local report
  let localReport: T | null = null;
  try {
    const fullPath = path.join(/*turbopackIgnore: true*/ process.cwd(), localPath);
    const raw = await fs.readFile(fullPath, "utf8");
    localReport = validate(JSON.parse(raw));
  } catch {
    // No local report or invalid; continue
  }

  // 2. Fetch remote
  try {
    // Defaults first, then caller overrides (except headers, which merge so
    // the Accept default survives a caller-supplied header map).
    const { headers: initHeaders, ...initOverrides } = fetchInit;
    const response = await fetch(remoteUrl, {
      next: { revalidate },
      signal: AbortSignal.timeout(timeoutMs),
      ...initOverrides,
      headers: { Accept: "application/json", ...(initHeaders ?? {}) },
    });

    if (!response.ok) {
      throw new Error(`${context} request failed: ${response.status}`);
    }

    const remoteReport = validate(await response.json());

    // 3. If remote is empty and we have local, use local
    if (isEmpty(remoteReport) && localReport) {
      console.warn(`Remote ${context} is empty; using the bundled report.`);
      return localReport;
    }

    // 4. If local exists and is newer than remote, use local
    if (
      localReport &&
      !isEmpty(localReport) &&
      isLocalNewer(getTimestamp(localReport), getTimestamp(remoteReport))
    ) {
      return localReport;
    }

    return remoteReport;
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    console.warn(`Remote ${context} unavailable (${reason}); falling back to local ${localPath}.`);
    if (localReport) return localReport;

    console.error(`Unable to load ${context}.`);
    return null;
  }
}