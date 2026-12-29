import type { NodeId } from './tree-types'

/** Files smaller than this are not looked at: they add noise and little space. */
export const DUPLICATE_MIN_BYTES = 1_048_576
/** Groups the Duplicates view lists (the most wasted space first). */
export const DUPLICATE_GROUPS_LIMIT = 200
/** Files listed in one group; `count` still says how many there are. */
export const DUPLICATE_FILES_LIMIT = 100

/** One copy of a duplicated file. */
export interface DuplicateFile {
  /** `f<n>`: works with `shell:context-menu` and `shell:open-in-explorer`. */
  id: NodeId
  name: string
  /** Path of the folder that holds the copy. */
  folder: string
  modifiedMs: number
}

/** Files whose content is identical: `count` copies of `size` bytes each, oldest copy first. */
export interface DuplicateGroup {
  size: number
  count: number
  files: DuplicateFile[]
}

export interface DuplicatesResult {
  /** The groups with the most wasted space first, at most `DUPLICATE_GROUPS_LIMIT`. */
  groups: DuplicateGroup[]
  /** Every group found, also the ones past the limit. */
  groupCount: number
  /** Space the extra copies take, over every group found: size times (copies - 1). */
  wastedBytes: number
}
