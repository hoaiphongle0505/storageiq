import type { MouseEvent } from 'react'
import { useWorkspace } from '../stores/workspace-store-context'

/** `title={tip(text)}`: the hover tip of a button or command, or nothing when those tips are off. */
export function useTip(): (text?: string) => string | undefined {
  const on = useWorkspace((s) => s.settings.tooltips)
  return (text) => (on ? text : undefined)
}

/** `{...nameTip(text)}` on a text that may be cut off: its full text as a tip, only while it is cut off. */
export function useNameTip(): (
  text: string,
  cut?: boolean,
) => {
  title?: string
  onMouseEnter?(event: MouseEvent<HTMLElement>): void
  onMouseLeave?(event: MouseEvent<HTMLElement>): void
} {
  const on = useWorkspace((s) => s.settings.tooltipNames)
  // `cut` says it outright for a text that is shortened by code (a middle ellipsis); without it the
  // text is measured when the pointer enters.
  return (text, cut) =>
    on
      ? cut !== undefined
        ? { title: cut ? text : undefined }
        : {
            onMouseEnter: ({ currentTarget }) => {
              if (currentTarget.scrollWidth > currentTarget.clientWidth) currentTarget.title = text
            },
            onMouseLeave: ({ currentTarget }) => currentTarget.removeAttribute('title'),
          }
      : {}
}

/** `title={detailTip(text)}`: the details of a row or block, or nothing when those tips are off. */
export function useDetailTip(): (text?: string) => string | undefined {
  const on = useWorkspace((s) => s.settings.tooltipDetails)
  return (text) => (on ? text : undefined)
}
