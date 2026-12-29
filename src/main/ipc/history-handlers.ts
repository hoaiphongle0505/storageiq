import type { HistoryService } from '../history/history-service'
import { scanOnlyArgs } from './parse-args'
import type { IpcHandlerMap } from './register'

export type HistoryHandlers = Pick<IpcHandlerMap, 'history:changes'>

/** The Changes view's question: what is different since the last scan of this place. */
export function createHistoryHandlers(deps: { history: HistoryService }): HistoryHandlers {
  return {
    'history:changes': {
      parseArgs: scanOnlyArgs,
      handle: (_event, scanId) => deps.history.changes(scanId),
    },
  }
}
