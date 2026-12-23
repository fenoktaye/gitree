import type { HostKind } from './hosts.ts'
import type { Settings } from './settings.ts'

export type FileStatus = 'modified' | 'added' | 'deleted' | 'renamed' | 'copied' | 'typechange' | 'untracked' | 'conflict'

export interface FileChange {
  path: string
  /** Previous path, for renames and copies. */
  origPath?: string
  status: FileStatus
}

export interface WorkingStatus {
  staged: FileChange[]
  unstaged: FileChange[]
}

export interface Branch {
  name: string
  hash: string
  current: boolean
  upstream?: string
  /** The two halves of `upstream`: the remote, and the branch's name there. */
  upstreamRemote?: string
  upstreamBranch?: string
  ahead: number
  behind: number
}

export interface Ref {
  name: string
  hash: string
}

export interface RepoInfo {
  path: string
  name: string
}

export interface Snapshot {
  /** Commit HEAD points to; null in a repository without commits. */
  head: string | null
  /** Current branch; null when HEAD is detached. */
  branch: string | null
  /** What was stopped halfway, usually by conflicts. */
  operation: 'merge' | 'rebase' | null
  remoteNames: string[]
  author: string
  branches: Branch[]
  remotes: Ref[]
  tags: Ref[]
  stashes: Ref[]
  status: WorkingStatus
}

export interface Commit {
  hash: string
  parents: string[]
  author: string
  email: string
  /** Author date, seconds since the epoch. */
  date: number
  subject: string
}

export interface LogOptions {
  scope: 'all' | 'current'
  remotes: boolean
  order: 'date' | 'topo'
  skip: number
  limit: number
}

export interface CommitDetail extends Commit {
  message: string
  files: FileChange[]
}

export interface DiffLine {
  kind: ' ' | '+' | '-' | '\\'
  text: string
  oldNo?: number
  newNo?: number
}

export interface Hunk {
  header: string
  oldStart: number
  oldCount: number
  newStart: number
  newCount: number
  lines: DiffLine[]
}

export interface FileDiff {
  /** Identifies the exact bytes shown, so a stale hunk is never applied. */
  id: string
  binary: boolean
  truncated: boolean
  hunks: Hunk[]
  /** Header lines worth showing when there are no hunks (mode change, rename). */
  notes: string[]
}

export type Area = 'staged' | 'unstaged'

export interface Identity {
  name: string
  email: string
}

export interface Remote {
  name: string
  url: string
}

export interface RemoteEdit extends Remote {
  /** Name the remote has in git now; absent for a new one. */
  original?: string
}

export interface RepoSettings {
  /** Set in this repository only; empty fields fall back to the global ones. */
  identity: Identity
  globalIdentity: Identity
  remotes: Remote[]
  /** Contents of .git/info/exclude: ignore rules that are not shared. */
  ignore: string
}

export interface GlobalSettings {
  settings: Settings
  identity: Identity
  gitVersion: string
}

export interface RestoredTabs {
  repos: RepoInfo[]
  active: string | null
  /** One message for each repository that could not be opened. */
  errors: string[]
}

/** What an operation prints: the commands it runs and their output. Progress replaces the progress before it. */
export interface LogEntry {
  kind: 'command' | 'line' | 'progress'
  text: string
}

export type CheckoutTarget =
  | { kind: 'branch'; name: string }
  /** Creates local branch `name` from a remote one, such as origin/main. */
  | { kind: 'remote'; remoteBranch: string; name: string; track: boolean }
  | { kind: 'commit'; hash: string }

export type MergeSource = { kind: 'branch' | 'remote'; name: string } | { kind: 'commit'; hash: string }

export interface StashOptions {
  message: string
  keepStaged: boolean
  untracked: boolean
}

/** An entry of a context menu; null is a separator. */
export type PopupItem = { id: string; label: string; enabled?: boolean } | null

export interface FetchOptions {
  /** null for all remotes. */
  remote: string | null
  prune: boolean
  tags: boolean
}

export interface PullOptions {
  remote: string
  branch: string
  rebase: boolean
  /** Creates a merge commit even when the branch could just move forward. */
  mergeCommit: boolean
}

export interface PushBranch {
  local: string
  remote: string
  track: boolean
}

export interface PushOptions {
  remote: string
  branches: PushBranch[]
  tags: boolean
}

export interface Account {
  id: string
  kind: HostKind
  /** The server, such as https://github.com. */
  origin: string
  username: string
  /** Kept by gitree, or by git's own credential helper on this computer. */
  source: 'gitree' | 'device'
}

/** The only time a password passes through the page: when it is typed. */
export interface NewAccount {
  kind: HostKind
  server: string
  /** Only for other servers; GitHub and GitLab know whose token it is. */
  username: string
  password: string
}

export interface RemoteRepo {
  name: string
  description: string
  private: boolean
  url: string
  /** Where it is on this computer, if it was opened before. */
  local?: string
}

export interface CloneOptions {
  url: string
  /** Folder that will hold the new one. */
  parent: string
  name: string
}

export type MenuCommand =
  | 'terminal'
  | 'branch'
  | 'merge'
  | 'stash'
  | 'fetch'
  | 'pull'
  | 'push'
  | 'open'
  | 'new-tab'
  | 'close-tab'
  | 'next-tab'
  | 'previous-tab'
  | 'settings'
  | 'repo-settings'
  | 'view-status'
  | 'view-history'
  | 'toggle-sidebar'
  | 'refresh'
  | 'commit'
  | 'stage-selected'
  | 'unstage-selected'

export interface GitreeApi {
  platform: string
  openDialog(): Promise<RepoInfo | null>
  openRepo(path: string): Promise<RepoInfo>
  recents(): Promise<RepoInfo[]>
  removeRecent(path: string): Promise<RepoInfo[]>
  snapshot(repo: string): Promise<Snapshot>
  log(repo: string, options: LogOptions): Promise<Commit[]>
  commitDetail(repo: string, hash: string): Promise<CommitDetail>
  commitDiff(repo: string, hash: string, file: FileChange): Promise<FileDiff>
  workingDiff(repo: string, area: Area, file: FileChange): Promise<FileDiff>
  stage(repo: string, files: FileChange[]): Promise<void>
  unstage(repo: string, files: FileChange[]): Promise<void>
  applyHunk(repo: string, area: Area, file: FileChange, index: number, diffId: string): Promise<void>
  commit(repo: string, message: string, amend: boolean): Promise<void>
  checkout(repo: string, target: CheckoutTarget): Promise<void>
  createBranch(repo: string, name: string, start: string, checkOut: boolean): Promise<void>
  deleteBranches(repo: string, names: string[], force: boolean): Promise<void>
  merge(repo: string, source: MergeSource, mergeCommit: boolean): Promise<void>
  stashSave(repo: string, options: StashOptions): Promise<void>
  stashApply(repo: string, hash: string, dropAfter: boolean): Promise<void>
  stashDrop(repo: string, hash: string): Promise<void>
  /** Shows a context menu at the pointer; resolves to the chosen id, or null. */
  popup(items: PopupItem[]): Promise<string | null>
  fetch(repo: string, options: FetchOptions): Promise<void>
  pull(repo: string, options: PullOptions): Promise<void>
  push(repo: string, options: PushOptions): Promise<void>
  pullRebases(repo: string, branch: string): Promise<boolean>
  /** Stops the operation that is running. */
  cancel(repo: string): Promise<void>
  resume(repo: string, operation: 'merge' | 'rebase', how: 'continue' | 'abort'): Promise<void>
  /** Gets each entry of an operation's log, and null when it is complete. */
  onLog(listener: (repo: string, entry: LogEntry | null) => void): () => void
  /** Runs a typed git command in the repository's folder; resolves to its exit code. */
  terminalRun(repo: string, line: string): Promise<number | null>
  terminalStop(repo: string): Promise<void>
  onTerminal(listener: (repo: string, output: string) => void): () => void
  settings(): Promise<Settings>
  globalSettings(): Promise<GlobalSettings>
  saveGlobalSettings(settings: Settings, identity: Identity): Promise<Settings>
  chooseFolder(): Promise<string | null>
  restoreTabs(): Promise<RestoredTabs>
  saveTabs(paths: string[], active: string | null): Promise<void>
  repoSettings(repo: string): Promise<RepoSettings>
  saveRepoSettings(repo: string, next: { identity: Identity; remotes: RemoteEdit[]; ignore: string }): Promise<void>
  accounts(): Promise<Account[]>
  /** Sign-ins that git has saved on this computer. */
  deviceAccounts(): Promise<Account[]>
  /** The accounts git could sign in with at an https address. */
  accountsFor(address: string): Promise<Account[]>
  addAccount(account: NewAccount): Promise<Account>
  removeAccount(id: string): Promise<Account[]>
  accountRepos(id: string): Promise<RemoteRepo[]>
  /** The folder a clone goes into unless the user picks another. */
  cloneFolder(): Promise<string>
  clone(options: CloneOptions): Promise<RepoInfo>
  cancelClone(): Promise<void>
  closeWindow(): Promise<void>
  onMenu(listener: (command: MenuCommand) => void): () => void
}
