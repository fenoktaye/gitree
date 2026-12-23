import { mkdirSync, mkdtempSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { _electron, type ElectronApplication, type Page } from 'playwright-core'

export const SHOTS = 'test-output'
mkdirSync(SHOTS, { recursive: true })

/** Starts gitree. GITREE_APP can point at a packaged executable; without it the built sources run. */
export function starter(extraArgs: string[] = []) {
  const profile = mkdtempSync(join(tmpdir(), 'gitree-profile-'))
  // Saving the author must not reach the developer's own git configuration.
  const globalConfig = join(profile, 'gitconfig')
  const packaged = process.env.GITREE_APP
  const launch = () =>
    _electron.launch({
      env: { ...process.env, GIT_CONFIG_GLOBAL: globalConfig, GIT_CONFIG_NOSYSTEM: '1' } as Record<string, string>,
      executablePath: packaged ?? (createRequire(import.meta.url)('electron') as unknown as string),
      args: [
        ...(packaged ? [] : ['.']),
        `--user-data-dir=${profile}`,
        // Keeps the test's key out of the developer's own keychain.
        ...(process.platform === 'darwin' ? ['--use-mock-keychain'] : []),
        // Chromium refuses its sandbox to root, which is what containers often run as.
        ...(process.getuid?.() === 0 ? ['--no-sandbox'] : []),
        ...extraArgs,
      ],
    })
  return { launch, globalConfig, profile }
}

export const step = (text: string) => console.log(`ok - ${text}`)

/** Collects what goes wrong in the page without failing an action. */
export function watch(page: Page): string[] {
  const problems: string[] = []
  page.setDefaultTimeout(10_000)
  page.on('pageerror', (e) => problems.push(e.message))
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()))
  return problems
}

export const clickMenu = (app: ElectronApplication, label: string) =>
  app.evaluate(({ Menu }, name) => {
    for (const top of Menu.getApplicationMenu()!.items) {
      const item = top.submenu?.items.find((i) => i.label === name)
      if (item) return item.click()
    }
    throw new Error(`No menu item ${name}`)
  }, label)

/** The native folder dialog cannot be driven, so its answer is given here. */
export const answerFolderDialog = (app: ElectronApplication, path: string) =>
  app.evaluate(({ dialog }, folder) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] })
  }, path)
