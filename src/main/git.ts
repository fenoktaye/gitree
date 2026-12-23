import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { basename, resolve } from 'node:path'
import { hunkPatch, parseDiff } from '../shared/diff.ts'
import type {
  Area,
  Branch,
  Commit,
  CommitDetail,
  FileChange,
  FileDiff,
  FileStatus,
  LogOptions,
  Ref,
  RepoInfo,
  Snapshot,
  WorkingStatus,
} from '../shared/types.ts'
import { GitError, read, run } from './exec.ts'

const MAX_DIFF_LINES = 5000
const SEP = '\x1f'

const STATUS: Record<string, FileStatus> = {
  M: 'modified',
  A: 'added',
  D: 'deleted',
  R: 'renamed',
  C: 'copied',
  T: 'typechange',
  U: 'conflict',
}

const statusOf = (letter: string): FileStatus => STATUS[letter] ?? 'modified'

export async function findRepo(folder: string): Promise<RepoInfo> {
  const top = (await read(folder, ['rev-parse', '--show-toplevel'])).replace(/\r?\n$/, '')
  if (!top) throw new GitError('This repository has no working folder.', null)
  const path = resolve(top)
  return { path, name: basename(path) }
}

export function parseStatus(text: string): WorkingStatus {
  const staged: FileChange[] = []
  const unstaged: FileChange[] = []
  const records = text.split('\0')
  // The path is the last field and may contain spaces.
  const after = (record: string, fields: number) => record.split(' ').slice(fields).join(' ')
  for (let i = 0; i < records.length; i++) {
    const record = records[i]!
    const type = record[0]
    if (type === '?') unstaged.push({ path: record.slice(2), status: 'untracked' })
    else if (type === 'u') unstaged.push({ path: after(record, 10), status: 'conflict' })
    else if (type === '1' || type === '2') {
      const path = after(record, type === '1' ? 8 : 9)
      const origPath = type === '2' ? records[++i] : undefined
      const add = (list: FileChange[], letter: string) => {
        if (letter === '.') return
        const moved = letter === 'R' || letter === 'C'
        list.push({ path, status: statusOf(letter), ...(moved && origPath ? { origPath } : {}) })
      }
      add(staged, record[2]!)
      add(unstaged, record[3]!)
    }
  }
  return { staged, unstaged }
}

async function headOf(repo: string): Promise<string | null> {
  return (await read(repo, ['rev-parse', '--verify', '--quiet', 'HEAD'], { allow: [1] })).trim() || null
}

async function operationOf(repo: string): Promise<Snapshot['operation']> {
  const files = await read(repo, ['rev-parse', '--git-path', 'MERGE_HEAD', '--git-path', 'rebase-merge', '--git-path', 'rebase-apply/rebasing'])
  const [merge, ...rebase] = files.split(/\r?\n/).filter(Boolean).map((file) => existsSync(resolve(repo, file)))
  if (rebase.includes(true)) return 'rebase'
  return merge ? 'merge' : null
}

export async function snapshot(repo: string): Promise<Snapshot> {
  const format = ['%(refname)', '%(objectname)', '%(*objectname)', '%(HEAD)', '%(upstream:short)', '%(upstream:track,nobracket)', '%(symref)', '%(upstream:remotename)', '%(upstream:remoteref)'].join('%1f')
  const [head, branch, refs, stashes, status, author, remoteNames, operation] = await Promise.all([
    headOf(repo),
    read(repo, ['symbolic-ref', '--quiet', '--short', 'HEAD'], { allow: [1] }),
    read(repo, ['for-each-ref', `--format=${format}`, 'refs/heads', 'refs/remotes', 'refs/tags']),
    read(repo, ['stash', 'list', '-z', `--format=%H${SEP}%gs`]),
    read(repo, ['status', '--porcelain=v2', '-z', '--untracked-files=all']),
    // Fails when no identity is configured; git explains that at commit time.
    read(repo, ['var', 'GIT_AUTHOR_IDENT']).catch(() => ''),
    read(repo, ['remote']),
    operationOf(repo),
  ])

  const branches: Branch[] = []
  const remotes: Ref[] = []
  const tags: Ref[] = []
  for (const line of refs.split('\n')) {
    if (!line) continue
    const [ref = '', object = '', peeled, isHead, upstream, track = '', symref, upstreamRemote, upstreamRef] = line.split(SEP)
    const hash = peeled || object
    const count = (word: string) => Number(new RegExp(`${word} (\\d+)`).exec(track)?.[1] ?? 0)
    if (ref.startsWith('refs/heads/')) {
      branches.push({
        name: ref.slice('refs/heads/'.length),
        hash,
        current: isHead === '*',
        ...(upstream ? { upstream } : {}),
        ...(upstreamRemote && upstreamRef ? { upstreamRemote, upstreamBranch: upstreamRef.replace(/^refs\/heads\//, '') } : {}),
        ahead: count('ahead'),
        behind: count('behind'),
      })
    } else if (ref.startsWith('refs/remotes/')) {
      if (!symref) remotes.push({ name: ref.slice('refs/remotes/'.length), hash })
    } else tags.push({ name: ref.slice('refs/tags/'.length), hash })
  }

  return {
    head,
    branch: branch.trim() || null,
    operation,
    remoteNames: remoteNames.split('\n').filter(Boolean),
    author: author.replace(/ \d+ [+-]\d+\s*$/, ''),
    branches,
    remotes,
    tags,
    stashes: stashes
      .split('\0')
      .filter(Boolean)
      .map((s) => {
        const [hash = '', ...name] = s.split(SEP)
        return { hash, name: name.join(SEP) }
      }),
    status: parseStatus(status),
  }
}

const COMMIT_FORMAT = ['%H', '%P', '%an', '%ae', '%at', '%s'].join('%x1f')

function parseCommit(record: string): Commit {
  const [hash = '', parents = '', author = '', email = '', date, ...subject] = record.split(SEP)
  return { hash, parents: parents ? parents.split(' ') : [], author, email, date: Number(date), subject: subject.join(SEP) }
}

export async function log(repo: string, options: LogOptions): Promise<Commit[]> {
  const head = await headOf(repo)
  const all = options.scope === 'all'
  const revisions = [
    ...(head ? ['HEAD'] : []),
    ...(all ? ['--branches', '--tags'] : []),
    ...(all && options.remotes ? ['--remotes'] : []),
  ]
  if (revisions.length === 0) return []
  const text = await read(repo, [
    'log',
    '-z',
    `--format=${COMMIT_FORMAT}`,
    options.order === 'topo' ? '--topo-order' : '--date-order',
    `--skip=${Math.trunc(options.skip)}`,
    `--max-count=${Math.trunc(options.limit)}`,
    ...revisions,
    '--',
  ])
  return text.split('\0').filter(Boolean).map(parseCommit)
}

function checkHash(hash: string): string {
  if (!/^[0-9a-f]{40,64}$/.test(hash)) throw new GitError('Invalid commit id', null)
  return hash
}

const DIFF_FLAGS = ['--no-ext-diff', '--no-textconv', '--no-color', '--submodule=short', '-M']
const patchFlags = (context: number) => ['-p', `--unified=${Math.trunc(context)}`, '--inter-hunk-context=0', '--src-prefix=a/', '--dst-prefix=b/']

/** What a commit changed; a merge is compared with its first parent. */
const commitRange = (hash: string, parents: string[]) =>
  parents[0] ? ['diff-tree', '-r', parents[0], hash] : ['diff-tree', '-r', '--root', '--no-commit-id', hash]

async function parentsOf(repo: string, hash: string): Promise<string[]> {
  const text = await read(repo, ['show', '-s', '--format=%P', checkHash(hash), '--'])
  return text.trim().split(' ').filter(Boolean)
}

export async function commitDetail(repo: string, hash: string): Promise<CommitDetail> {
  const text = await read(repo, ['show', '-s', '-z', `--format=${COMMIT_FORMAT}%x00%B`, checkHash(hash), '--'])
  const [record = '', message = ''] = text.split('\0')
  const commit = parseCommit(record)
  const names = await read(repo, [...commitRange(hash, commit.parents), ...DIFF_FLAGS, '--name-status', '-z'])
  const fields = names.split('\0')
  const files: FileChange[] = []
  for (let i = 0; i + 1 < fields.length; ) {
    const letter = fields[i++]![0]!
    const first = fields[i++]!
    if (letter === 'R' || letter === 'C') files.push({ path: fields[i++]!, origPath: first, status: statusOf(letter) })
    else files.push({ path: first, status: statusOf(letter) })
  }
  return { ...commit, message: message.trim(), files }
}

const paths = (file: FileChange) => (file.origPath ? [file.origPath, file.path] : [file.path])

export async function commitDiff(repo: string, hash: string, file: FileChange, context: number): Promise<FileDiff> {
  const range = commitRange(hash, await parentsOf(repo, hash))
  return toFileDiff(await run(repo, [...range, ...DIFF_FLAGS, ...patchFlags(context), '--', ...paths(file)], { readOnly: true }))
}

async function rawWorkingDiff(repo: string, area: Area, file: FileChange, context: number): Promise<Buffer> {
  const flags = [...DIFF_FLAGS, ...patchFlags(context)]
  if (area === 'staged') return run(repo, ['diff', '--cached', ...flags, '--', ...paths(file)], { readOnly: true })
  if (file.status === 'untracked') {
    // A trailing slash is a nested repository, which has no text to show.
    if (file.path.endsWith('/')) return Buffer.alloc(0)
    return run(repo, ['diff', '--no-index', ...flags, '--', '/dev/null', file.path], { readOnly: true, allow: [1] })
  }
  // The usual diff of a conflicted file is a three-way one; show it against HEAD instead.
  const base = file.status === 'conflict' ? ['HEAD'] : []
  return run(repo, ['diff', ...flags, ...base, '--', ...paths(file)], { readOnly: true })
}

export async function workingDiff(repo: string, area: Area, file: FileChange, context: number): Promise<FileDiff> {
  return toFileDiff(await rawWorkingDiff(repo, area, file, context))
}

const diffId = (raw: Buffer) => createHash('sha1').update(raw).digest('hex')

/** Files that are not UTF-8 are read as Windows-1254 (Western European plus Turkish). */
function decode(raw: Buffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(raw)
  } catch {
    return new TextDecoder('windows-1254').decode(raw)
  }
}

export function toFileDiff(raw: Buffer): FileDiff {
  const { header, hunks, binary } = parseDiff(decode(raw))
  let left = MAX_DIFF_LINES
  const shown = []
  for (const hunk of hunks) {
    if (left <= 0) break
    shown.push(hunk.lines.length > left ? { ...hunk, lines: hunk.lines.slice(0, left) } : hunk)
    left -= hunk.lines.length
  }
  return {
    id: diffId(raw),
    binary,
    truncated: left < 0 || shown.length < hunks.length,
    hunks: shown,
    notes: header.filter((l) => /^(old mode|new mode|new file|deleted file|rename|copy|similarity)/.test(l)),
  }
}

const pathList = (files: string[]) => ({ input: files.join('\0') + '\0' })
const FROM_STDIN = ['--pathspec-from-file=-', '--pathspec-file-nul']

export async function stage(repo: string, files: FileChange[]): Promise<void> {
  if (files.length) await run(repo, ['add', '-A', ...FROM_STDIN], pathList(files.flatMap(paths)))
}

export async function unstage(repo: string, files: FileChange[]): Promise<void> {
  if (files.length) await run(repo, ['reset', '--quiet', ...FROM_STDIN], pathList(files.flatMap(paths)))
}

/** Stages one hunk of an unstaged diff, or unstages one hunk of a staged diff. */
export async function applyHunk(repo: string, area: Area, file: FileChange, index: number, expectedId: string, context: number): Promise<void> {
  if (file.status !== 'modified') throw new GitError('Only modified files can be staged by hunk.', null)
  const raw = await rawWorkingDiff(repo, area, file, context)
  if (diffId(raw) !== expectedId) throw new GitError('The file has changed since this diff was shown. Try again.', null)
  // latin1 maps every byte to one character and back, so the patch keeps the file's own encoding.
  const patch = Buffer.from(hunkPatch(parseDiff(raw.toString('latin1')), index), 'latin1')
  const reverse = area === 'staged' ? ['--reverse'] : []
  await run(repo, ['apply', '--cached', '--whitespace=nowarn', ...reverse, '-'], { input: patch })
}

export async function commit(repo: string, message: string, amend: boolean): Promise<void> {
  if (!message.trim()) throw new GitError('The commit message is empty.', null)
  await run(repo, ['commit', '--file=-', ...(amend ? ['--amend'] : [])], { input: message })
}
