import { describe, expect, it } from 'vitest'
import { TreeStore } from '../tree-store'
import { tableOf } from '../test/mft-fixtures'
import { MftUnavailableError } from './mft-errors'
import { createMftWalker, driveLetterOf, type MftPort, type MftReply } from './mft-walk'

type Handlers = {
  message?: (m: MftReply) => void
  error?: (e: Error) => void
  exit?: (c: number) => void
}

/** A port whose worker answers as the test says, after `createPort` returns. */
function walkerWith(script: (handlers: Handlers, abortFlag: Int32Array) => void) {
  let flag: Int32Array | null = null
  const walker = createMftWalker({
    createPort(_drive, abortFlag) {
      flag = new Int32Array(abortFlag)
      const handlers: Handlers = {}
      const port = {
        on: (event: 'message' | 'error' | 'exit', fn: never) => {
          handlers[event] = fn
        },
      } as MftPort
      queueMicrotask(() => script(handlers, flag as Int32Array))
      return port
    },
  })
  return { walker, abortFlag: () => flag }
}

const root = { directory: true, sequence: 5, names: [{ parent: 5, parentSequence: 5, name: '.' }] }

describe('createMftWalker', () => {
  it('writes the tree from the table the worker sends', async () => {
    const table = tableOf({
      5: root,
      30: {
        names: [{ parent: 5, parentSequence: 5, name: 'a.bin' }],
        data: { size: 42, resident: true },
      },
    })
    const { walker } = walkerWith((h) => h.message?.({ type: 'table', table }))
    const tree = new TreeStore('C:\\', 4096)
    await walker('C:\\', 0, tree, new AbortController().signal)
    expect(tree.totals()).toMatchObject({ files: 1, bytes: 42 })
  })

  it('says why the table is unavailable, and writes nothing', async () => {
    const { walker } = walkerWith((h) =>
      h.message?.({ type: 'unavailable', reason: 'denied', message: 'no rights' }),
    )
    const tree = new TreeStore('C:\\', 4096)
    await expect(walker('C:\\', 0, tree, new AbortController().signal)).rejects.toMatchObject({
      reason: 'denied',
    })
    expect(tree.totals().files).toBe(0)
  })

  it.each([
    ['a crash', (h: Handlers) => h.error?.(new Error('boom'))],
    ['an exit without a result', (h: Handlers) => h.exit?.(1)],
    ['a fatal reply', (h: Handlers) => h.message?.({ type: 'fatal', message: 'bad' })],
  ])('treats %s as unavailable', async (_name, script) => {
    const { walker } = walkerWith(script)
    const tree = new TreeStore('C:\\', 4096)
    await expect(walker('C:\\', 0, tree, new AbortController().signal)).rejects.toBeInstanceOf(
      MftUnavailableError,
    )
  })

  it('raises the shared flag on abort and returns without writing', async () => {
    const controller = new AbortController()
    const { walker, abortFlag } = walkerWith((h, flag) => {
      controller.abort()
      expect(Atomics.load(flag, 0)).toBe(1)
      h.message?.({ type: 'aborted' })
    })
    const tree = new TreeStore('C:\\', 4096)
    await walker('C:\\', 0, tree, controller.signal)
    expect(abortFlag()).not.toBeNull()
    expect(tree.totals().files).toBe(0)
  })

  it('only takes a drive root', async () => {
    const { walker } = walkerWith(() => undefined)
    const tree = new TreeStore('C:\\Data', 4096)
    await expect(walker('C:\\Data', 0, tree, new AbortController().signal)).rejects.toBeInstanceOf(
      MftUnavailableError,
    )
  })
})

describe('driveLetterOf', () => {
  it.each([
    ['C:\\', 'C'],
    ['d:', 'D'],
    ['E:/', 'E'],
  ])('%s is a drive root', (value, letter) => expect(driveLetterOf(value)).toBe(letter))
  it.each(['C:\\Data', '\\\\server\\share', 'C:\\\\x', ''])('%s is not', (value) =>
    expect(driveLetterOf(value)).toBeNull(),
  )
})
