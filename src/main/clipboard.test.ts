import { describe, expect, it, vi } from 'vitest'
import { CLIPBOARD_ATTEMPTS, CLIPBOARD_RETRY_MS, writeClipboardText } from './clipboard'

const MESSAGE = 'The clipboard is in use.'
const noWait = () => Promise.resolve()

/** A clipboard that behaves like Windows: `\n` is stored as `\r\n`. */
function workingClipboard() {
  let stored = ''
  return {
    writeText: vi.fn(async (text: string) => {
      stored = text.replaceAll('\r\n', '\n').replaceAll('\n', '\r\n')
    }),
    readText: vi.fn(async () => stored),
  }
}

describe('writeClipboardText', () => {
  it('returns once the text reads back, even though Windows stores line breaks as CR LF', async () => {
    const clipboard = workingClipboard()
    await writeClipboardText(clipboard, 'a,b\nc,d\n', MESSAGE, noWait)
    expect(clipboard.writeText).toHaveBeenCalledTimes(1)
  })

  it('throws when the clipboard is held by another program: the write resolves but nothing lands', async () => {
    const clipboard = { writeText: vi.fn(async () => undefined), readText: vi.fn(async () => '') }
    await expect(writeClipboardText(clipboard, 'D:\\a.txt', MESSAGE, noWait)).rejects.toThrow(
      MESSAGE,
    )
    expect(clipboard.writeText).toHaveBeenCalledTimes(CLIPBOARD_ATTEMPTS)
  })

  it('tries again after a short wait and succeeds when the clipboard frees up', async () => {
    const clipboard = workingClipboard()
    clipboard.writeText.mockImplementationOnce(async () => undefined)
    const wait = vi.fn(noWait)
    await writeClipboardText(clipboard, 'D:\\a.txt', MESSAGE, wait)
    expect(clipboard.writeText).toHaveBeenCalledTimes(2)
    expect(wait).toHaveBeenCalledExactlyOnceWith(CLIPBOARD_RETRY_MS)
  })

  it('counts a rejected call as a failed attempt', async () => {
    const clipboard = {
      writeText: vi.fn(async () => Promise.reject(new Error('locked'))),
      readText: vi.fn(async () => ''),
    }
    await expect(writeClipboardText(clipboard, 'x', MESSAGE, noWait)).rejects.toThrow(MESSAGE)
  })
})
