export type KnownSafety = 'safe' | 'careful' | 'keep'
export type KnownKind = 'folder' | 'file'

/**
 * One well-known space hog. Its text lives in the i18n messages under `known.items.<id>`.
 * `names` mark a folder or file by its name anywhere (and show a badge). `cleanup` also lists it in
 * the Cleanup view. `paths` and `project` are folders that are only this item by where they sit:
 * the tail of the path (`*` is any one folder), or next to a project file, so `bin` is a build
 * folder beside a .csproj and an ordinary folder elsewhere. They get no badge.
 */
const ITEMS = {
  recycleBin: { safety: 'safe', kind: 'folder', names: ['$Recycle.Bin'], cleanup: true },
  winSxS: { safety: 'careful', kind: 'folder', names: ['WinSxS'] },
  windowsOld: { safety: 'careful', kind: 'folder', names: ['Windows.old'], cleanup: true },
  systemVolumeInformation: { safety: 'keep', kind: 'folder', names: ['System Volume Information'] },
  upgradeTemp: {
    safety: 'careful',
    kind: 'folder',
    names: ['$Windows.~BT', '$Windows.~WS'],
    cleanup: true,
  },
  softwareDistribution: { safety: 'careful', kind: 'folder', names: ['SoftwareDistribution'] },
  msoCache: { safety: 'careful', kind: 'folder', names: ['MSOCache'] },
  configMsi: { safety: 'careful', kind: 'folder', names: ['Config.Msi'] },
  driverStore: { safety: 'keep', kind: 'folder', names: ['DriverStore'] },
  windowsApps: { safety: 'keep', kind: 'folder', names: ['WindowsApps'] },
  recovery: { safety: 'keep', kind: 'folder', names: ['Recovery'] },
  minidump: { safety: 'safe', kind: 'folder', names: ['Minidump'], cleanup: true },
  crashDumps: { safety: 'safe', kind: 'folder', names: ['CrashDumps'], cleanup: true },
  nodeModules: { safety: 'safe', kind: 'folder', names: ['node_modules'], cleanup: true },
  gradle: { safety: 'safe', kind: 'folder', names: ['.gradle'], cleanup: true },
  nuget: { safety: 'safe', kind: 'folder', names: ['.nuget'], cleanup: true },
  git: { safety: 'keep', kind: 'folder', names: ['.git'] },
  appData: { safety: 'careful', kind: 'folder', names: ['AppData'] },
  hiberfil: { safety: 'careful', kind: 'file', names: ['hiberfil.sys'] },
  pagefile: { safety: 'keep', kind: 'file', names: ['pagefile.sys'] },
  swapfile: { safety: 'keep', kind: 'file', names: ['swapfile.sys'] },
  memoryDump: { safety: 'safe', kind: 'file', names: ['MEMORY.DMP'] },
  pycache: { safety: 'safe', kind: 'folder', names: ['__pycache__'], cleanup: true },
  userTemp: { safety: 'safe', kind: 'folder', names: [], paths: [String.raw`appdata\local\temp`] },
  windowsTemp: { safety: 'safe', kind: 'folder', names: [], paths: [String.raw`windows\temp`] },
  inetCache: {
    safety: 'safe',
    kind: 'folder',
    names: [],
    paths: [String.raw`appdata\local\microsoft\windows\inetcache`],
  },
  browserCache: {
    safety: 'safe',
    kind: 'folder',
    names: [],
    paths: [
      ...['cache', 'code cache', 'gpucache'].flatMap((folder) =>
        [
          ['google', 'chrome'],
          ['microsoft', 'edge'],
        ].map((browser) => [...browser, 'user data', '*', folder].join('\\')),
      ),
      String.raw`mozilla\firefox\profiles\*\cache2`,
    ],
  },
  npmCache: {
    safety: 'safe',
    kind: 'folder',
    names: [],
    paths: [String.raw`appdata\local\npm-cache`],
  },
  pipCache: {
    safety: 'safe',
    kind: 'folder',
    names: [],
    paths: [String.raw`appdata\local\pip\cache`],
  },
  vscodeCache: {
    safety: 'safe',
    kind: 'folder',
    names: [],
    paths: ['cache', 'cacheddata', 'code cache', 'gpucache'].map((folder) =>
      ['appdata', 'roaming', 'code', folder].join('\\'),
    ),
  },
  d3dCache: {
    safety: 'safe',
    kind: 'folder',
    names: [],
    paths: [String.raw`appdata\local\d3dscache`],
  },
  windowsUpdateDownload: {
    safety: 'careful',
    kind: 'folder',
    names: [],
    paths: [String.raw`windows\softwaredistribution\download`],
  },
  dotnetBuild: {
    safety: 'safe',
    kind: 'folder',
    names: [],
    project: { folders: ['bin', 'obj'], marker: /\.(cs|vb|fs)proj$/i },
  },
  cargoTarget: {
    safety: 'safe',
    kind: 'folder',
    names: [],
    project: { folders: ['target'], marker: /^cargo\.toml$/i },
  },
} as const satisfies Record<
  string,
  {
    safety: KnownSafety
    kind: KnownKind
    names: readonly string[]
    cleanup?: true
    paths?: readonly string[]
    project?: { folders: readonly string[]; marker: RegExp }
  }
>

export type KnownId = keyof typeof ITEMS
export const KNOWN_IDS = Object.keys(ITEMS) as KnownId[]

interface Def {
  safety: KnownSafety
  kind: KnownKind
  names: readonly string[]
  cleanup?: true
  paths?: readonly string[]
  project?: { folders: readonly string[]; marker: RegExp }
}
const DEFS: Record<KnownId, Def> = ITEMS

/** Every name that maps to an item, lower-cased, keyed by kind (Windows names are case-insensitive). */
const BY_NAME = new Map<string, { id: KnownId; safety: KnownSafety }>()
for (const id of KNOWN_IDS) {
  const { safety, kind, names } = DEFS[id]
  for (const name of names) BY_NAME.set(`${kind}:${name.toLowerCase()}`, { id, safety })
}

export interface KnownItem {
  id: KnownId
  safety: KnownSafety
}

/** The well-known item with this exact name, or undefined. Never matches a path or a "[N files]" row. */
export function knownItem(name: string, kind: KnownKind): KnownItem | undefined {
  return BY_NAME.get(`${kind}:${name.toLowerCase()}`)
}

/** Names per id, for the test that every name is unique. */
export const KNOWN_NAMES: readonly string[] = KNOWN_IDS.flatMap((id) => DEFS[id].names)

/** Path rules by the last folder of the path, each as its folders from the top (lower case). */
const BY_LAST_FOLDER = new Map<string, Array<{ id: KnownId; segments: string[] }>>()
for (const id of KNOWN_IDS) {
  for (const path of DEFS[id].paths ?? []) {
    const segments = path.split('\\')
    const last = segments[segments.length - 1] as string
    BY_LAST_FOLDER.set(last, [...(BY_LAST_FOLDER.get(last) ?? []), { id, segments }])
  }
}

/** Project build folders by name: the item and the file that must sit next to the folder. */
const BY_PROJECT_FOLDER = new Map<string, { id: KnownId; marker: RegExp }>()
for (const id of KNOWN_IDS) {
  const project = DEFS[id].project
  for (const folder of project?.folders ?? []) {
    BY_PROJECT_FOLDER.set(folder, { id, marker: project!.marker })
  }
}

/** Whether the path ends in `segments`, where `*` stands for any one folder. */
function endsWith(pathSegments: string[], segments: string[]): boolean {
  const offset = pathSegments.length - segments.length
  return offset >= 0 && segments.every((s, i) => s === '*' || s === pathSegments[offset + i])
}

/**
 * The item a folder is for the Cleanup view, or undefined: a folder that is safe or careful to
 * remove and comes back by itself (a cache, a build folder, a temp folder). `path` and `siblings`
 * are asked for only when the name could fit a rule, because they cost a walk up the tree.
 * `keep` items and plain name marks such as AppData never qualify.
 */
export function cleanupItem(
  name: string,
  path: () => string,
  siblings: () => Iterable<string>,
): KnownItem | undefined {
  const lower = name.toLowerCase()
  const named = knownItem(name, 'folder')
  if (named && DEFS[named.id].cleanup) return named
  const rules = BY_LAST_FOLDER.get(lower)
  if (rules) {
    const segments = path().toLowerCase().split('\\')
    const hit = rules.find((rule) => endsWith(segments, rule.segments))
    if (hit) return { id: hit.id, safety: DEFS[hit.id].safety }
  }
  const project = BY_PROJECT_FOLDER.get(lower)
  if (project) {
    for (const file of siblings()) {
      if (project.marker.test(file)) return { id: project.id, safety: DEFS[project.id].safety }
    }
  }
  return undefined
}

/**
 * Whether the Cleanup tab may delete this item (safe, and not the Recycle Bin, which has its own
 * way to be emptied).
 */
export const isCleanupDeletable = (item: KnownItem): boolean =>
  item.safety === 'safe' && item.id !== 'recycleBin'

/** A rule by path (Temp, caches) keeps the folder and deletes its contents; the rest delete the folder. */
export const deletesContentsOnly = (id: KnownId): boolean => DEFS[id].paths !== undefined
