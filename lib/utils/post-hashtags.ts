/** Both post and shared-link forms store hashtags in about.keywords. */
export function postHashtags(value: unknown): string[] {
  const entries = Array.isArray(value)
    ? value
    : typeof value === "string"
      ? [value]
      : [];
  const seen = new Set<string>();
  return entries
    .flatMap((entry) =>
      typeof entry === "string" ? entry.split(/[\s,]+/) : [],
    )
    .map((entry) => entry.replace(/^#+/, "").trim())
    .filter((entry) => {
      const key = entry.toLowerCase();
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .map((entry) => `#${entry}`);
}
