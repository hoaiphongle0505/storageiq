import { describe, expect, it } from 'vitest'
import { EMPTY_SEARCH, MAX_SEARCH_TEXT, parseSearchCriteria } from '@shared/search-criteria'
import { InvalidIpcArgumentsError, searchArgs } from './parse-args'

const SCAN = '0d6b2f6e-8a3c-4c1e-9f61-2b8f6a1d5e10'
const ok = { ...EMPTY_SEARCH, text: 'photo', minBytes: 10485760, category: 'image', show: 'files' }

describe('parseSearchCriteria', () => {
  it('accepts every allowed value and keeps only the known keys', () => {
    expect(parseSearchCriteria({ ...ok, extra: 1 })).toEqual(ok)
    expect(parseSearchCriteria(EMPTY_SEARCH)).toEqual(EMPTY_SEARCH)
    expect(parseSearchCriteria({ ...ok, olderThanDays: 1826, minBytes: 1073741824 })).not.toBeNull()
    expect(parseSearchCriteria({ ...ok, text: 'x'.repeat(MAX_SEARCH_TEXT) })).not.toBeNull()
  })

  it('rejects text that is too long or not a string', () => {
    expect(parseSearchCriteria({ ...ok, text: 'x'.repeat(MAX_SEARCH_TEXT + 1) })).toBeNull()
    expect(parseSearchCriteria({ ...ok, text: 5 })).toBeNull()
  })

  it('rejects every select value outside its set', () => {
    expect(parseSearchCriteria({ ...ok, minBytes: 5 })).toBeNull()
    expect(parseSearchCriteria({ ...ok, minBytes: '1048576' })).toBeNull()
    expect(parseSearchCriteria({ ...ok, category: 'movies' })).toBeNull()
    expect(parseSearchCriteria({ ...ok, olderThanDays: 31 })).toBeNull()
    expect(parseSearchCriteria({ ...ok, show: 'everything' })).toBeNull()
  })

  it('rejects anything that is not an object', () => {
    for (const value of [null, undefined, 'x', 3, [] as unknown]) {
      expect(parseSearchCriteria(value)).toBeNull()
    }
  })
})

describe('searchArgs', () => {
  it('returns the four arguments', () => {
    expect(searchArgs([SCAN, 'd1', 'size', ok])).toEqual([SCAN, 'd1', 'size', ok])
  })

  it('throws InvalidIpcArgumentsError for a wrong count, id, mode or criteria', () => {
    expect(() => searchArgs([SCAN, 'd1', 'size'])).toThrow(InvalidIpcArgumentsError)
    expect(() => searchArgs(['bad id', 'd1', 'size', ok])).toThrow(InvalidIpcArgumentsError)
    expect(() => searchArgs([SCAN, 'd1', 'nope', ok])).toThrow(InvalidIpcArgumentsError)
    expect(() => searchArgs([SCAN, 'd1', 'size', { ...ok, show: 'x' }])).toThrow(
      InvalidIpcArgumentsError,
    )
    expect(() => searchArgs([SCAN, 'd1', 'size', { ...ok, text: 'x'.repeat(261) }])).toThrow(
      InvalidIpcArgumentsError,
    )
  })
})
