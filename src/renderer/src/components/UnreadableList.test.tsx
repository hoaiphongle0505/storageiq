import { afterEach, describe, expect, it } from 'vitest'
import { setFormatLanguage } from '../lib/format'
import { reasonText, unreadableSummary } from './UnreadableList'

const folder = {
  path: String.raw`C:\x`,
  kind: 'folder',
  reason: 'access-denied',
  code: 'EACCES',
} as const
const item = { ...folder, kind: 'file' } as const

afterEach(() => setFormatLanguage('en'))

describe('unreadable texts', () => {
  it('English', () => {
    expect(unreadableSummary([folder], 1)).toBe('1 folder couldn’t be read')
    expect(unreadableSummary([folder, item], 1234)).toBe('1,234 items couldn’t be read')
    expect(reasonText(folder)).toBe('Windows didn’t give StorageIQ permission to open it.')
    expect(reasonText({ ...folder, reason: 'other', code: 'EIO' })).toBe(
      'Windows reported an error (EIO).',
    )
  })

  it('Vietnamese', () => {
    setFormatLanguage('vi')
    expect(unreadableSummary([folder], 3)).toBe('3 thư mục không đọc được')
    expect(unreadableSummary([item], 1234)).toBe('1.234 mục không đọc được')
    expect(reasonText({ ...folder, reason: 'not-found' })).toBe(
      'Mục đã bị di chuyển hoặc xóa trong lúc quét.',
    )
  })
})
