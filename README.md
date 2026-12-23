<div align="center">

<img src="assets/icon.png" width="96" alt="">

# gitree

A desktop Git client for Windows, macOS and Linux.

**English** · [Türkçe](README.tr.md)

</div>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/history-dark.png">
  <img src="docs/images/history-light.png" alt="History view with the commit graph, branches, commit details and a file diff">
</picture>

## Highlights

- **Readable history:** commit graph, branches, tags, remote branches and stashes on one screen
- **Precise commits:** stage and unstage by file or by hunk, amend the last commit
- **Everyday work:** fetch, pull (merge or rebase), push, branch, merge and stash, with live git output and cancel
- **Tabs:** one per repository, restored when you reopen the app
- **GitHub and GitLab accounts:** list and clone your repositories, with passwords stored encrypted
- **Your own git:** runs the `git` you have installed, so your settings, hooks and credentials keep working
- **Light and dark themes**

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/file-status-dark.png">
  <img src="docs/images/file-status-light.png" alt="Staged and unstaged files, a diff split into hunks, and the commit message box">
</picture>

## Status

gitree is at an early stage (0.5.0). There are no ready-made downloads yet, so it runs from source. Tag and Search are visible but do not work yet. Force push and deleting branches on the server are left out on purpose.

| System | Tested |
| --- | --- |
| Linux x64 (Ubuntu 24.04) | End to end, from source and packaged |
| Windows x64 | **Never run** |
| macOS arm64 | 0.1.0 was run from source; a later development version was tested end to end from source, and packaged only for the account and clone flow |
| macOS x64 | **Never run** |

## Getting started

You need [Node.js](https://nodejs.org) 22.18 or later and git 2.25 or later.

```sh
npm ci
npm start
```

The first `npm start` downloads Electron (about 100-150 MB), so it needs an internet connection. On macOS the app is first packaged under `release/` and opened from there; this is what makes the Dock and the menu bar say gitree instead of Electron.

To build a package, see [Development](docs/development.md#packaging).

## Shortcuts

| Action | macOS | Windows / Linux |
| --- | --- | --- |
| Open repository | ⌘O | Ctrl+O |
| New tab (repository list) | ⌘T or ⌘0 | Ctrl+T or Ctrl+0 |
| Close tab | ⌘W | Ctrl+W |
| Next / previous tab | ⌃Tab / ⌃⇧Tab | Ctrl+Tab / Ctrl+Shift+Tab |
| Settings / repository settings | ⌘, / ⇧⌘, | Ctrl+, / Ctrl+Shift+, |
| File status / History | ⌘1 / ⌘2 | Ctrl+1 / Ctrl+2 |
| Fetch / Pull / Push | ⇧⌘F / ⇧⌘L / ⇧⌘P | Ctrl+Shift+F / L / P |
| Branch / Merge / Stash | ⇧⌘B / ⇧⌘M / ⇧⌘S | Ctrl+Shift+B / M / S |
| Commit view | ⇧⌘C | Ctrl+Shift+C |
| Submit commit | ⌘Enter | Ctrl+Enter |
| Stage / unstage selected | ⇧⌘= / ⇧⌘- | Ctrl+Shift+= / Ctrl+Shift+- |
| Terminal | ⌃⌘T | Ctrl+` |
| Refresh | ⌘R | Ctrl+R |
| Sidebar | ⇧⌘K | Ctrl+Shift+K |

## Documentation

- [Guide](docs/guide.md): all features, accounts and password safety, terminal, settings, known limits
- [Development](docs/development.md): packaging, tests, why Electron
