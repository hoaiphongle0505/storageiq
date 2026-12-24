// Compares the two ways to scan a whole NTFS drive: the file table (needs administrator rights)
// and the directory walk. Prints time, totals and the folders where they differ.
//
//   node scripts/compare-mft.mjs C:\ [--mft-only]
//
// Run it from an elevated terminal. `--mft-only` skips the walk (a minute or less) and prints only
// what the file table found: a first, cheap check that reading the table works at all. Without it
// the walk runs too (about as long as a normal scan of the drive).
//
// It builds the real scanner modules (the same sources the app bundles) into
// node_modules/.cache/storageiq-compare-mft, so it checks the code that ships. Differences are
// expected only where the two scans saw different moments (files created or deleted during the
// run), where the walk could not list a folder, and for names kept only in extension records
// (a file with dozens of hard links). Anything else is a bug: run the walk twice to see the noise
// floor, and report what differs.
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import { Worker } from 'node:worker_threads'
import { build } from 'vite'

const require = createRequire(import.meta.url)
const args = process.argv.slice(2)
const drive = args.find((a) => !a.startsWith('--'))
const mftOnly = args.includes('--mft-only')
if (drive === undefined || !/^[A-Za-z]:[\\/]?$/.test(drive)) {
  console.error('usage: node scripts/compare-mft.mjs <drive root, e.g. C:\\> [--mft-only]')
  process.exit(2)
}
const root = `${drive[0].toUpperCase()}:\\`

const out = path.resolve('node_modules', '.cache', 'storageiq-compare-mft')
const sources = {
  'walker.js': 'src/worker/scanner/walker-worker.ts',
  'mft.js': 'src/worker/scanner/mft/mft-worker.ts',
  'walker-pool.js': 'src/worker/scanner/walker-pool.ts',
  'mft-walk.js': 'src/worker/scanner/mft/mft-walk.ts',
  'tree-store.js': 'src/worker/scanner/tree-store.ts',
}
for (const [file, entry] of Object.entries(sources)) {
  await build({
    configFile: false,
    logLevel: 'silent',
    resolve: { alias: { '@shared': path.resolve('src/shared') } },
    build: {
      ssr: path.resolve(entry),
      outDir: out,
      emptyOutDir: false,
      minify: false,
      rolldownOptions: { output: { format: 'cjs', entryFileNames: file } },
    },
  })
}
const { TreeStore } = require(path.join(out, 'tree-store.js'))
const { createMftWalker } = require(path.join(out, 'mft-walk.js'))
const { createWalkerPool, defaultWalkerCount } = require(path.join(out, 'walker-pool.js'))

const CLUSTER_BYTES = 4096 // sizes are logical; the allocated column does not matter here
const never = new AbortController().signal
const mb = (bytes) => `${(bytes / 1024 / 1024).toFixed(1)} MB`
const seconds = (ms) => `${(ms / 1000).toFixed(1)} s`

async function scanMft() {
  const tree = new TreeStore(root, CLUSTER_BYTES)
  const walkMft = createMftWalker({
    createPort: (letter, abortFlag) =>
      new Worker(path.join(out, 'mft.js'), { workerData: { drive: letter, abortFlag } }),
    onStats: (s) =>
      console.log(
        `file table read: ${s.names.toLocaleString()} names, ${s.orphans.toLocaleString()} orphans, ` +
          `${s.rejected.toLocaleString()} unreadable records`,
      ),
  })
  const started = performance.now()
  try {
    await walkMft(root, 0, tree, never)
  } catch (error) {
    console.error(`File table not used (${error.reason ?? 'error'}): ${error.message}`)
    if (error.reason === 'denied') console.error('Run this from an elevated terminal.')
    process.exit(1)
  }
  return { tree, ms: performance.now() - started }
}

async function scanWalk() {
  const tree = new TreeStore(root, CLUSTER_BYTES)
  const pool = createWalkerPool({
    walkers: defaultWalkerCount(),
    createPort: (index, abortFlag) =>
      new Worker(path.join(out, 'walker.js'), { workerData: { abortFlag, index } }),
  })
  const started = performance.now()
  await pool.walk(root, 0, tree, never)
  return { tree, ms: performance.now() - started }
}

/** Folder path (lower case) to what its direct children add up to. */
function folders(tree) {
  const map = new Map()
  for (let i = 0; i < tree.folderLength; i += 1) {
    map.set(tree.folderPath(i).toLowerCase(), {
      files: tree.directFiles(i),
      bytes: tree.directSize(i),
      children: tree.folderChildCount(i),
    })
  }
  return map
}

const describeTree = (label, { tree, ms }) => {
  const t = tree.totals()
  console.log(
    `${label}: ${seconds(ms)}  ${t.files.toLocaleString()} files  ${t.folders.toLocaleString()} folders  ${mb(t.bytes)}  ${tree.errorCount} unreadable`,
  )
}

console.log(`Scanning ${root} (${os.cpus().length} cores)`)
const fast = await scanMft()
describeTree('file table', fast)
if (mftOnly) process.exit(0)

const slow = await scanWalk()
describeTree('walk      ', slow)

const a = folders(fast.tree)
const b = folders(slow.tree)
const onlyTable = [...a.keys()].filter((key) => !b.has(key))
const onlyWalk = [...b.keys()].filter((key) => !a.has(key))
const differing = []
for (const [key, x] of a) {
  const y = b.get(key)
  if (y !== undefined && (x.files !== y.files || x.bytes !== y.bytes)) {
    differing.push({ key, dFiles: x.files - y.files, dBytes: x.bytes - y.bytes })
  }
}
differing.sort(
  (p, q) => Math.abs(q.dBytes) + Math.abs(q.dFiles) - Math.abs(p.dBytes) - Math.abs(p.dFiles),
)
console.log(`\nFolders only in the file table: ${onlyTable.length}`)
for (const key of onlyTable.slice(0, 15)) console.log(`  ${key}`)
console.log(`Folders only in the walk: ${onlyWalk.length}`)
for (const key of onlyWalk.slice(0, 15)) console.log(`  ${key}`)
console.log(`Folders whose direct files differ: ${differing.length} (table minus walk)`)
for (const d of differing.slice(0, 25)) {
  console.log(
    `  ${d.dFiles >= 0 ? '+' : ''}${d.dFiles} files  ${d.dBytes >= 0 ? '+' : ''}${mb(d.dBytes)}  ${d.key}`,
  )
}
console.log(
  `\nspeed-up: ${(slow.ms / fast.ms).toFixed(1)}x. ` +
    'Compare the totals above; only moments-apart changes and folders the walk could not read should differ.',
)
