import type { WalkSink } from '../walk'
import { MftUnavailableError, type MftUnavailableReason } from './mft-errors'
import { emitMftTree, type MftTreeStats } from './mft-tree'
import type { MftTable } from './mft-table'

/**
 * Scans a whole NTFS drive from its file table. A worker thread reads and parses the table
 * (`mft-worker.ts`); this side then writes the tree from it, so the scanner thread stays the only
 * writer. Nothing reaches the tree until the table was read completely, so every failure before
 * that is an `MftUnavailableError` and the caller starts the directory walk instead.
 */

export const ABORT_GRACE_MS = 2000
export const MFT_ERROR_PREFIX = 'The file table reader stopped unexpectedly'

export type MftReply =
  | { type: 'table'; table: MftTable }
  | { type: 'aborted' }
  | { type: 'unavailable'; reason: MftUnavailableReason; message: string }
  | { type: 'fatal'; message: string }

/** The subset of `worker_threads.Worker` this walk uses. */
export interface MftPort {
  on(event: 'message', fn: (message: MftReply) => void): void
  on(event: 'error', fn: (error: Error) => void): void
  on(event: 'exit', fn: (code: number) => void): void
}

export interface MftWalkerDeps {
  createPort(drive: string, abortFlag: SharedArrayBuffer): MftPort
  /** Called once the tree is written: what was read and what was left out (for the log). */
  onStats?(stats: MftTreeStats & { names: number; rejected: number }): void
}

export type WalkMft = (
  root: string,
  handle: number,
  sink: WalkSink<number>,
  signal: AbortSignal,
) => Promise<void>

const DRIVE_ROOT = /^([A-Za-z]):[\\/]?$/

/** The drive letter of a drive root such as `C:\`, or null for any other path. */
export function driveLetterOf(root: string): string | null {
  const match = DRIVE_ROOT.exec(root)
  return match === null ? null : (match[1] ?? '').toUpperCase()
}

/**
 * The worker is never terminated: it ends by itself after its reply, and terminating a thread
 * inside a native call (koffi load, a blocked read) can take the whole process down. On an abort
 * the shared flag stops it at its next chunk; it gets `ABORT_GRACE_MS` to answer.
 */
function receive(port: MftPort, signal: AbortSignal): Promise<MftReply> {
  return new Promise<MftReply>((resolve) => {
    let timer: ReturnType<typeof setTimeout> | undefined
    let settled = false
    const finish = (reply: MftReply): void => {
      settled = true
      clearTimeout(timer)
      resolve(reply)
    }
    signal.addEventListener('abort', () => {
      if (settled) return
      timer = setTimeout(() => finish({ type: 'aborted' }), ABORT_GRACE_MS)
    })
    port.on('message', finish)
    port.on('error', (error) => finish({ type: 'fatal', message: error.message }))
    port.on('exit', () => finish({ type: 'fatal', message: 'the worker ended without a result' }))
  })
}

export function createMftWalker(deps: MftWalkerDeps): WalkMft {
  return async (root, handle, sink, signal) => {
    const drive = driveLetterOf(root)
    if (drive === null) throw new MftUnavailableError('unsupported', 'not a drive root')
    if (signal.aborted) return
    const abortFlag = new SharedArrayBuffer(4)
    const flag = new Int32Array(abortFlag)
    signal.addEventListener('abort', () => Atomics.store(flag, 0, 1), { once: true })
    sink.visiting(`${drive}:\\$MFT`)

    let reply: MftReply
    try {
      reply = await receive(deps.createPort(drive, abortFlag), signal)
    } catch (error) {
      throw new MftUnavailableError(
        'failed',
        error instanceof Error ? error.message : String(error),
      )
    }
    if (reply.type === 'aborted' || signal.aborted) return
    if (reply.type === 'unavailable') throw new MftUnavailableError(reply.reason, reply.message)
    if (reply.type === 'fatal') {
      throw new MftUnavailableError('failed', `${MFT_ERROR_PREFIX}: ${reply.message}`)
    }
    const stats = emitMftTree(reply.table, handle, sink, signal)
    deps.onStats?.({ ...stats, names: reply.table.count, rejected: reply.table.rejected })
  }
}
