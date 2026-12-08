export function getProjectSlug(title) {
  return title
    .trim()
    .toLowerCase()
    .split("/")
    .join("--")
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-{3,}/g, "--")
    .replace(/^-+|-+$/g, "");
}

function toolIdentity(urlValue) {
  try {
    const url = new URL(urlValue);
    url.hash = "";
    return url.toString();
  } catch {
    return urlValue.trim();
  }
}

function stableSlugSuffix(value) {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash = Math.imul(hash ^ value.charCodeAt(index), 16777619);
  }
  return (hash >>> 0).toString(36);
}

function compareStableStrings(first, second) {
  return first < second ? -1 : first > second ? 1 : 0;
}

export function getDiscoveredToolSlugMap(tools) {
  const uniqueByIdentity = new Map();
  for (const tool of tools) {
    const identity = toolIdentity(tool.url);
    if (!uniqueByIdentity.has(identity)) uniqueByIdentity.set(identity, tool);
  }

  const groups = new Map();
  for (const [identity, tool] of uniqueByIdentity) {
    const baseSlug = getProjectSlug(tool.name);
    if (!baseSlug) continue;
    const group = groups.get(baseSlug) ?? [];
    group.push({ identity });
    groups.set(baseSlug, group);
  }

  const identityToSlug = new Map();
  const claimedSlugs = new Set();
  const claimSlug = (baseSlug, identity, preferred) => {
    let candidate = preferred;
    if (claimedSlugs.has(candidate)) candidate = `${baseSlug}--${stableSlugSuffix(identity)}`;
    let duplicate = 2;
    while (claimedSlugs.has(candidate)) {
      candidate = `${baseSlug}--${stableSlugSuffix(identity)}-${duplicate}`;
      duplicate += 1;
    }
    claimedSlugs.add(candidate);
    return candidate;
  };

  const entries = [...groups.entries()].sort(([first], [second]) =>
    compareStableStrings(first, second),
  );
  const disambiguatedTools = [];
  for (const [baseSlug, group] of entries) {
    group.sort((first, second) => compareStableStrings(first.identity, second.identity));
    const [baseSlugOwner, ...remaining] = group;
    claimedSlugs.add(baseSlug);
    identityToSlug.set(baseSlugOwner.identity, baseSlug);
    disambiguatedTools.push(...remaining.map((entry) => ({ ...entry, baseSlug })));
  }
  disambiguatedTools.sort((first, second) =>
    compareStableStrings(first.identity, second.identity) ||
    compareStableStrings(first.baseSlug, second.baseSlug),
  );
  for (const { identity, baseSlug } of disambiguatedTools) {
    const preferred = `${baseSlug}--${stableSlugSuffix(identity)}`;
    identityToSlug.set(identity, claimSlug(baseSlug, identity, preferred));
  }

  return new Map(tools.flatMap((tool) => {
    const slug = identityToSlug.get(toolIdentity(tool.url));
    return slug ? [[tool.url, slug]] : [];
  }));
}
