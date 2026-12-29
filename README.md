# <img src="docs/assets/logo.svg" alt="" width="64" height="64" align="absmiddle"> StorageIQ

A free, open-source disk space analyzer for Windows. StorageIQ shows where your disk space went, and explains it in plain words. It scans a drive or folder and shows which folders and files use the most space, so you can decide what to clean up.

> **Status:** 1.5.0. A new owl logo and a gold accent colour. Changes and Duplicates tabs show what grew since the last scan and which files are identical copies. Click a file type or an age to open Top files narrowed to it. A Cleanup tab lists the well-known cache, temp and build folders with how careful to be. Marks well-known space hogs such as WinSxS and hiberfil.sys with a hint on what they are, and adds a Tooltips menu, a collapsible ribbon, language (English, Vietnamese), theme and density settings, and Recent scans. The app has an analyzer workspace with a column tree, a file-type treemap and the Windows Explorer context menu. Side views list Top files, Types and Age, with charts and CSV/Excel export. A Search tab filters by name, size, type and age, and selected files and folders can be deleted to the Recycle Bin. See the [roadmap](docs/ROADMAP.md).

## Requirements

- Windows 10 (1809 or later) or Windows 11, x64
- Node.js 22 or later (for development)

## Development

```bash
npm install
npm run dev          # start the app with hot reload
npm test             # unit tests (Vitest)
npm run test:e2e     # build, then run Electron end-to-end tests (Playwright)
npm run typecheck
npm run lint
npm run format:check
npm run build        # production build into out/
npm run dist         # build the Windows installer into release/<version>/
npm run test:packaged # run the packaged app's self-test (after npm run dist)
npm run tokens       # regenerate design/tokens.css from design/tokens.json
npm run test:perf    # 1M-file tree-store limits
npm run metrics      # print report-only metrics (bundle, installer, RAM, scan time)
```

Notes:

- If `npm run dev` or the app crashes immediately as plain Node, your shell has `ELECTRON_RUN_AS_NODE` set. Remove it (PowerShell: `Remove-Item Env:ELECTRON_RUN_AS_NODE`).
- `npm run test:e2e` opens a real window, so it needs an interactive desktop session (it is not headless).
- Run the unit tests from PowerShell or cmd, not Git Bash.

Installers are currently unsigned, so Windows SmartScreen will warn on first run. An all-users (per-machine) install shows a Windows administrator (UAC) prompt, also when an update installs at quit.

## Deleting

Select rows in the tree and press **Delete** to send them to the Recycle Bin, or **Shift+Delete** to delete them permanently, as in File Explorer (the ribbon's **Delete** button on the Home tab does the same, and its arrow offers **Delete permanently**). Windows shows its own confirmation and progress. Selecting a drive's `$RECYCLE.BIN` folder (or your own folder in it) and pressing Delete empties that Recycle Bin instead of deleting its items one by one.

## Windows integration (Options tab)

The installed app has an **Options** tab where two Windows switches share the tab with the View group (below). Both switches show what Windows has set (they are read from the registry each time the tab opens, and StorageIQ keeps no copy). They are disabled in `npm run dev`, so a development run never writes to the registry.

- **Show StorageIQ in Explorer's context menu** adds “Scan with StorageIQ” when you right-click a folder, a drive or the empty space inside a folder. It writes three per-user keys under `HKEY_CURRENT_USER\Software\Classes` (no administrator approval needed) and starts the app with `--scan <folder>`; if StorageIQ is already open it comes forward and scans that folder, and if a scan is running it asks first. On Windows 11 the entry sits under **Show more options** (or Shift+F10): per-user registry entries do not appear in the new top-level menu, which needs a packaged shell extension (not built yet).
- **Always start StorageIQ as administrator** sets Windows' own “Run this program as an administrator” compatibility flag for StorageIQ (the same setting as the exe's Properties, Compatibility tab), so protected folders such as the Windows folder and other users' profiles can be read. Windows asks for approval each time StorageIQ starts. While StorageIQ runs as administrator, the commands in its Explorer right-click menu run as administrator too: Delete gets no permission prompt, and Open on a program runs it as administrator. The change takes effect the next time it starts. The scanner itself never asks for elevation, and nothing in StorageIQ elevates itself. If an administrator or a policy sets the flag for all users, the box is checked and disabled.

With **Always start StorageIQ as administrator** on, every launch of StorageIQ through the shell is elevated, Explorer's “Scan with StorageIQ” included: each click shows a Windows approval prompt, and then the scan starts in the open window (both copies are elevated, so Windows delivers the request). If StorageIQ was elevated some other way while the switch is off (for example right-click, Run as administrator), or you decline the prompt, a click on “Scan with StorageIQ” does nothing: Windows does not let a normal program send messages to an elevated window (Chromium's single-instance hand-off is blocked), and the second copy exits silently. Also, Windows does not let a non-elevated Explorer drop files onto an elevated window (StorageIQ accepts no dropped files today, so nothing is lost yet). Approve a StorageIQ approval prompt only for a launch you started yourself: an elevated program accepts the same extra Chromium command-line switches as a normal one, so a shortcut someone else made could carry switches that you would then be approving with administrator rights. Uninstalling removes both settings for the current user.

## Language and appearance (Options tab)

The **View** group chooses the language (English or Tiếng Việt, or follow Windows), the theme (follow Windows, Light or Dark), the density (Compact, Normal or Touch) and which hover tips are shown (the **Tooltips** menu: hints on buttons and commands, the full name of a cut-off name, and the details of a folder, file or treemap block). The arrow at the right end of the tab row collapses the ribbon to its tabs (Ctrl+F1); a tab opens it again over the content. Choices are saved in `settings.json` in StorageIQ's user data folder and apply at once.

To add a language, copy `src/shared/i18n/en.ts` to a new file (for example `fr.ts`), translate every value (a function entry keeps its arguments), type the export as `Messages` like `vi.ts`, and add one entry to `LANGUAGES` in `src/shared/i18n/index.ts`. The compiler rejects a missing or extra key, and `npm test` checks that nothing is empty.

## Architecture

- `src/main`: Electron main process (window, security policy, IPC handlers, drive and volume details through koffi, the Explorer context menu through COM, Windows shell icons on a worker thread, auto-update)
- `src/worker`: the scanner utilityProcess (parallel directory walk, columnar tree store, tree pages, file-type categories, treemap layout, folder refresh)
- `src/preload`: the only bridge to the renderer (`window.storageiq`)
- `src/renderer`: React UI (Tailwind, Zustand, Fluent UI System Icons): ribbon, column tree, treemap with legend, status bar
- `src/shared`: types shared by every process, including the IPC contract
- `design`: design tokens (`tokens.json` → `tokens.css`), component specs and the contrast report

The installed app lists the licences of the open-source packages it ships in `THIRD_PARTY_NOTICES.txt` (next to the program; generated at build time by `scripts/build-notices.cjs`, also `npm run notices`).

Security baseline: context isolation, sandboxed renderer, no Node integration, strict CSP, blocked navigation and pop-ups, a sender check and argument validation on every IPC call, and shell actions only on paths from the current scan. Read [docs/ROADMAP.md](docs/ROADMAP.md) for the architecture decisions and [docs/RELEASING.md](docs/RELEASING.md) for releases and updates.

## Code signing policy

Code signing for StorageIQ is being set up through the SignPath Foundation's open-source programme, and the installers are not signed yet. Once approved: Free code signing provided by [SignPath.io](https://signpath.io), certificate by [SignPath Foundation](https://signpath.org).

- **Team roles.** Committers and reviewers: [hoaiphongle0505](https://github.com/hoaiphongle0505). Approvers: [hoaiphongle0505](https://github.com/hoaiphongle0505).
- **Privacy.** StorageIQ will not transfer any information to other networked systems unless specifically requested by the user or the person installing or operating it. The one automatic connection is the check for a new version on GitHub; turn it off with **Options → Check for updates automatically**. Read the [privacy policy](PRIVACY.md).

## Credits

Icons: Windows’ own shell icons, drawn by Windows at runtime and never redistributed; Fluent UI System Icons by Microsoft (MIT).

## License

[MIT](LICENSE)
