# Known space hogs: plain-language explanations (1.3.0) — design

Status: approved 2026-12-07 (owner: "ok viết spec rồi làm đi"). Roadmap v2 Phase 4 promised this; it was never built.

## Goal

A person who sees `WinSxS` or `hiberfil.sys` at the top of the tree learns what it is and whether cleaning it up is safe, without leaving the app. Read-only: no delete action, no AI.

## Decisions

1. **A fixed dictionary, matched by name.** `src/shared/known-items.ts` maps a lower-case name and a kind (`folder` or `file`) to an id and a safety level. Only distinctive names are listed (about 25, fewer than the roadmap's "about 30"; each needs wording that is correct). Ambiguous names (`Temp`, `Downloads`, `Cache`) are left out: a tree row carries no full path, so `C:\Windows\Temp` cannot be told from a folder of the user's own called `Temp`. The scan root row (its name is a path) never matches.
2. **Three levels, each with a colour and a glyph** so colour is never the only cue: `safe` (green, ✓) safe to clean up; `careful` (amber, !) clean up only the way the advice says; `keep` (red, ×) do not delete by hand.
3. **Where it shows.** A small badge before the name in the folder tree, Top files and Search. The badge carries the full text as its tip (what it is, advice) and an accessible name with the level. In the tree the row's details tip also gets the same lines. Both follow the existing Tooltips switch "Details of a folder, file or block"; the badge itself always shows. No new setting.
4. **Text.** `t.known.safety.*` (level labels) and `t.known.items.<id>.{what, advice}` in `en.ts` and `vi.ts`. A test checks that every dictionary id has text in both languages and that names are unique.

## Out of scope

Names that need a path, per-user folders (`%LOCALAPPDATA%\Temp`), any delete or clean-up button, a settings switch, the Treemap.

## Risks

Name-only matching can label a user's own folder called `Recovery` or `AppData`. The wording stays about the Windows meaning ("The Windows recovery..."), and the badge is a hint, not an action. Advice such as `DISM` or `powercfg` is quoted from Microsoft's documented behaviour; the owner should re-read the Vietnamese text.
