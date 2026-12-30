# Changelog

All notable changes to StorageIQ are listed here, newest first. The format follows Keep a Changelog and the versions follow Semantic Versioning.

## [Unreleased]

### Changed

- When you scan a whole drive, the status bar now says how much of the space Windows reports in use the scan did not count (for example folders Windows would not let StorageIQ open). It stays quiet when the gap is under 1% of the drive.
- Files that are only in the cloud (OneDrive Files On-Demand) keep their Size but no longer add to Allocated, because they take no space on this PC. The status bar says how many there are.
- Hardlinks inside `C:\Windows\WinSxS` are counted once. Before, every link to the same data added its full size, so WinSxS looked larger than it is (on one PC, about 23,000 of 153,000 files and 1.7 GB of 24.6 GB). A link counted this way is still listed, with 0 bytes, and the status bar says how many there are.

## [1.5.0] - 2026-12-29

### Added

- A Duplicates tab that finds files of 1 MB or more with exactly the same content below the folder you are looking at, with the most wasted space first and the copies of each group listed oldest first. It is the one place StorageIQ reads file contents: it starts only when you press **Find duplicates**, never during a scan, has a **Stop** button, reads on this PC only, and never opens a file that is only in the cloud (OneDrive and other placeholders), offline, or a link. Files are told apart by size, then by their first 64 KB, then by a SHA-256 of the whole file, so two files are listed together only when their whole content matches. The tab only lists: a row opens in Explorer, and right-click gives Explorer's own menu.
- A Changes tab that lists the folders that grew or shrank since the last scan of the same place, biggest change first, with their size before and now. When one folder holds most of a change, only that folder is listed, not every folder above it. After each finished scan StorageIQ keeps the names and sizes of the biggest folders (1 MB or more, at most 20,000) of that place in `history` inside its user data folder, one small file per scanned place; delete that folder to forget them. Only the last scan of each place is kept.
- Click an extension in the Types tab or an age in the Age tab to open Top files narrowed to those files (for example only the `.vhdx` files, or only files not touched for over two years). A line above the list says what it shows and has a button to show all files again.

### Changed

- A new logo and a new colour. The logo is an owl on a perch whose eyes are two disk platters, in black, cream and gold, with its own simpler drawings for the 16, 20 and 24 pixel icons. The app's accent colour is now gold (a darker gold for text and buttons on light surfaces, bright gold in the dark theme), and the dark theme is a warm near-black instead of blue-grey.

### Fixed

- Top files no longer keeps a file selected after it has left the list (the scan moved on or the Mode changed), so a menu or copy action cannot act on a row you cannot see.
- Copying paths or a list as CSV now checks that the text reached the clipboard. Before, StorageIQ said "Copied" even when another program was holding the clipboard and nothing was written; it now tries a few times and then shows an error.

## [1.4.0] - 2026-12-22

### Added

- A Cleanup tab beside Age and Search that lists the well-known cache, temp and build folders below the folder you are looking at (the user Temp and Windows Temp folders, browser, npm, pip and VS Code caches, the Windows Update download folder, node_modules, `__pycache__`, and the `bin` and `obj` of a .NET project or the `target` of a Rust project), biggest first. Each row says what the folder is and whether it is safe to clean up or needs care, with a total for each level. The tab only lists: a row opens in Explorer, and right-click gives Explorer's own menu, where Delete sends it to the Recycle Bin.

## [1.3.0] - 2026-12-07

### Added

- A small mark before the name of about twenty well-known space hogs (WinSxS, hiberfil.sys, $Recycle.Bin, Windows.old, node_modules and others) in the folder tree, Top files and Search. It says whether the item is safe to clean up, needs care or should not be deleted by hand, and its tip explains what the item is and what to do instead. Matching is by name only, so names that could be anyone's own folder (Temp, Downloads) are not marked.
- Groundwork for a Microsoft Store (MSIX) package, which is not published yet. In that package the Store keeps the app up to date, so the update checks, the Explorer menu entry and run as administrator are hidden.

## [1.2.0] - 2026-11-30

### Added

- A Tooltips menu on the Options tab with three switches: hints on buttons and commands, the full name of a folder or file name that is cut off (shown only while it is cut off), and the details of a folder, file or treemap block (size, allocated size, files, folders and date for a tree row; name and size for a treemap block). Each is on by default and can be turned off on its own.
- The ribbon can be collapsed to its tabs with the arrow at the right end of the tab row or with Ctrl+F1, which gives the tree and the treemap the room. A tab opens it over the content, Escape or leaving it closes it again, and the choice is remembered.

### Changed

- The exact byte counts that used to show on the Size and Allocated cells of the tree now show in the details of the row.

## [1.1.0] - 2026-11-30

### Added

- A Language setting on the Options tab: English and Tiếng Việt, or follow the Windows language. The ribbon, tree, treemap, side views, dialogs, messages, the “Scan with StorageIQ” Explorer entry and the column headers and sheet names of CSV and Excel exports all follow it, with no restart. Numbers and dates use the language's format (for example 2.024.136 and 30/11/2026). Known limit: the labels StorageIQ adds to the native Explorer right-click menu stay in English for now. Rare error details from inside the scanner (for example a disk reader failure) may also still appear in English.
- A View group on the Options tab: Tooltips can be turned off; User Interface chooses the theme (Use Windows setting, Light or Dark) and the density (Compact, Normal or Touch).
- A Recent scans menu on the File tab lists the folders you scanned lately and has a Clear list command.

### Fixed

- The Options tab no longer hides “Check for updates automatically”: its three switches now sit in three columns.
- A file dated in the far future no longer makes every folder above it show that date in Last Modified. Dates more than a day after the scan started are not added up into folders; the file itself still shows its own date.

## [1.0.0] - 2026-11-29

### Added

- A Search tab in the bottom pane finds files and folders below the folder you are looking at. Type part of a name (case does not matter; `*` and `?` work as wildcards) and narrow the list by minimum size, file type, age or files and folders. Results are listed biggest first, up to 1,000, with the number of matches above them. Right-click, Delete, Shift+Delete and Copy as CSV work on the results as they do in Top files. Ctrl+F opens the tab and puts the cursor in the search box.

## [0.4.0-beta.1] - 2026-11-28

### Added

- Types now shows a donut chart of the space used by each kind of file, in the same colours as the treemap, with a legend beside it. Age shows bars for the space in each age group. A Chart button in the header hides or shows the chart; the table next to it still has every number.
- Export to CSV… and Export to Excel… on the File tab save every folder and file below the folder shown in the pane, biggest first, with sizes in bytes, dates, and each item's share of its folder. The Excel file also has Top files, Types and Age sheets. A message tells you how many rows were saved, with a Show in folder button.
- A CSV file has no row limit. An Excel sheet holds about a million rows; if the tree is bigger, the file says so and the rest is left out, so use CSV for those.

### Fixed

- Top files, Types and Age no longer say "That item no longer exists" when the list simply could not be loaded; they say so and offer Try again.
- Top files no longer keeps a row selected after you choose another folder or scan again.
- File names that begin with =, +, - or @ are saved with a leading ' in CSV files (Copy as CSV too), so a spreadsheet does not read them as formulas.

## [0.3.0-beta.1] - 2026-11-28

### Added

- The pane under the folder tree now has four tabs: Treemap, Top files, Types and Age. Each describes the folder selected in the tree (or the folder of the selected file).
- Top files lists the largest files below that folder (up to 1,000), ranked by size, or by space on disk in Allocated mode. Right-click for Explorer's menu, or double-click a file to find it in the tree.
- Types shows how much space each file extension uses, with Windows' icon and the treemap colour of its file type.
- Age shows how much space is used by files changed in the last 30 days, 1–3 months, 3–6 months, 6–12 months, 1–2 years, 2–5 years, more than 5 years ago, or with an unknown date.
- Copy as CSV in each list puts the whole list on the clipboard, ready for a spreadsheet.
- A Pane group on the View tab shows or hides each of the four views.

```

## [0.2.0-beta.2] - 2026-11-25

### Added

- Press Delete on the selected rows to send them to the Recycle Bin, or Shift+Delete to delete them permanently, as in File Explorer. Windows shows its own confirmation and progress.
- A Delete button in the ribbon's Folder group, next to New folder, with a "Delete permanently" choice in its menu.
- A "Check for updates automatically" checkbox on the Options tab, on by default. When it is off, StorageIQ checks for a new version only when you choose Check for updates.
- A privacy policy (PRIVACY.md) and a code signing policy section in the README.

### Fixed

- Pressing Delete (or using the ribbon's Delete button) on a drive's Recycle Bin folder, or on your own folder inside it, now empties that Recycle Bin with Windows' own command instead of going through every item in it. Delete in the right-click Explorer menu is unchanged.
- The developer tests no longer leave their temporary files in the Recycle Bin.

## [0.2.0-beta.1] - 2026-11-25

### Added

- A workspace with a folder tree and a treemap side by side. The treemap colours each kind of file, and a legend explains the colours.
- The Strata look: a refreshed design for the ribbon, the tree and the treemap.
- Windows shell icons for files and folders in the tree, and Fluent icons in the ribbon.
- Explorer's own right-click menu on every row, with Open, Properties, Send to and the rest.
- Select several rows at once and act on them together.
- A new StorageIQ logo and app icon.
- An installer that can install StorageIQ for you only or for everyone who uses the computer.
- Automatic update checks. When a new version is out, StorageIQ tells you and you choose when to update.
- A Help tab with Help, Report a problem, About, Check for updates and What's new.
- An About window with the version, the licence, third-party notices and a Check for updates button.
- What's new: the changes of a version open once after an update, and from the Help tab at any time.
- An Options tab with two switches. "Show StorageIQ in Explorer's context menu" adds "Scan with StorageIQ" when you right-click a folder, a drive or the empty space in a folder (on Windows 11 it sits under "Show more options"). "Always start StorageIQ as administrator" lets StorageIQ read protected folders; Windows asks for approval each time it starts, and while it runs as administrator, Explorer menu commands such as Delete and Open also run as administrator.
- Uninstalling StorageIQ removes the Explorer menu entry and the administrator setting.

### Changed

- Scanning is about twice as fast as before, because several folders are read at the same time: about 1.5 to 2.5 minutes for 1.9 million files on the developer's machine, down from about 5 minutes.
- Deleting many items no longer freezes the window. Windows shows its own progress while StorageIQ stays usable.

### Fixed

- Rows no longer stay in the tree after the item was deleted in Explorer or from the menu, and folder totals update.
```
