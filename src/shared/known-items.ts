export type KnownSafety = 'safe' | 'careful' | 'keep'
export type KnownKind = 'folder' | 'file'

/** One well-known space hog. Its text lives in the i18n messages under `known.items.<id>`. */
const ITEMS = {
  recycleBin: { safety: 'safe', kind: 'folder', names: ['$Recycle.Bin'] },
  winSxS: { safety: 'careful', kind: 'folder', names: ['WinSxS'] },
  windowsOld: { safety: 'careful', kind: 'folder', names: ['Windows.old'] },
  systemVolumeInformation: { safety: 'keep', kind: 'folder', names: ['System Volume Information'] },
  upgradeTemp: { safety: 'careful', kind: 'folder', names: ['$Windows.~BT', '$Windows.~WS'] },
  softwareDistribution: { safety: 'careful', kind: 'folder', names: ['SoftwareDistribution'] },
  msoCache: { safety: 'careful', kind: 'folder', names: ['MSOCache'] },
  configMsi: { safety: 'careful', kind: 'folder', names: ['Config.Msi'] },
  driverStore: { safety: 'keep', kind: 'folder', names: ['DriverStore'] },
  windowsApps: { safety: 'keep', kind: 'folder', names: ['WindowsApps'] },
  recovery: { safety: 'keep', kind: 'folder', names: ['Recovery'] },
  minidump: { safety: 'safe', kind: 'folder', names: ['Minidump'] },
  crashDumps: { safety: 'safe', kind: 'folder', names: ['CrashDumps'] },
  nodeModules: { safety: 'safe', kind: 'folder', names: ['node_modules'] },
  gradle: { safety: 'safe', kind: 'folder', names: ['.gradle'] },
  nuget: { safety: 'safe', kind: 'folder', names: ['.nuget'] },
  git: { safety: 'keep', kind: 'folder', names: ['.git'] },
  appData: { safety: 'careful', kind: 'folder', names: ['AppData'] },
  hiberfil: { safety: 'careful', kind: 'file', names: ['hiberfil.sys'] },
  pagefile: { safety: 'keep', kind: 'file', names: ['pagefile.sys'] },
  swapfile: { safety: 'keep', kind: 'file', names: ['swapfile.sys'] },
  memoryDump: { safety: 'safe', kind: 'file', names: ['MEMORY.DMP'] },
} as const satisfies Record<
  string,
  { safety: KnownSafety; kind: KnownKind; names: readonly string[] }
>

export type KnownId = keyof typeof ITEMS
export const KNOWN_IDS = Object.keys(ITEMS) as KnownId[]

/** Every name that maps to an item, lower-cased, keyed by kind (Windows names are case-insensitive). */
const BY_NAME = new Map<string, { id: KnownId; safety: KnownSafety }>()
for (const id of KNOWN_IDS) {
  const { safety, kind, names } = ITEMS[id]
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
export const KNOWN_NAMES: readonly string[] = KNOWN_IDS.flatMap((id) => ITEMS[id].names)
