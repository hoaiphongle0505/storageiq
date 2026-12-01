# Microsoft Store (MSIX) build — design

Status: approved 2026-11-30. Target: StorageIQ 1.3.0 (the Store build is the same code as the GitHub build).

## Goal

Ship StorageIQ through the Microsoft Store as an MSIX package signed by Microsoft, while the signed-by-nobody NSIS installer stays on GitHub Releases with its auto-update.

## Decisions

1. **One code base, detected at run time.** Electron sets `process.windowsStore` to true when the app runs inside an MSIX package. No build flag, no second bundle.
2. **In the Store build:**
   - `electron-updater` never runs (the Store updates the app; Store policy forbids self-update). The updater is created as today but reports the existing `unavailable` state, and nothing schedules a check.
   - Options hides "Check for updates automatically", the Explorer menu entry and run-as-admin. MSIX redirects HKCU writes into a private hive, so Explorer would never see the verbs, and the AppCompatFlags layer does not apply.
   - About hides **Check for updates** and the update block. What's new and the links stay.
   - `AppInfo` gains `store: boolean` (set from `process.windowsStore === true`); the renderer reads it. Hiding, not disabling: a disabled control that can never work is noise.
3. **Packaging.** A second electron-builder config, `electron-builder.store.yml`, reuses the main config and sets the `appx` target (x64). `npm run dist:store` builds it. Manifest values:
   - `identityName`, `publisher`, `publisherDisplayName`: placeholders in one file until the owner has a Partner Center account (the owner has none yet). The package can be built and sideloaded with them but not submitted.
   - Capability `runFullTrust` (Win32 app that scans drives).
   - Languages `en-US`, `vi-VN`.
   - Tiles and Store logo generated from `build/icon.svg` into `build/appx/`.
   - electron-builder maps `1.3.0` to `1.3.0.0` (the Store reserves the fourth part).
4. **Not in CI, not in GitHub Releases.** An unsigned MSIX cannot be installed by users and the Store re-signs on submission. The owner builds locally and uploads to Partner Center. Steps go into `docs/RELEASING.md`, plus a short "Store listing" checklist (privacy URL = PRIVACY.md on GitHub, age rating, category Utilities).
5. **Tests.**
   - Unit: `process.windowsStore` true means no update check is scheduled and `AppInfo.store` is true; the renderer hides the three controls and the About check button when `store` is true, and shows them otherwise.
   - A script check that `dist:store` output contains one `.appx` and its manifest has the expected identity, capability and languages (no install needed).
   - Owner, on a real machine: sideload with a self-signed certificate, run the Windows App Certification Kit, then submit.

## Out of scope

- A CI job or an automatic Store upload.
- Replacing the NSIS installer.
- Store-only features (in-app purchases, Store ratings prompt).
- Translating the Store listing text (the owner writes it in Partner Center).

## Risks

- Store review can reject `runFullTrust` or the app description; known only on submission.
- The placeholder identity must be replaced before any submission; a package built with it is rejected by the Store.
- Settings and scan behavior inside MSIX (file access, `userData` path) are not tested here; the owner's sideload check covers it.
