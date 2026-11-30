const rules = new Intl.PluralRules('en')

/** English plural: `one` for exactly 1, `other` for everything else. */
export const plural = (n: number, one: string, other: string): string =>
  rules.select(n) === 'one' ? one : other

/**
 * The source catalogue. An entry is a string, or a function when the text has numbers or names
 * (callers pass numbers already formatted for the language). Grouped by area; `vi.ts` must have
 * exactly the same shape.
 */
export const en = {
  recent: {
    group: 'Recent',
    button: 'Recent scans',
    menuLabel: 'Recent scans',
    tip: 'Scan a folder you scanned before',
    none: '(none)',
    clear: 'Clear list',
  },
  fmt: {
    bytes: (count: string) => `${count} bytes`,
    oneByte: '1 byte',
    filesRow: (count: number, formatted: string) =>
      plural(count, '[1 file]', `[${formatted} files]`),
    files: (formatted: string) => `${formatted} files`,
  },
} as const
