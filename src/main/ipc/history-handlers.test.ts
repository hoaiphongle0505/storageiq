import { describe, expect, it, vi } from 'vitest'
import { InvalidIpcArgumentsError } from './parse-args'
import { createHistoryHandlers } from './history-handlers'

const SCAN = '4f9c2b1e-1111-4222-8333-444455556666'
const event = {} as never

describe('history:changes', () => {
  it('takes one scan id and asks the history service', async () => {
    const changes = vi.fn(async () => ({ kind: 'first' as const }))
    const handlers = createHistoryHandlers({ history: { recordDone: vi.fn(), changes } })
    const args = await handlers['history:changes'].parseArgs([SCAN])
    expect(await handlers['history:changes'].handle(event, ...args)).toEqual({ kind: 'first' })
    expect(changes).toHaveBeenCalledWith(SCAN)
  })

  it.each([[[]], [[SCAN, 'extra']], [['../x']], [[5]]])('rejects %j', (args) => {
    const handlers = createHistoryHandlers({
      history: { recordDone: vi.fn(), changes: vi.fn() },
    })
    expect(() => handlers['history:changes'].parseArgs(args)).toThrow(InvalidIpcArgumentsError)
  })
})
