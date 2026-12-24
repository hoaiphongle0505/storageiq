/**
 * Why the file table could not be used. Thrown only before anything is written to the tree, so
 * the scan falls back to the directory walk.
 *  - `denied`: the volume could not be opened for reading, which means the scanner has no
 *    administrator rights (the only reason the app can fix, and the one that earns a hint)
 *  - `not-ntfs`, `unsupported`, `failed`: the walk is the right choice, silently
 */
export type MftUnavailableReason = 'denied' | 'not-ntfs' | 'unsupported' | 'failed'

export class MftUnavailableError extends Error {
  constructor(
    readonly reason: MftUnavailableReason,
    message: string,
  ) {
    super(message)
    this.name = 'MftUnavailableError'
  }
}
