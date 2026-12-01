import { useRef, useState } from 'react'
import { useT } from '../lib/use-t'
import { useUpdateFocus } from '../lib/use-update-focus'
import { useAppStore } from '../stores/app-store-context'
import { useWorkspace } from '../stores/workspace-store-context'
import { AppLogo } from './AppLogo'
import { Button } from './Button'
import { Dialog } from './Dialog'
import { downloadingText, UpdateProgress } from './UpdateProgress'

/** The About window: identity, versions, the update block and the project links. */
export function AboutDialog({ onClose }: { onClose(): void }) {
  const t = useT()
  const appInfo = useAppStore((s) => s.appInfo)
  const updateState = useWorkspace((s) => s.updateState)
  const checkForUpdates = useWorkspace((s) => s.checkForUpdates)
  const downloadUpdate = useWorkspace((s) => s.downloadUpdate)
  const installUpdate = useWorkspace((s) => s.installUpdate)
  const openWhatsNew = useWorkspace((s) => s.openWhatsNew)
  const openLink = useWorkspace((s) => s.openLink)
  const openNotices = useWorkspace((s) => s.openNotices)
  const [noticeMessage, setNoticeMessage] = useState('')
  const statusRef = useRef<HTMLDivElement>(null)
  const restartRef = useRef<HTMLButtonElement>(null)
  const keepFocus = useUpdateFocus(updateState.kind, statusRef, restartRef)

  const state = updateState
  const checkButton = (
    <Button
      variant="secondary"
      busy={state.kind === 'checking'}
      onClick={() => void checkForUpdates()}
    >
      {t.about.checkForUpdates}
    </Button>
  )

  return (
    <Dialog title={t.about.title} onClose={onClose}>
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-4">
          <AppLogo size={64} />
          <div className="flex min-w-0 flex-col gap-0.5">
            <p className="font-display text-lg leading-6 font-semibold text-ink">StorageIQ</p>
            <p className="flex items-center gap-2 text-sm text-ink">
              {t.about.version(appInfo?.version ?? '')}
              {appInfo !== null && (
                <span className="rounded-pill border border-line px-2 text-xs leading-5 text-ink-muted">
                  {appInfo.channel}
                </span>
              )}
            </p>
            {appInfo !== null && (
              <p className="text-xs text-ink-muted">
                {t.about.engines(appInfo.electronVersion, appInfo.chromeVersion)}
              </p>
            )}
          </div>
        </div>
        <p className="text-ink-muted">{t.about.tagline}</p>

        <div
          ref={statusRef}
          role="status"
          tabIndex={-1}
          className="flex flex-wrap items-center gap-3 outline-none"
        >
          {state.kind === 'checking' && <p className="text-sm">{t.update.checking}</p>}
          {state.kind === 'up-to-date' && <p className="text-sm">{t.update.upToDate}</p>}
          {(state.kind === 'unavailable' || state.kind === 'error') && (
            <p className="text-sm">{state.message}</p>
          )}
          {state.kind === 'available' && (
            <p className="text-sm">{t.update.available(state.version)}</p>
          )}
          {state.kind === 'downloading' && (
            <>
              <p className="text-sm">{downloadingText(state.version, state.percent)}</p>
              <UpdateProgress percent={state.percent} />
            </>
          )}
          {state.kind === 'ready' && (
            <p className="text-sm">{t.update.readyShort(state.version)}</p>
          )}
          {noticeMessage !== '' && <p className="text-sm">{noticeMessage}</p>}

          {(state.kind === 'idle' ||
            state.kind === 'checking' ||
            state.kind === 'up-to-date' ||
            state.kind === 'unavailable' ||
            state.kind === 'error') &&
            appInfo?.store !== true &&
            checkButton}
          {state.kind === 'available' && (
            <>
              <Button
                onClick={() => {
                  keepFocus()
                  void downloadUpdate()
                }}
              >
                {t.update.update}
              </Button>
              <Button
                variant="quiet"
                onClick={() => {
                  onClose()
                  openWhatsNew({ kind: 'update', version: state.version })
                }}
              >
                {t.update.whatsNewIn(state.version)}
              </Button>
            </>
          )}
          {state.kind === 'ready' && (
            <Button ref={restartRef} onClick={() => void installUpdate()}>
              {t.update.restart}
            </Button>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            variant="quiet"
            onClick={() => {
              onClose()
              openWhatsNew({ kind: 'history' })
            }}
          >
            {t.about.whatsNew}
          </Button>
          <Button variant="quiet" onClick={() => void openLink('repo')}>
            {t.about.repository}
          </Button>
          <Button variant="quiet" onClick={() => void openLink('license')}>
            {t.about.license}
          </Button>
          <Button
            variant="quiet"
            onClick={() => {
              void openNotices().then((opened) =>
                setNoticeMessage(opened ? '' : t.about.noticesMissing),
              )
            }}
          >
            {t.about.notices}
          </Button>
        </div>
      </div>
    </Dialog>
  )
}
