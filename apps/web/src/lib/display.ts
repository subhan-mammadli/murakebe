/**
 * YouTube occasionally fills metadata slots with placeholders ("N/A", "None",
 * …). They are not data, so the UI never prints them.
 */
const PLACEHOLDER = /^(n\/?a|none|null|undefined|unknown|-)$/i;

export function usableText(value: string | null | undefined): string | null {
  if (value == null) return null;
  const trimmed = value.trim();
  if (trimmed.length === 0 || PLACEHOLDER.test(trimmed)) return null;
  return trimmed;
}

/** Joins only the usable pieces of a metadata line. */
export function metaLine(parts: Array<string | null | undefined>): string {
  return parts
    .map(usableText)
    .filter((part): part is string => part != null)
    .join(' · ');
}
