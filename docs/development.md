# Development

**English** · [Türkçe](development.tr.md) · [README](../README.md)

The architecture and code rules are in [AGENTS.md](../AGENTS.md) (in Turkish).

## Packaging

To produce an app folder:

```sh
npm run package                                  # for the system you are on
node scripts/package.mjs win32/x64 darwin/arm64  # for others (run npm run build first)
```

The output goes to `release/`. Packages are unsigned, so Windows SmartScreen and macOS Gatekeeper may warn about them. Build the macOS package on macOS.

## Tests

The end-to-end tests drive the real app on a virtual display; only the answer of the operating system's folder picker is supplied by the test.

```sh
npm run typecheck
npm test           # git layer, settings, tabs and graph layout
npm run test:e2e   # on Linux without a display, prefix with: xvfb-run -a
```

The README images are taken from the real app on a made-up repository. Renew them when the interface changes:

```sh
npm run screenshots
```

## Interface text and shortcuts

- The interface is in English. All text is in `src/shared/strings.ts`, so translations can be added.
- Shortcuts are chosen for macOS; Windows and Linux use Ctrl instead of ⌘.

## Why Electron

| | For | Against |
| --- | --- | --- |
| **Electron** | The same Chromium on all three systems; the interface is tested once | The largest package |
| Tauri | A much smaller package | A different web engine on each system; WebKitGTK problems on Linux; needs Rust |
| Qt | Native components, mature | C++ (or Python); LGPL obligations when distributed as closed source |
| Flutter | A single rendering engine | The multi-window API is still experimental |

The graph and diff views are dense with text and drawing, and looking the same on all three systems is worth more than a small package. Git work is done with the installed `git` command, so the user's settings, hooks and credentials apply as they are. The git layer (`src/main/git.ts`) does not depend on Electron.

Sources (checked in December 2026): [Better Stack measurements](https://betterstack.com/community/guides/scaling-nodejs/tauri-vs-electron-vs-deno-vs-electrobun/), [Six months with Tauri](https://hackernoon.com/six-months-with-tauri-the-benefits-and-the-bill), [Qt LGPL obligations](https://www.qt.io/development/open-source-lgpl-obligations), [Flutter windowing API](https://flutter.dev/blog/desktop-windowing-apis), [Electron releases](https://releases.electronjs.org/).
