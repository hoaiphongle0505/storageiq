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
  ribbon: {
    label: 'Ribbon',
    commands: (tab: string) => `${tab} commands`,
    withUpdate: (label: string) => `${label}, update available`,
    tabs: {
      file: 'File',
      home: 'Home',
      scan: 'Scan',
      view: 'View',
      options: 'Options',
      help: 'Help',
    },
    groups: {
      scan: 'Scan',
      mode: 'Mode',
      unit: 'Unit',
      folder: 'Folder',
      pane: 'Pane',
      tree: 'Tree',
      export: 'Export',
      app: 'App',
      help: 'Help',
      version: 'Version',
    },
    stop: { label: 'Stop', tip: 'Stop the running scan' },
    refresh: { label: 'Refresh', tip: 'Scan the same location again (F5)' },
    modes: {
      size: { label: 'Size', tip: 'Rank and draw by file size' },
      allocated: {
        label: 'Allocated',
        tip: 'Rank and draw by space taken on disk (whole clusters)',
      },
      files: { label: 'File count', tip: 'Rank and draw by number of files' },
      percent: { label: 'Percent', tip: 'Show each item’s share of its folder' },
    },
    units: {
      auto: 'Auto',
      autoTip: 'Pick a unit for each size',
      tip: (unit: string) => `Show sizes in ${unit}`,
    },
    expand: {
      menuLabel: 'Expand the tree',
      tip: 'Show more levels of the folder tree',
      button: 'Expand',
      levels: (n: number) => (n === 1 ? '1 level' : `${n} levels`),
      all: 'All levels',
    },
    openInExplorer: {
      label: 'Open in Explorer',
      tip: 'Open the selected item in File Explorer (Enter)',
    },
    newFolder: {
      label: 'New folder',
      tip: 'Create a folder in the selected folder (Ctrl+N)',
    },
    delete: {
      label: 'Delete',
      tip: 'Send the selected items to the Recycle Bin (Delete)',
      menuLabel: 'Delete options',
      trigger: 'More delete options',
      permanent: 'Delete permanently',
    },
    help: {
      help: { label: 'Help', tip: 'Open the StorageIQ guide in your browser' },
      report: { label: 'Report a problem', tip: 'Open the issue form in your browser' },
      about: { label: 'About', tip: 'About StorageIQ' },
      checkUpdates: {
        label: 'Check for updates',
        tip: 'Check whether a newer StorageIQ is available',
      },
      whatsNew: { label: "What's new", tip: 'See what changed in each version' },
    },
    exportCsv: {
      label: 'Export to CSV…',
      tip: 'Save every folder and file below the folder shown in the pane as a CSV file',
    },
    exportExcel: {
      label: 'Export to Excel…',
      tip: 'Save the same list, with the top files, types and ages, as an Excel workbook',
    },
    exit: { label: 'Exit', tip: 'Close StorageIQ' },
    paneTips: {
      treemap: 'Show or hide the treemap',
      top: 'Show or hide the largest files in the selected folder',
      types: 'Show or hide the space each file type uses in the selected folder',
      age: 'Show or hide the space used by files of each age in the selected folder',
    },
  },
  select: {
    label: 'Select',
    menuLabel: 'Select a drive or folder',
    tip: 'Choose a drive or folder to scan',
    drives: 'Drives',
    none: '(none)',
    documentsAndCloud: 'Documents and cloud',
    documents: 'Documents',
    recentlyScanned: 'Recently scanned',
    directory: 'Directory',
    choose: 'Choose a folder…',
  },
  levels: {
    label: 'Treemap levels',
    level: (n: number) => `Level ${n}`,
    resize: 'Resize treemap',
  },
  pane: {
    tabsLabel: 'Pane views',
    tabs: {
      treemap: 'Treemap',
      top: 'Top files',
      types: 'Types',
      age: 'Age',
      search: 'Search',
    },
    hide: 'Hide pane',
    inFolder: 'in',
  },
  status: {
    filesFoundSoFar: (n: string) => `${n} files found so far.`,
    scanStopped: 'The scan stopped.',
    scanFinished: (n: string) => `Scan finished: ${n} files.`,
    selected: (count: string, atLeast: boolean, size: string) =>
      `${count} items selected, total size ${atLeast ? 'at least ' : ''}${size}`,
    freeSpace: (free: string, total: string) => `Free space: ${free} of ${total}`,
    filesFound: (n: string) => `${n} files found`,
    excluded: (n: string) => `${n} excluded`,
    bytesPerCluster: (n: string) => `${n} bytes per cluster`,
    exporting: 'Exporting…',
  },
  unreadable: {
    accessDenied: 'Windows didn’t give StorageIQ permission to open it.',
    pathTooLong: 'Its path is too long for Windows to open.',
    notFound: 'It was moved or deleted during the scan.',
    other: (code: string) => `Windows reported an error (${code}).`,
    summary: (count: number, formatted: string, allFolders: boolean) =>
      count === 1
        ? `1 ${allFolders ? 'folder' : 'item'} couldn’t be read`
        : `${formatted} ${allFolders ? 'folders' : 'items'} couldn’t be read`,
    showingFirst: (formatted: string) => `Showing the first ${formatted}.`,
  },
  tree: {
    label: 'Folder tree',
    columns: {
      name: 'Name',
      size: 'Size',
      allocated: 'Allocated',
      files: 'Files',
      folders: 'Folders',
      percent: '% of Parent',
      modified: 'Last Modified',
    },
    empty: 'Choose a drive or folder from Select to see what’s using the space.',
    singleItem: 'Select a single item first.',
  },
  treemap: {
    hide: 'Hide treemap',
    titleOf: (folder: string) => `Treemap of ${folder}`,
    imageLabel: (title: string) => `${title}. The folder tree lists the same items.`,
    failed: 'The treemap couldn’t be drawn. Choose another folder or scan again.',
    legendLabel: 'File types in this folder',
    free: 'Free space',
    mixed: 'Mixed folders',
  },
  categories: {
    video: 'Video',
    image: 'Images',
    audio: 'Audio',
    document: 'Documents',
    archive: 'Archives',
    code: 'Code',
    app: 'Apps & installers',
    system: 'System & libraries',
    'disk-image': 'Disk images',
    other: 'Other',
  },
  side: {
    loadError: 'Couldn’t load this view.',
    tryAgain: 'Try again',
    scanningNote: 'Scanning… These are the results so far.',
    copyCsv: { label: 'Copy as CSV', tip: 'Copy this list to the clipboard as CSV' },
    chart: { label: 'Chart', hide: 'Hide the chart', show: 'Show the chart' },
    noData: 'No data',
  },
  top: {
    empty: 'There are no files in this folder.',
    label: 'Largest files',
    columns: {
      name: 'Name',
      size: 'Size',
      allocated: 'Allocated',
      modified: 'Modified',
      folder: 'Folder',
    },
  },
  types: {
    empty: 'There are no files in this folder.',
    label: 'File types in this folder',
    columns: {
      extension: 'Extension',
      category: 'Category',
      size: 'Size',
      allocated: 'Allocated',
      files: 'Files',
      share: '% of folder',
    },
    noExtension: '(no extension)',
    otherExtensions: 'Other extensions',
  },
  age: {
    label: 'File age in this folder',
    columns: { age: 'Age', size: 'Size', allocated: 'Allocated', files: 'Files' },
    buckets: {
      'last-30-days': 'Last 30 days',
      'months-1-3': '1–3 months',
      'months-3-6': '3–6 months',
      'months-6-12': '6–12 months',
      'years-1-2': '1–2 years',
      'years-2-5': '2–5 years',
      'over-5-years': 'Over 5 years',
      unknown: 'Unknown date',
    },
  },
  search: {
    noCriteria: 'Type a name or choose a filter to search this folder.',
    noMatches: 'Nothing matches.',
    results: 'Search results',
    columns: { name: 'Name', folder: 'Folder', modified: 'Modified' },
    nameLabel: 'Search by name',
    placeholder: 'Search by name (Ctrl+F)',
    minSize: 'Min size',
    type: 'Type',
    typeAll: 'All',
    age: 'Age',
    show: 'Show',
    any: 'Any',
    older: {
      30: 'Older than 30 days',
      91: 'Older than 3 months',
      182: 'Older than 6 months',
      365: 'Older than 1 year',
      730: 'Older than 2 years',
      1826: 'Older than 5 years',
    },
    shows: { all: 'Files and folders', files: 'Files only', folders: 'Folders only' },
    matches: (formatted: string, count: number) =>
      `${formatted} ${plural(count, 'match', 'matches')}`,
    showing: (shown: string, total: string) => `Showing ${shown} of ${total} matches`,
  },
  charts: {
    types: (summary: string) => `Space by file type: ${summary}`,
    typesList: 'File types by size',
    total: 'Total',
    age: (summary: string) => `Space by file age: ${summary}`,
  },
  fmt: {
    bytes: (count: string) => `${count} bytes`,
    oneByte: '1 byte',
    filesRow: (count: number, formatted: string) =>
      plural(count, '[1 file]', `[${formatted} files]`),
    files: (formatted: string) => `${formatted} files`,
  },
} as const
