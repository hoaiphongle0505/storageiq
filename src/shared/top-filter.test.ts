import { describe, expect, it } from 'vitest'
import { MAX_FILTER_EXT, parseTopFilter } from './top-filter'

describe('parseTopFilter', () => {
  it('takes no filter, an extension (also the empty one) and an age bucket', () => {
    expect(parseTopFilter(null)).toBeNull()
    expect(parseTopFilter({ by: 'ext', ext: 'mp4', extra: 1 })).toEqual({ by: 'ext', ext: 'mp4' })
    expect(parseTopFilter({ by: 'ext', ext: '' })).toEqual({ by: 'ext', ext: '' })
    expect(parseTopFilter({ by: 'age', bucket: 'years-2-5' })).toEqual({
      by: 'age',
      bucket: 'years-2-5',
    })
  })

  it('refuses anything else', () => {
    for (const value of [
      undefined,
      'mp4',
      5,
      [],
      {},
      { by: 'ext' },
      { by: 'ext', ext: 5 },
      { by: 'ext', ext: 'x'.repeat(MAX_FILTER_EXT + 1) },
      { by: 'age', bucket: 'last-week' },
      { by: 'size', ext: 'mp4' },
    ]) {
      expect(parseTopFilter(value)).toBeUndefined()
    }
  })
})
