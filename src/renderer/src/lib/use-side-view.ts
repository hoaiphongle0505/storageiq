import { useEffect, useState } from 'react'
import { useWorkspace } from '../stores/workspace-store-context'

/**
 * What a side view has: nothing yet, its answer (`rows`: a list of rows, or for the Changes view
 * the whole result), "that folder no longer exists" (the scanner answered `null`), or "the call
 * failed" (the scanner did not answer; `retry` asks again).
 */
export type SideViewState<R> =
  { status: 'loading' } | { status: 'ready'; rows: R } | { status: 'gone' } | { status: 'error' }

/**
 * Loads a side view for the treemap folder of the current scan, and again whenever the folder,
 * the scan or the tree revision (throttled while a scan runs, like the treemap) changes, or
 * `extraKey` does (the Mode, for Top files). The rows of the previous answer stay on screen until
 * the new one arrives, and an answer that is no longer the newest is dropped.
 */
export function useSideView<R>(
  fetch: () => Promise<R | null>,
  extraKey = '',
): SideViewState<R> & { retry(): void } {
  const scanId = useWorkspace((s) => s.scanId)
  const treemapRootId = useWorkspace((s) => s.treemapRootId)
  const revision = useWorkspace((s) => s.revision)
  const [state, setState] = useState<SideViewState<R>>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (scanId === null || treemapRootId === null) {
      setState({ status: 'loading' })
      return
    }
    let current = true
    fetch().then(
      (rows) => {
        if (current) setState(rows === null ? { status: 'gone' } : { status: 'ready', rows })
      },
      () => {
        if (current) setState({ status: 'error' })
      },
    )
    return () => {
      current = false
    }
  }, [scanId, treemapRootId, revision, extraKey, fetch, attempt])

  return {
    ...state,
    retry: () => {
      setState({ status: 'loading' })
      setAttempt((count) => count + 1)
    },
  }
}
