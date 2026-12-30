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
    collapse: 'Collapse the ribbon (Ctrl+F1)',
    expandRibbon: 'Expand the ribbon (Ctrl+F1)',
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
      cleanup: 'Cleanup',
      changes: 'Changes',
      duplicates: 'Duplicates',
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
    cloudOnly: (n: string) => `${n} files are only in the cloud`,
    linkedOnce: (n: string) => `${n} hardlinked files counted once`,
    uncounted: (size: string) => `${size} in use was not counted`,
    uncountedTip:
      'Windows reports more space in use than the scan found. The usual causes are folders Windows would not let StorageIQ open (such as System Volume Information), space the file system uses for itself, and files that changed during the scan.',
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
    showFiles: (what: string) => `Show ${what} in Top files`,
  },
  top: {
    empty: 'There are no files in this folder.',
    emptyFiltered: 'No file in this folder matches the filter.',
    filtered: (what: string) => `Showing only ${what}`,
    clearFilter: 'Show all files',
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
  duplicates: {
    label: 'Files with identical content',
    intro:
      'Finds files of 1 MB or more with exactly the same content. It reads those files on this PC to compare them (nothing leaves it) and skips files that are only in the cloud. This can take a while.',
    find: 'Find duplicates',
    waitForScan: 'Wait for the scan to finish first.',
    running: 'Looking for duplicates… Files are read one at a time.',
    stop: 'Stop',
    stopped: 'The search was stopped.',
    again: 'Search again',
    none: 'No identical files of 1 MB or more were found in this folder.',
    summary: (groups: string, count: number, wasted: string) =>
      `${groups} ${plural(count, 'group', 'groups')} of identical files. The extra copies take ${wasted}.`,
    limited: (shown: string, total: string) =>
      `Showing the ${shown} that waste the most of ${total}.`,
    group: (count: string, size: string, wasted: string) =>
      `${count} copies of ${size} · ${wasted} wasted`,
    columns: { name: 'Name', folder: 'Folder', modified: 'Modified', action: 'Action' },
    open: 'Open in Explorer',
    openTip: (name: string) => `Show ${name} in Explorer`,
    moreFiles: (n: string, count: number) =>
      `${n} more ${plural(count, 'copy is', 'copies are')} not listed.`,
  },
  changes: {
    label: 'Folders that changed since the last scan',
    columns: { folder: 'Folder', before: 'Before', now: 'Now', change: 'Change' },
    comparedWith: (date: string) => `Compared with the scan of ${date}.`,
    none: 'No folder changed by 1 MB or more since then.',
    first: 'This is the first scan of this place. The next scan will show what changed.',
    unavailable: 'The changes show when a scan has finished.',
    note: 'Only folders of 1 MB or more are compared. Where one folder holds most of a change, only that folder is listed.',
  },
  cleanup: {
    label: 'Known folders you can clean up in this folder',
    columns: {
      item: 'Item',
      what: 'What it is',
      size: 'Size',
      allocated: 'Allocated',
      folder: 'Folder',
      action: 'Action',
    },
    open: 'Open in Explorer',
    openTip: (name: string) => `Show ${name} in Explorer`,
    safeTotal: (size: string) => `Safe to clean up: ${size}`,
    carefulTotal: (size: string) => `Needs care: ${size}`,
    note: 'Only well-known caches, temp and build folders are listed, and they are only a guide. Right-click a row for the Explorer menu, where Delete sends it to the Recycle Bin.',
    empty: 'No well-known cache, temp or build folders found here.',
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
  announce: {
    folderPickerError: 'StorageIQ couldn’t open the folder picker. Please try again.',
    startScanError: 'StorageIQ couldn’t start a scan of that location. Please choose another one.',
    networkPathError:
      'StorageIQ can’t scan network locations. Please choose a drive or a folder on this PC.',
    scanCrash: 'The scan stopped unexpectedly. You can try again.',
    pathCopied: 'Path copied.',
    pathsCopied: (count: string) => `Copied ${count} paths.`,
    gone: 'That item no longer exists. The list was refreshed.',
    busy: 'Windows is still working on earlier actions. Try again in a moment.',
    binMixed: 'Select the Recycle Bin on its own to empty it.',
    tooMany: 'Too many items selected (the limit is 1,000).',
    csvTooLarge: 'Too many rows to copy.',
    rowsCopied: (count: number, formatted: string) =>
      `Copied ${formatted} ${plural(count, 'row', 'rows')}.`,
    skipped: (count: number, formatted: string) =>
      `Skipped ${formatted} ${plural(count, 'row', 'rows')} that cannot be acted on.`,
    created: (name: string) => `Created “${name}”.`,
    opened: 'Opened in Explorer.',
    shellWorking: (count: number, formatted: string) =>
      `Windows is working on ${formatted} ${plural(count, 'item', 'items')}…`,
    exportCut:
      'Excel’s row limit was reached, so the rest of the tree is not in the file. Export to CSV to get every row.',
    exported: (count: number, formatted: string, file: string) =>
      `Exported ${formatted} ${plural(count, 'row', 'rows')} to ${file}.`,
    exportFailed: (detail: string) => `Couldn’t export the tree. ${detail}`,
    actionFailed: 'StorageIQ couldn’t do that.',
    actionFailedWith: (detail: string) => `StorageIQ couldn’t do that: ${detail}`,
  },
  banner: { retry: 'Retry', showInFolder: 'Show in folder', dismiss: 'Dismiss' },
  update: {
    checking: 'Checking for updates…',
    available: (version: string) => `StorageIQ ${version} is available.`,
    downloading: (version: string, percent: number) =>
      `Downloading StorageIQ ${version}… ${percent}%`,
    ready: (version: string) => `StorageIQ ${version} is ready. Restart to update.`,
    readyShort: (version: string) => `StorageIQ ${version} is ready.`,
    upToDate: 'You have the latest version.',
    progressLabel: 'Update download',
    update: 'Update',
    restart: 'Restart to update',
    tryAgain: 'Try again',
    later: 'Later',
    whatsNewIn: (version: string) => `What's new in ${version}`,
  },
  about: {
    title: 'About StorageIQ',
    version: (version: string) => `Version ${version}`,
    engines: (electron: string, chromium: string) => `Electron ${electron}, Chromium ${chromium}`,
    tagline: 'Shows where your disk space went. Free and open source under the MIT license.',
    checkForUpdates: 'Check for updates',
    whatsNew: "What's new",
    repository: 'GitHub repository',
    license: 'MIT license',
    notices: 'Third-party notices',
    noticesMissing: 'The notices file was not found.',
  },
  whatsNew: {
    title: "What's new",
    loading: 'Loading…',
    version: (version: string, date: string | null) =>
      `Version ${version}${date === null ? '' : ` (${date})`}`,
    onReleasePage: 'Release notes are on the release page.',
    noneBundled: 'No release notes are bundled with this version.',
    viewReleasePage: 'View release page',
  },
  launch: {
    title: 'Scan another folder?',
    keep: 'Keep current scan',
    scan: (leaf: string) => `Scan ${leaf}`,
    aFolder: 'a folder',
    body: (current: string, pending: string) =>
      `StorageIQ is still scanning ${current}. Stop it and scan ${pending} instead?`,
  },
  dialog: { close: 'Close' },
  fmt: {
    bytes: (count: string) => `${count} bytes`,
    oneByte: '1 byte',
    filesRow: (count: number, formatted: string) =>
      plural(count, '[1 file]', `[${formatted} files]`),
    files: (formatted: string) => `${formatted} files`,
  },
  options: {
    view: 'View',
    application: 'Application',
    tooltips: {
      label: 'Tooltips',
      tip: 'Choose which hints appear when you point at something',
      commands: 'Hints on buttons and commands',
      names: 'Full name when it is cut off',
      details: 'Details of a folder, file or block',
    },
    userInterface: {
      label: 'User Interface',
      menuLabel: 'User interface',
      tip: 'Choose the theme and how much room rows and buttons take',
      theme: 'Theme',
      themeSystem: 'Use Windows setting',
      themeLight: 'Light',
      themeDark: 'Dark',
      density: 'Density',
      compact: 'Compact',
      normal: 'Normal',
      touch: 'Touch',
    },
    language: {
      label: 'Language',
      menuLabel: 'Language',
      tip: 'Choose the language of StorageIQ',
      system: 'Use Windows language',
    },
    saveFailed: 'StorageIQ could not save that setting. Your settings are unchanged.',
    unavailable: 'Available in the installed app',
    readFailed: 'Could not read this setting',
    changeFailed: 'Windows did not allow that change. Your settings are unchanged.',
    menu: {
      label: 'Show StorageIQ in Explorer’s context menu',
      note: 'Adds “Scan with StorageIQ”',
      tip: 'Adds “Scan with StorageIQ” when you right-click a folder, a drive or the empty space in a folder',
    },
    admin: {
      label: 'Always start StorageIQ as administrator',
      note: 'Windows asks at each start',
      noteOn: 'Explorer commands as admin',
      tip: 'Windows asks for approval each time StorageIQ starts. While it runs as administrator, Explorer menu commands run as administrator too: Delete asks for no permission, and Open runs a program as administrator.',
      lockedNote: 'Set for all users by your administrator',
    },
    auto: {
      label: 'Check for updates automatically',
      note: 'Off: checks only on request',
      tip: 'Look for a new StorageIQ on GitHub shortly after start and every few hours',
    },
  },
  main: {
    chooseFolder: 'Choose a folder',
    exportCsvTitle: 'Export to CSV',
    exportExcelTitle: 'Export to Excel',
    csvFilter: 'CSV file',
    excelFilter: 'Excel workbook',
    exportRunning: 'An export is already running.',
    notInScan: 'That item is not part of the current scan.',
    scanRunning: 'Wait for the scan to finish, then try again.',
    launchInvalid: 'That path is too long or not a valid location.',
    launchNetwork: 'StorageIQ scans local folders and drives. Network paths are not supported.',
    launchRelative: 'Choose a full path such as C:\\Folder.',
    launchNotFound: 'That folder could not be found.',
    optionsUnavailable: 'Available in the installed app',
    optionsChangeRefused: 'Windows did not allow that change. Your settings are unchanged.',
    updatesUnavailable: 'Updates are available in the installed app.',
    checkError: 'Could not check for updates. Check your connection and try again.',
    downloadError: 'Could not download the update. Try again.',
    crashTitle: 'StorageIQ stopped unexpectedly',
    crashReload:
      'StorageIQ ran into a problem and will reload its window. Any scan in progress was stopped.',
    crashQuit: 'StorageIQ ran into the same problem again and will close. Please open it again.',
    startFailedTitle: 'StorageIQ could not start',
    startFailed: (detail: string) =>
      `StorageIQ could not load its window and will close.\n\n${detail}`,
    explorerVerb: 'Scan with StorageIQ',
    clipboardUnavailable: 'The clipboard is in use by another program. Try again in a moment.',
  },
  export: {
    tree: {
      path: 'Path',
      name: 'Name',
      type: 'Type',
      extension: 'Extension',
      sizeBytes: 'Size (bytes)',
      allocatedBytes: 'Allocated (bytes)',
      files: 'Files',
      folders: 'Folders',
      modifiedUtc: 'Modified (UTC)',
      percentOfParent: '% of parent',
    },
    topFiles: { name: 'Name', folder: 'Folder', modifiedUtc: 'Modified (UTC)' },
    types: { extension: 'Extension', category: 'Category' },
    age: { age: 'Age' },
    sheets: { tree: 'Tree', topFiles: 'Top files', types: 'Types', age: 'Age' },
    fileBusy: 'The file is open in another program, or StorageIQ is not allowed to write there.',
    noSpace: 'There is not enough free space to save the file.',
  },
  known: {
    safety: { safe: 'Safe to clean up', careful: 'Be careful', keep: 'Do not delete by hand' },
    items: {
      recycleBin: {
        what: 'Where Windows keeps files you deleted until you empty the Recycle Bin.',
        advice: 'Empty the Recycle Bin to free this space.',
      },
      winSxS: {
        what: "Windows' component store: the files Windows needs to update, repair and roll back itself.",
        advice:
          'Do not delete it by hand. Use Disk Cleanup, or DISM /Online /Cleanup-Image /StartComponentCleanup, to shrink it safely.',
      },
      windowsOld: {
        what: 'The previous Windows installation, kept after an upgrade so you can go back.',
        advice:
          'Safe to remove once you will not go back. Remove it with Disk Cleanup (Previous Windows installation), not with Delete.',
      },
      systemVolumeInformation: {
        what: 'Restore points and other system data that Windows keeps on each drive.',
        advice:
          'Do not delete it. Reduce the space restore points use in the System Protection settings.',
      },
      upgradeTemp: {
        what: 'Temporary files left by a Windows upgrade.',
        advice: 'Disk Cleanup can remove them. Leave them while an upgrade is running.',
      },
      softwareDistribution: {
        what: 'Windows updates that were downloaded.',
        advice:
          'Disk Cleanup (Windows Update Cleanup) removes the old ones. Leave the folder while an update is installing.',
      },
      msoCache: {
        what: 'Install files of an older Microsoft Office, used to repair it.',
        advice:
          'Removing it can stop Office from repairing itself. Leave it unless you need the space.',
      },
      configMsi: {
        what: 'Temporary files of the Windows Installer, left behind by installs that did not finish.',
        advice: 'Let Windows manage it. Do not delete it while something is installing.',
      },
      driverStore: {
        what: 'The driver packages that Windows keeps for your hardware.',
        advice:
          'Do not delete it. Unused drivers can be removed with Disk Cleanup (Device driver packages).',
      },
      windowsApps: {
        what: 'The files of apps installed from the Microsoft Store.',
        advice: 'Do not delete it by hand. Uninstall the apps in Settings instead.',
      },
      recovery: {
        what: 'The Windows recovery tools and the reset image.',
        advice: 'Do not delete it. Windows may then be unable to reset or repair itself.',
      },
      minidump: {
        what: 'Small crash reports that Windows wrote after a blue-screen crash.',
        advice: 'Safe to delete if you are not investigating a crash.',
      },
      crashDumps: {
        what: 'Crash reports that apps wrote when they stopped working.',
        advice: 'Safe to delete.',
      },
      nodeModules: {
        what: 'The libraries a JavaScript project downloaded.',
        advice:
          'Safe to delete. npm install brings it back, and the project will not run until you do.',
      },
      gradle: {
        what: 'The cache of the Gradle build tool.',
        advice: 'Safe to delete. It is downloaded again the next time you build.',
      },
      nuget: {
        what: 'Packages downloaded for .NET projects.',
        advice: 'Safe to delete. They are downloaded again when needed.',
      },
      git: {
        what: 'The history of a Git project.',
        advice: 'Do not delete it. You would lose the project’s history and versions.',
      },
      appData: {
        what: 'Settings, caches and data of your apps for this Windows user.',
        advice:
          'Do not delete it as a whole. Look inside for large caches and clear them from the app.',
      },
      hiberfil: {
        what: 'The file Windows uses for hibernation and Fast Startup.',
        advice:
          'To remove it, turn hibernation off (powercfg /h off in an administrator window). Do not delete it by hand.',
      },
      pagefile: {
        what: 'Virtual memory: Windows uses it when RAM runs low.',
        advice: 'Do not delete it. Change its size in System, Advanced, Performance settings.',
      },
      swapfile: {
        what: 'Virtual memory for Microsoft Store apps.',
        advice: 'Do not delete it. Windows manages it together with the paging file.',
      },
      memoryDump: {
        what: 'A copy of memory that Windows saved when it crashed.',
        advice: 'Safe to delete if you are not investigating a crash.',
      },
      pycache: {
        what: 'Compiled copies of Python files, kept so they start faster.',
        advice: 'Safe to delete. Python makes them again the next time it runs the code.',
      },
      userTemp: {
        what: 'Temporary files that programs leave behind in your user profile.',
        advice:
          'Safe to delete when no program is running. Windows skips the files that are still in use.',
      },
      windowsTemp: {
        what: "Windows' own temporary files, such as leftovers from installers and updates.",
        advice: 'Safe to delete. It needs administrator rights, and files in use are skipped.',
      },
      inetCache: {
        what: 'Web pages and images that Windows and Internet Explorer components saved for later.',
        advice: 'Safe to delete. Pages load again, a little slower the first time.',
      },
      browserCache: {
        what: 'Pages, images and scripts that a browser saved so sites load faster.',
        advice:
          'Safe to delete with the browser closed. Better still, clear it from the browser settings. Sites load slower once.',
      },
      npmCache: {
        what: 'Packages that npm downloaded before, kept to avoid downloading them again.',
        advice:
          'Safe to delete, or run npm cache clean --force. npm downloads them again when needed.',
      },
      pipCache: {
        what: 'Packages that pip downloaded before, kept to avoid downloading them again.',
        advice: 'Safe to delete, or run pip cache purge. pip downloads them again when needed.',
      },
      vscodeCache: {
        what: 'Cached data of Visual Studio Code.',
        advice: 'Safe to delete with VS Code closed. It builds the cache again.',
      },
      d3dCache: {
        what: 'Compiled graphics shaders that games and apps saved to start faster.',
        advice: 'Safe to delete. Games may take a little longer to load the first time.',
      },
      windowsUpdateDownload: {
        what: 'Update files that Windows downloaded and has already installed or will install.',
        advice:
          'Be careful: stop the Windows Update service first, or use Disk Cleanup (Windows Update Cleanup) instead of deleting by hand.',
      },
      dotnetBuild: {
        what: 'The output of building a .NET project, next to its project file.',
        advice: 'Safe to delete. Building the project makes it again.',
      },
      cargoTarget: {
        what: 'The output of building a Rust project, next to its Cargo.toml.',
        advice: 'Safe to delete, or run cargo clean. Building the project makes it again.',
      },
    },
  },
} as const
