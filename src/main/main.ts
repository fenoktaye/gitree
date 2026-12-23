import { app, BrowserWindow, dialog, ipcMain, Menu, nativeTheme, session } from 'electron'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { parseCommandLine } from '../shared/commandLine.ts'
import { CLONE, repositoryKey } from '../shared/hosts.ts'
import { t } from '../shared/strings.ts'
import type { CloneOptions, GitreeApi, LogEntry, MenuCommand, RemoteRepo, RepoInfo, RestoredTabs } from '../shared/types.ts'
import * as accounts from './accounts.ts'
import * as branches from './branches.ts'
import * as config from './config.ts'
import { remoteAddresses, signInFor } from './credentials.ts'
import { asOperation, runTyped } from './exec.ts'
import * as git from './git.ts'
import { reposOf } from './hosting.ts'
import * as sync from './sync.ts'
import { installMenu } from './menu.ts'
import * as stash from './stash.ts'
import { addRecent, recents, removeRecent, savedTabs, saveSettings, saveTabs, settings } from './store.ts'

let window: BrowserWindow | null = null

/** Repositories the user has opened; the page can reach no other folder. */
const opened = new Set<string>()
/** Folders the user has picked; the page can put a clone in no other. */
const picked = new Set<string>()
const writes = new Map<string, Promise<unknown>>()

/** Runs changes to a repository one at a time: git allows a single index writer. */
function queue<T>(repo: string, task: () => Promise<T>): Promise<T> {
  const result = (writes.get(repo) ?? Promise.resolve()).then(task)
  writes.set(repo, result.catch(() => {}))
  return result
}

const running = new Map<string, AbortController>()
/** Typed commands that may need to sign in. Finding out how can take a request to the server. */
const ONLINE = new Set(['fetch', 'pull', 'push', 'ls-remote', 'remote', 'submodule', 'clone', 'archive'])
const terminals = new Map<string, AbortController>()

/** Runs one operation per repository and sends the page its log. */
async function operate(repo: string, task: () => Promise<void>): Promise<void> {
  const send = (entry: LogEntry | null) => window?.webContents.send('log', repo, entry)
  if (running.has(repo)) throw new Error(t.busy)
  const controller = new AbortController()
  running.set(repo, controller)
  try {
    await asOperation({ signal: controller.signal, onLog: send }, task)
  } finally {
    running.delete(repo)
    send(null)
  }
}

async function terminalRun(repo: string, line: string): Promise<number | null> {
  const { args, error } = parseCommandLine(line)
  if (error !== undefined) throw new Error(error)
  if (terminals.has(repo)) throw new Error(t.busy)
  const controller = new AbortController()
  terminals.set(repo, controller)
  try {
    return await queue(repo, async () => {
      const signIn = args.some((arg) => ONLINE.has(arg)) ? await signInFor(repo, await accounts.secrets()) : undefined
      return runTyped(repo, args, controller.signal, (output) => window?.webContents.send('terminal', repo, output), signIn)
    })
  } finally {
    terminals.delete(repo)
  }
}

async function openRepo(folder: string): Promise<RepoInfo> {
  const repo = await git.findRepo(folder)
  opened.add(repo.path)
  addRecent(repo)
  return repo
}

async function pickFolder(title: string): Promise<string | null> {
  const { defaultFolder } = settings()
  const options = { title, properties: ['openDirectory' as const], ...(defaultFolder && { defaultPath: defaultFolder }) }
  const { filePaths } = await (window ? dialog.showOpenDialog(window, options) : dialog.showOpenDialog(options))
  const folder = filePaths[0]
  if (folder) picked.add(folder)
  return folder ?? null
}

async function openDialog(): Promise<RepoInfo | null> {
  const folder = await pickFolder(t.openTitle)
  return folder ? openRepo(folder) : null
}

/** The remote addresses of each repository in the list; one that is gone has none. */
const recentAddresses = () =>
  Promise.all(recents().map(async ({ path }) => ({ path, addresses: await remoteAddresses(path).catch(() => []) })))

async function accountRepos(id: string): Promise<RemoteRepo[]> {
  const { kind, secret } = await accounts.secretOf(id)
  const [repos, here] = await Promise.all([reposOf(kind, secret), recentAddresses()])
  const places = new Map(here.flatMap(({ path, addresses }) => addresses.map((address) => [repositoryKey(address), path] as const)))
  return repos.map((repo) => {
    const local = places.get(repositoryKey(repo.url))
    return { ...repo, ...(local && { local }) }
  })
}

function cloneFolder(): string {
  const [last] = recents()
  const folder = settings().defaultFolder || (last ? dirname(last.path) : homedir())
  picked.add(folder)
  return folder
}

async function clone({ url, parent, name }: CloneOptions): Promise<RepoInfo> {
  if (!picked.has(parent)) throw new Error('This folder was not chosen.')
  if (!name || name === '.' || name === '..' || /[\\/:*?"<>|\x00-\x1f]/.test(name)) throw new Error(t.invalidFolderName)
  const target = join(parent, name)
  await operate(CLONE, async () => sync.clone(url, target, await accounts.secrets()))
  return openRepo(target)
}

async function restoreTabs(): Promise<RestoredTabs> {
  if (!settings().reopenTabs) return { repos: [], active: null, errors: [] }
  const { paths, active } = savedTabs()
  const results = await Promise.allSettled(paths.map((path) => git.findRepo(path)))
  const repos: RepoInfo[] = []
  const errors: string[] = []
  results.forEach((result, i) => {
    if (result.status === 'fulfilled') {
      opened.add(result.value.path)
      if (!repos.some((r) => r.path === result.value.path)) repos.push(result.value)
    } else errors.push(`${paths[i]}: ${result.reason instanceof Error ? result.reason.message : result.reason}`)
  })
  return { repos, active, errors }
}

type Handlers = Omit<GitreeApi, 'platform' | 'onMenu' | 'onLog' | 'onTerminal'>

type AppHandlers =
  | 'openDialog'
  | 'openRepo'
  | 'recents'
  | 'removeRecent'
  | 'settings'
  | 'globalSettings'
  | 'saveGlobalSettings'
  | 'chooseFolder'
  | 'restoreTabs'
  | 'saveTabs'
  | 'accounts'
  | 'deviceAccounts'
  | 'accountsFor'
  | 'addAccount'
  | 'removeAccount'
  | 'accountRepos'
  | 'cloneFolder'
  | 'clone'
  | 'cancelClone'
  | 'closeWindow'
  | 'popup'

const onApp: Pick<Handlers, AppHandlers> = {
  openDialog,
  async openRepo(path) {
    if (!recents().some((r) => r.path === path)) throw new Error('This repository is not in the list.')
    return openRepo(path)
  },
  recents: async () => recents(),
  removeRecent: async (path) => removeRecent(path),
  settings: async () => settings(),
  async globalSettings() {
    const [identity, gitVersion] = await Promise.all([config.globalIdentity(), config.gitVersion()])
    return { settings: settings(), identity, gitVersion }
  },
  async saveGlobalSettings(next, identity) {
    const before = await config.globalIdentity()
    if (before.name !== identity.name || before.email !== identity.email) await config.saveGlobalIdentity(identity)
    const saved = saveSettings(next)
    nativeTheme.themeSource = saved.theme
    return saved
  },
  chooseFolder: () => pickFolder(t.defaultFolder),
  restoreTabs,
  saveTabs: async (paths, active) => void saveTabs({ paths: paths.filter((p) => opened.has(p)), active }),
  accounts: async () => accounts.accounts(),
  deviceAccounts: async () => accounts.deviceAccounts((await recentAddresses()).flatMap((r) => r.addresses)),
  accountsFor: accounts.accountsFor,
  addAccount: accounts.addAccount,
  removeAccount: async (id) => accounts.removeAccount(id),
  accountRepos,
  cloneFolder: async () => cloneFolder(),
  clone,
  cancelClone: async () => running.get(CLONE)?.abort(),
  closeWindow: async () => window?.close(),
  popup: (items) =>
    new Promise((resolve) => {
      const menu = Menu.buildFromTemplate(
        items.map((item) => (item ? { label: item.label, enabled: item.enabled ?? true, click: () => resolve(item.id) } : { type: 'separator' })),
      )
      // The menu closes before the click arrives; a promise keeps its first answer.
      menu.popup({ ...(window && { window }), callback: () => setTimeout(() => resolve(null), 100) })
    }),
}

const onRepo: Omit<Handlers, AppHandlers> = {
  snapshot: git.snapshot,
  log: git.log,
  commitDetail: git.commitDetail,
  commitDiff: (repo, hash, file) => git.commitDiff(repo, hash, file, settings().contextLines),
  workingDiff: (repo, area, file) => git.workingDiff(repo, area, file, settings().contextLines),
  stage: (repo, files) => queue(repo, () => git.stage(repo, files)),
  unstage: (repo, files) => queue(repo, () => git.unstage(repo, files)),
  applyHunk: (repo, ...rest) => queue(repo, () => git.applyHunk(repo, ...rest, settings().contextLines)),
  commit: (repo, message, amend) => queue(repo, () => operate(repo, () => git.commit(repo, message, amend))),
  checkout: (repo, target) => queue(repo, () => operate(repo, () => branches.checkout(repo, target))),
  createBranch: (repo, ...rest) => queue(repo, () => operate(repo, () => branches.createBranch(repo, ...rest))),
  deleteBranches: (repo, ...rest) => queue(repo, () => operate(repo, () => branches.deleteBranches(repo, ...rest))),
  merge: (repo, ...rest) => queue(repo, () => operate(repo, () => branches.merge(repo, ...rest))),
  stashSave: (repo, options) => queue(repo, () => operate(repo, () => stash.save(repo, options))),
  stashApply: (repo, ...rest) => queue(repo, () => operate(repo, () => stash.apply(repo, ...rest))),
  stashDrop: (repo, hash) => queue(repo, () => operate(repo, () => stash.drop(repo, hash))),
  // Neither touches the index, so staging and committing can go on meanwhile.
  fetch: (repo, options) => operate(repo, async () => sync.fetch(repo, options, await accounts.secrets())),
  push: (repo, options) => operate(repo, async () => sync.push(repo, options, await accounts.secrets())),
  pull: (repo, options) => queue(repo, () => operate(repo, async () => sync.pull(repo, options, await accounts.secrets()))),
  pullRebases: sync.pullRebases,
  cancel: async (repo) => running.get(repo)?.abort(),
  terminalRun,
  terminalStop: async (repo) => terminals.get(repo)?.abort(),
  resume: (repo, operation, how) => queue(repo, () => operate(repo, () => sync.resume(repo, operation, how))),
  repoSettings: config.repoSettings,
  saveRepoSettings: (repo, next) => queue(repo, () => config.saveRepoSettings(repo, next)),
}

/** Errors travel as values: Electron would otherwise prefix the message with its own text. */
function handle(name: string, handler: (...args: never[]) => Promise<unknown>, needsRepo: boolean): void {
  ipcMain.handle(name, async (_event, ...args) => {
    try {
      if (needsRepo && !opened.has(args[0])) throw new Error('This repository is not open.')
      return { value: await handler(...(args as never[])) }
    } catch (e) {
      return { error: e instanceof Error ? e.message : String(e) }
    }
  })
}

for (const [name, handler] of Object.entries(onApp)) handle(name, handler, false)
for (const [name, handler] of Object.entries(onRepo)) handle(name, handler, true)

function createWindow(): void {
  window = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 820,
    minHeight: 520,
    title: 'gitree',
    // macOS takes the icon from the app itself.
    ...(process.platform !== 'darwin' && { icon: join(__dirname, 'icon.png') }),
    webPreferences: { preload: join(__dirname, 'preload.cjs') },
  })
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  window.webContents.on('will-navigate', (event) => event.preventDefault())
  window.on('closed', () => (window = null))
  void window.loadFile(join(__dirname, 'index.html'))
}

function sendCommand(command: MenuCommand): void {
  if (window) return window.webContents.send('menu', command)
  // macOS keeps the menu when the window is closed.
  createWindow()
  window!.webContents.once('did-finish-load', () => window?.webContents.send('menu', command))
}

// A second copy would overwrite this one's tabs and settings; show this one instead.
if (!app.requestSingleInstanceLock()) app.quit()
app.on('second-instance', () => {
  if (window?.isMinimized()) window.restore()
  window?.focus()
})

void app.whenReady().then(() => {
  // Chromium would download its dictionaries from Google; turning the checker off alone does not stop that.
  session.defaultSession.setSpellCheckerLanguages([])
  session.defaultSession.setSpellCheckerEnabled(false)
  nativeTheme.themeSource = settings().theme
  installMenu(sendCommand)
  createWindow()
  app.on('activate', () => {
    if (!window) createWindow()
  })
})

app.on('will-quit', () => {
  for (const controller of [...running.values(), ...terminals.values()]) controller.abort()
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
