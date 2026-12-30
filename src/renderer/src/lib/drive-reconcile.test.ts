import { describe, expect, it } from 'vitest'
import type { DriveDetails } from '@shared/scan-types'
import { uncountedBytes } from './drive-reconcile'

const GB = 1024 ** 3
const drive: DriveDetails = {
  root: 'C:\\',
  totalBytes: 500 * GB,
  freeBytes: 100 * GB,
  clusterBytes: 4096,
  fileSystem: 'NTFS',
}

describe('uncountedBytes', () => {
  it('is the used space minus what the scan counted', () => {
    expect(uncountedBytes('C:\\', true, 380 * GB, drive)).toBe(20 * GB)
    expect(uncountedBytes('C:', true, 380 * GB, drive)).toBe(20 * GB)
  })

  it('says nothing for a folder, an unfinished scan or an unknown drive', () => {
    expect(uncountedBytes('C:\\Users', true, 100 * GB, drive)).toBeNull()
    expect(uncountedBytes('C:\\', false, 100 * GB, drive)).toBeNull()
    expect(uncountedBytes('C:\\', true, 100 * GB, null)).toBeNull()
    expect(uncountedBytes(null, true, 100 * GB, drive)).toBeNull()
  })

  it('says nothing for a gap under 1% of the drive or a negative gap', () => {
    expect(uncountedBytes('C:\\', true, 396 * GB, drive)).toBeNull()
    expect(uncountedBytes('C:\\', true, 420 * GB, drive)).toBeNull()
  })
})
