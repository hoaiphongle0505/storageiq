import { parentPort, workerData } from 'node:worker_threads'
import { MftUnavailableError } from './mft-errors'
import { tableBuffers } from './mft-table'
import type { MftReply } from './mft-walk'
import { fileSystemName, openVolumeReader, readMftTable } from './mft-volume'

/**
 * Worker thread entry (built to out/main/mft.js). Reads the file table of one drive, parses it
 * and posts the table (its buffers are transferred, not copied) or why it could not. The abort
 * flag is a SharedArrayBuffer word read with Atomics, checked between reads.
 */
const port = parentPort
if (port === null) throw new Error('mft-worker must run in a worker thread')

const { drive, abortFlag } = workerData as { drive: string; abortFlag: SharedArrayBuffer }
const flag = new Int32Array(abortFlag)
const send = (reply: MftReply, transfer: ArrayBuffer[] = []): void =>
  port.postMessage(reply, transfer)

async function main(): Promise<void> {
  // Another file system has no table to read; saying so here keeps it apart from "no rights".
  if ((await fileSystemName(`${drive}:\\`)) !== 'NTFS') {
    send({ type: 'unavailable', reason: 'not-ntfs', message: 'not an NTFS volume' })
    return
  }
  const reader = await openVolumeReader(`\\\\.\\${drive}:`)
  try {
    const table = readMftTable(reader, () => Atomics.load(flag, 0) === 1)
    if (table === null) send({ type: 'aborted' })
    else send({ type: 'table', table }, tableBuffers(table))
  } finally {
    reader.close()
  }
}

main().catch((error: unknown) => {
  if (error instanceof MftUnavailableError) {
    send({ type: 'unavailable', reason: error.reason, message: error.message })
  } else {
    send({ type: 'fatal', message: error instanceof Error ? error.message : String(error) })
  }
})
