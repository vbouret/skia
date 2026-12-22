/** The source id keeps the link stable; the name makes it readable. */
export function resortSlug(resort: { key: string; slug: string | null }): string {
  return resort.slug ? `${resort.key}-${resort.slug}` : resort.key;
}

/** null for areas without a page: those with no name or no id of their own. */
export function resortPath(resort: {
  key: string | null;
  slug: string | null;
  name: string | null;
}): string | null {
  if (!resort.key || !resort.name) return null;
  return `/resort/${resortSlug({ key: resort.key, slug: resort.slug })}`;
}
