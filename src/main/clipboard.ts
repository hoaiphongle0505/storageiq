/** The two Electron clipboard calls used here; both are promises since Electron 45. */
export interface ClipboardLike {
  writeText(text: string): Promise<void>
  readText(): Promise<string>
}

export const CLIPBOARD_ATTEMPTS = 3
export const CLIPBOARD_RETRY_MS = 100

/** Windows turns `\n` into `\r\n` on the way in and out, so a read-back is compared without `\r`. */
const withoutCr = (text: string): string => text.replaceAll('\r', '')

/**
 * Puts `text` on the system clipboard and checks it landed. Electron resolves `writeText` even when
 * another program holds the clipboard open and nothing was written, so the only proof is reading it
 * back. Throws `unavailableMessage` after a few tries, so the person is not told "Copied" for nothing.
 */
export async function writeClipboardText(
  clipboard: ClipboardLike,
  text: string,
  unavailableMessage: string,
  wait: (ms: number) => Promise<void> = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
): Promise<void> {
  for (let attempt = 1; attempt <= CLIPBOARD_ATTEMPTS; attempt += 1) {
    try {
      await clipboard.writeText(text)
      if (withoutCr(await clipboard.readText()) === withoutCr(text)) return
    } catch {
      // A rejected call counts as a failed attempt, like a read-back that differs.
    }
    if (attempt < CLIPBOARD_ATTEMPTS) await wait(CLIPBOARD_RETRY_MS)
  }
  throw new Error(unavailableMessage)
}
