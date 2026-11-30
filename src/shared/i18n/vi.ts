import type { Messages } from './messages'

export const vi: Messages = {
  recent: {
    group: 'Gần đây',
    button: 'Quét gần đây',
    menuLabel: 'Quét gần đây',
    tip: 'Quét lại một thư mục bạn đã quét trước đó',
    none: '(không có)',
    clear: 'Xóa danh sách',
  },
  fmt: {
    bytes: (count) => `${count} byte`,
    oneByte: '1 byte',
    filesRow: (_count, formatted) => `[${formatted} tệp]`,
    files: (formatted) => `${formatted} tệp`,
  },
}
