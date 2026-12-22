/**
 * The sections documentation links are filed under, in the order the Documentation page shows them
 * (alphabetical). A link with no section belongs to "General".
 */
export const DOC_SECTIONS = [
  'Addresses management',
  'Connectivity / Cabling / Hardware',
  'Design / Geometry / Boundaries',
  'Errors & Immediate Fixes',
  'General',
  'Import / YAML',
  'Marlin',
  'PDP / Splicing Specific',
  'Procedures & Documentation',
  'Session & Database Management',
] as const

export const DEFAULT_DOC_SECTION = 'General'

/** The section a link is shown under: its own, or "General" when it has none. */
export function docSection(section: string | null | undefined): string {
  return section?.trim() || DEFAULT_DOC_SECTION
}

/**
 * Groups links by section: every one of DOC_SECTIONS (empty ones included, in order), then any other
 * section a link still carries, alphabetically. Within a section: by `order`, then title.
 */
export function groupDocsBySection<T extends { section: string | null; order: number; title: string }>(
  docs: T[],
): { section: string; items: T[] }[] {
  const map = new Map<string, T[]>(DOC_SECTIONS.map(s => [s, []]))
  for (const doc of docs) {
    const key = docSection(doc.section)
    if (!map.has(key)) map.set(key, [])
    map.get(key)!.push(doc)
  }
  const known = new Set<string>(DOC_SECTIONS)
  const extra = [...map.keys()].filter(k => !known.has(k)).sort()
  return [...DOC_SECTIONS, ...extra].map(section => ({
    section,
    items: map.get(section)!.sort((a, b) => a.order - b.order || a.title.localeCompare(b.title)),
  }))
}
