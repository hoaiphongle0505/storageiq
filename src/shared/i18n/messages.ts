import type { en } from './en'

type Widen<T> = T extends string
  ? string
  : T extends (...args: infer A) => string
    ? (...args: A) => string
    : { -readonly [K in keyof T]: Widen<T[K]> }

/** The shape of every catalogue: `en` with each string widened. A missing or extra key in another language is a type error. */
export type Messages = Widen<typeof en>
