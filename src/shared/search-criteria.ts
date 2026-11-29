import { FILE_CATEGORIES, type SearchCriteria } from './tree-types'

/** Longest search text, in characters. */
export const MAX_SEARCH_TEXT = 260
/** Min size choices in bytes: Any, 1 MB, 10 MB, 100 MB, 1 GB. */
export const MIN_BYTES_OPTIONS = [0, 1048576, 10485760, 104857600, 1073741824] as const
/** Age choices in days (0 = Any); the edges the Age view uses. */
export const OLDER_THAN_OPTIONS = [0, 30, 91, 182, 365, 730, 1826] as const
export const SHOW_OPTIONS = ['all', 'files', 'folders'] as const

/** No text and no filter: the Search view runs nothing. */
export const EMPTY_SEARCH: SearchCriteria = {
  text: '',
  minBytes: 0,
  category: 'all',
  olderThanDays: 0,
  show: 'all',
}

/** Whether the criteria ask for anything (an empty box with every filter off does not). */
export function hasSearchCriteria(criteria: SearchCriteria): boolean {
  return (
    criteria.text !== '' ||
    criteria.minBytes !== 0 ||
    criteria.category !== 'all' ||
    criteria.olderThanDays !== 0 ||
    criteria.show !== 'all'
  )
}

/**
 * The criteria in `value`, or null when anything is missing, too long or outside its allowed set.
 * Main uses it at the IPC boundary and the scanner again on the query it receives.
 */
export function parseSearchCriteria(value: unknown): SearchCriteria | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null
  const { text, minBytes, category, olderThanDays, show } = value as Record<string, unknown>
  if (typeof text !== 'string' || text.length > MAX_SEARCH_TEXT) return null
  if (!(MIN_BYTES_OPTIONS as readonly unknown[]).includes(minBytes)) return null
  if (category !== 'all' && !(FILE_CATEGORIES as readonly unknown[]).includes(category)) return null
  if (!(OLDER_THAN_OPTIONS as readonly unknown[]).includes(olderThanDays)) return null
  if (!(SHOW_OPTIONS as readonly unknown[]).includes(show)) return null
  return { text, minBytes, category, olderThanDays, show } as SearchCriteria
}
