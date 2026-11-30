import { afterEach, describe, expect, it } from 'vitest'
import { mainLanguage, mainMessages, setMainLanguage } from './i18n'

afterEach(() => setMainLanguage('en'))

describe('main language', () => {
  it('defaults to English and follows setMainLanguage', () => {
    expect(mainLanguage()).toBe('en')
    expect(mainMessages().main.chooseFolder).toBe('Choose a folder')
    setMainLanguage('vi')
    expect(mainMessages().main.chooseFolder).toBe('Chọn thư mục')
  })
})
