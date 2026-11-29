import { useEffect } from 'react'
import { useWorkspace } from '../stores/workspace-store-context'

/** Ctrl+F opens the Search tab and focuses its text box (once a scan exists). */
export function useSearchShortcut(): void {
  const hasScan = useWorkspace((s) => s.scanId !== null)
  const openSearch = useWorkspace((s) => s.openSearch)
  useEffect(() => {
    if (!hasScan) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (!event.ctrlKey || event.altKey || event.shiftKey || event.metaKey) return
      if (event.key.toLowerCase() !== 'f') return
      // An open dialog or menu keeps the key.
      if (document.querySelector('dialog[open], [role="menu"]') !== null) return
      event.preventDefault()
      openSearch()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [hasScan, openSearch])
}
