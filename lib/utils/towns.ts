/** Towns use city records now; older records store town names in `state`. */
export function townOptions(rows: unknown): { _id: string; name: string }[] {
  if (!Array.isArray(rows)) return [];
  const names = rows.flatMap((row) => {
    const value =
      typeof row === "string"
        ? row
        : [row?.city, row?.state, row?.name].find(
            (name) => typeof name === "string" && name.trim(),
          );
    return typeof value === "string" && value.trim() ? [value.trim()] : [];
  });
  return Array.from(new Set(names))
    .sort((a, b) => a.localeCompare(b))
    .map((name) => ({ _id: name, name }));
}
