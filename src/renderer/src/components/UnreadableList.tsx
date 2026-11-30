import type { ScanError, ScanErrorReason } from '@shared/scan-types'
import { en } from '@shared/i18n/en'
import { activeMessages, formatCount } from '../lib/format'
import { useT } from '../lib/use-t'

export const REASON_TEXT: Record<Exclude<ScanErrorReason, 'other'>, string> = {
  'access-denied': en.unreadable.accessDenied,
  'path-too-long': en.unreadable.pathTooLong,
  'not-found': en.unreadable.notFound,
}

export function reasonText(error: ScanError): string {
  const text = activeMessages().unreadable
  switch (error.reason) {
    case 'access-denied':
      return text.accessDenied
    case 'path-too-long':
      return text.pathTooLong
    case 'not-found':
      return text.notFound
    default:
      return text.other(error.code)
  }
}

/** "3 folders couldn’t be read", or "items" as soon as a file is among them. */
export function unreadableSummary(errors: readonly ScanError[], errorCount: number): string {
  // Entries beyond the listed ones are unknown, so only a fully folder list keeps the folder wording.
  const allFolders = errors.every((error) => error.kind === 'folder')
  return activeMessages().unreadable.summary(errorCount, formatCount(errorCount), allFolders)
}

/** Every unreadable entry with a plain-language reason (shown in the "excluded" dialog). */
export function UnreadableList({
  errors,
  errorCount,
}: {
  errors: readonly ScanError[]
  errorCount: number
}) {
  const t = useT()
  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col gap-2">
        {errors.map((error, index) => (
          <li key={`${index}:${error.path}`}>
            <p className="font-mono text-[13px] break-all">{error.path}</p>
            <p className="text-ink-muted">{reasonText(error)}</p>
          </li>
        ))}
      </ul>
      {errorCount > errors.length && (
        <p className="text-ink-muted">{t.unreadable.showingFirst(formatCount(errors.length))}</p>
      )}
    </div>
  )
}
