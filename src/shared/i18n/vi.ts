import type { Messages } from './messages'

export const vi: Messages = {
  fmt: {
    bytes: (count) => `${count} byte`,
    oneByte: '1 byte',
    filesRow: (_count, formatted) => `[${formatted} tệp]`,
    files: (formatted) => `${formatted} tệp`,
  },
}
