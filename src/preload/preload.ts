import { contextBridge, ipcRenderer } from 'electron'
import type { GitreeApi, LogEntry, MenuCommand } from '../shared/types.ts'

const call =
  (name: string) =>
  async (...args: unknown[]) => {
    const result: { value?: unknown; error?: string } = await ipcRenderer.invoke(name, ...args)
    if (result.error !== undefined) throw new Error(result.error)
    return result.value
  }

function subscribe<T extends unknown[]>(channel: string, listener: (...args: T) => void): () => void {
  const relay = (_event: unknown, ...args: unknown[]) => listener(...(args as T))
  ipcRenderer.on(channel, relay)
  return () => ipcRenderer.off(channel, relay)
}

const names = [
  'openDialog',
  'openRepo',
  'recents',
  'removeRecent',
  'snapshot',
  'log',
  'commitDetail',
  'commitDiff',
  'workingDiff',
  'stage',
  'unstage',
  'applyHunk',
  'commit',
  'checkout',
  'createBranch',
  'deleteBranches',
  'merge',
  'stashSave',
  'stashApply',
  'stashDrop',
  'popup',
  'fetch',
  'pull',
  'push',
  'pullRebases',
  'cancel',
  'resume',
  'terminalRun',
  'terminalStop',
  'settings',
  'globalSettings',
  'saveGlobalSettings',
  'chooseFolder',
  'restoreTabs',
  'saveTabs',
  'repoSettings',
  'saveRepoSettings',
  'accounts',
  'deviceAccounts',
  'accountsFor',
  'addAccount',
  'removeAccount',
  'accountRepos',
  'cloneFolder',
  'clone',
  'cancelClone',
  'closeWindow',
] as const satisfies (keyof GitreeApi)[]

contextBridge.exposeInMainWorld('gitree', {
  platform: process.platform,
  ...Object.fromEntries(names.map((name) => [name, call(name)])),
  onMenu: (listener: (command: MenuCommand) => void) => subscribe('menu', listener),
  onLog: (listener: (repo: string, entry: LogEntry | null) => void) => subscribe('log', listener),
  onTerminal: (listener: (repo: string, output: string) => void) => subscribe('terminal', listener),
})
