import type { DriveDetails } from '@shared/scan-types'

/** The drive is not counted as short by less than this share of its size (rounding, live changes). */
const MIN_SHARE = 0.01

/**
 * Bytes the drive reports in use that the scan did not count, or null when there is nothing worth
 * saying: not a whole drive, not a completed scan, or a gap under 1% of the drive (a negative gap
 * is possible with compression, sparse files and cloud placeholders).
 */
export function uncountedBytes(
  target: string | null,
  complete: boolean,
  allocatedBytes: number,
  drive: DriveDetails | null,
): number | null {
  if (!complete || target === null || drive === null || drive.totalBytes <= 0) return null
  if (!/^[A-Za-z]:[\\/]?$/.test(target)) return null
  const gap = drive.totalBytes - drive.freeBytes - allocatedBytes
  return gap >= drive.totalBytes * MIN_SHARE ? gap : null
}
