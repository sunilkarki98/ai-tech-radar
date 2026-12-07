export type RouteSearchParams = Readonly<
  Record<string, string | string[] | undefined>
>;

export function getRouteSearchParam(
  searchParams: RouteSearchParams,
  key: string,
): string | null {
  const value = searchParams[key];
  return Array.isArray(value) ? value[0] ?? null : value ?? null;
}
