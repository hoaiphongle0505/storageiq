import { useEffect, useId, useState } from 'react'
import type { OptionsState } from '@shared/ipc-contract'
import { useT } from '../lib/use-t'
import { useTip } from '../lib/use-tip'
import { useAppStore } from '../stores/app-store-context'
import { useWorkspace } from '../stores/workspace-store-context'
import { Group } from './RibbonGroup'

const CHECKBOX_CLASS = 'size-4 shrink-0 accent-accent disabled:opacity-60'
const LABEL_CLASS = 'flex items-center gap-2 text-[13px] leading-[18px] text-ink'
const NOTE_CLASS = 'line-clamp-2 pl-6 text-xs leading-4 text-ink-muted'

interface ColumnProps {
  label: string
  hint: string
  checked: boolean
  disabled: boolean
  noteId: string
  note: string
  /** Extra description for screen readers only (the full explanation the tip carries). */
  extra?: string
  /** A message about the last change of this control; replaces the note while it shows. */
  failure?: string
  onChange(checked: boolean): void
}

function Column({
  label,
  hint,
  checked,
  disabled,
  noteId,
  onChange,
  note,
  extra,
  failure,
}: ColumnProps) {
  const tip = useTip()
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <label title={tip(hint)} className={LABEL_CLASS}>
        <input
          type="checkbox"
          className={CHECKBOX_CLASS}
          checked={checked}
          disabled={disabled}
          aria-describedby={extra ? `${noteId} ${noteId}-more` : noteId}
          onChange={(event) => onChange(event.target.checked)}
        />
        {label}
      </label>
      <div aria-live="polite">
        {failure !== undefined ? (
          <p id={noteId} role="status" className="line-clamp-2 pl-6 text-xs leading-4 text-danger">
            {failure}
          </p>
        ) : (
          <p id={noteId} className={NOTE_CLASS}>
            {note}
          </p>
        )}
        {extra ? (
          <span id={`${noteId}-more`} className="sr-only">
            {extra}
          </span>
        ) : null}
      </div>
    </div>
  )
}

/**
 * The Options tab's “Application” group. It shows what Windows has (read again each time the tab
 * is shown); nothing is kept in StorageIQ's own settings. Every explanation is visible text that
 * the checkbox points to with aria-describedby, not only a tooltip.
 */
export function OptionsGroup() {
  const t = useT()
  const loadOptionsState = useWorkspace((s) => s.loadOptionsState)
  const changeExplorerMenu = useWorkspace((s) => s.changeExplorerMenu)
  const changeRunAsAdmin = useWorkspace((s) => s.changeRunAsAdmin)
  const loadAutoUpdate = useWorkspace((s) => s.loadAutoUpdate)
  const changeAutoUpdate = useWorkspace((s) => s.changeAutoUpdate)
  const [autoUpdate, setAutoUpdate] = useState<boolean | null>(null)
  const [state, setState] = useState<OptionsState | null>(null)
  const [loadFailed, setLoadFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [messages, setMessages] = useState<{ menu?: string; admin?: string; auto?: string }>({})
  const baseId = useId()
  const store = useAppStore((s) => s.appInfo?.store === true)

  useEffect(() => {
    let current = true
    void loadOptionsState().then((loaded) => {
      if (!current) return
      if (loaded === null) setLoadFailed(true)
      else setState(loaded)
    })
    void loadAutoUpdate().then((value) => {
      if (current && value !== null) setAutoUpdate(value)
    })
    return () => {
      current = false
    }
  }, [loadOptionsState, loadAutoUpdate])

  const changeAuto = async (enabled: boolean) => {
    setBusy(true)
    setMessages({})
    const result = await changeAutoUpdate(enabled)
    setBusy(false)
    if (result !== null) setAutoUpdate(result)
    if (result !== enabled) setMessages({ auto: t.options.saveFailed })
  }

  const change = async (which: 'menu' | 'admin', enabled: boolean) => {
    setBusy(true)
    setMessages({})
    const result = await (which === 'menu'
      ? changeExplorerMenu(enabled)
      : changeRunAsAdmin(enabled))
    setBusy(false)
    if (result === null) {
      setMessages({ [which]: t.options.changeFailed })
      return
    }
    setState(result.state)
    if (result.error !== null) {
      setMessages({ [which]: result.error })
    }
  }

  // Store build: the Store updates the app and MSIX hides registry writes, so every control is moot.
  if (store) return null

  const readFailed = loadFailed || state?.readFailed === true
  const available = state?.available === true && !readFailed
  const locked = state?.runAsAdminLocked === true
  // When the Windows switches cannot be used, both registry columns say why instead of their note.
  const stateNote = readFailed
    ? t.options.readFailed
    : state !== null && !available
      ? t.options.unavailable
      : null

  return (
    <Group label={t.options.application}>
      <div className="grid w-[40rem] grid-cols-3 items-start gap-x-4 px-1">
        <Column
          label={t.options.menu.label}
          hint={t.options.menu.tip}
          checked={available && state?.explorerMenu === true}
          disabled={!available || busy}
          noteId={`${baseId}-menu`}
          note={stateNote ?? t.options.menu.note}
          failure={messages.menu}
          onChange={(checked) => void change('menu', checked)}
        />
        <Column
          label={t.options.admin.label}
          hint={locked ? t.options.admin.lockedNote : t.options.admin.tip}
          checked={available && state?.runAsAdmin === true}
          disabled={!available || busy || locked}
          noteId={`${baseId}-admin`}
          note={
            stateNote ??
            (locked
              ? t.options.admin.lockedNote
              : available && state?.runAsAdmin === true
                ? t.options.admin.noteOn
                : t.options.admin.note)
          }
          extra={t.options.admin.tip}
          failure={messages.admin}
          onChange={(checked) => void change('admin', checked)}
        />
        <Column
          label={t.options.auto.label}
          hint={t.options.auto.tip}
          checked={autoUpdate ?? true}
          disabled={autoUpdate === null || busy}
          noteId={`${baseId}-auto`}
          note={t.options.auto.note}
          failure={messages.auto}
          onChange={(checked) => void changeAuto(checked)}
        />
      </div>
    </Group>
  )
}
