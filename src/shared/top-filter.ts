import { AGE_BUCKETS, type AgeBucketId } from './tree-types'

/** Which files the Top files view keeps: one extension (`''` for none) or one modification-age bucket. */
export type TopFilter = { by: 'ext'; ext: string } | { by: 'age'; bucket: AgeBucketId }

/** Longest extension a filter can name, in characters. */
export const MAX_FILTER_EXT = 64

/**
 * The filter in `value`: `null` when there is none, `undefined` when `value` is not a valid
 * filter. Main uses it at the IPC boundary and the scanner again on the query it receives.
 */
export function parseTopFilter(value: unknown): TopFilter | null | undefined {
  if (value === null) return null
  if (typeof value !== 'object' || Array.isArray(value)) return undefined
  const { by, ext, bucket } = value as Record<string, unknown>
  if (by === 'ext') {
    return typeof ext === 'string' && ext.length <= MAX_FILTER_EXT ? { by, ext } : undefined
  }
  if (by === 'age') {
    return AGE_BUCKETS.some((b) => b.id === bucket)
      ? { by, bucket: bucket as AgeBucketId }
      : undefined
  }
  return undefined
}
