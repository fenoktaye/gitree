import { AsyncLocalStorage } from 'node:async_hooks'
import { spawn, type ChildProcess } from 'node:child_process'
import { existsSync } from 'node:fs'
import { delimiter } from 'node:path'
import { StringDecoder } from 'node:string_decoder'
import { t } from '../shared/strings.ts'
import type { LogEntry } from '../shared/types.ts'

export class GitError extends Error {
  readonly code: number | null
  constructor(message: string, code: number | null) {
    super(message)
    this.name = 'GitError'
    this.code = code
  }
}

// Desktop apps do not inherit the shell's PATH on macOS, and commit hooks often
// need tools from these folders.
const EXTRA_PATHS =
  process.platform === 'win32'
    ? ['C:\\Program Files\\Git\\cmd', 'C:\\Program Files (x86)\\Git\\cmd']
    : ['/opt/homebrew/bin', '/usr/local/bin']

function environment(): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env }
  // A GIT_DIR and the like from the launching shell would point at another repository.
  for (const key of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_PREFIX']) delete env[key]
  // An editor's terminal sets this to its own password prompt. git would wait for an answer
  // there, out of sight, while gitree seems to hang.
  delete env.GIT_ASKPASS
  const pathKey = Object.keys(env).find((k) => k.toUpperCase() === 'PATH') ?? 'PATH'
  const current = env[pathKey]?.split(delimiter) ?? []
  const extra = EXTRA_PATHS.filter((p) => !current.includes(p) && existsSync(p))
  env[pathKey] = [...current, ...extra].join(delimiter)
  env.LC_ALL = 'C.UTF-8'
  env.LANGUAGE = 'en'
  env.GIT_TERMINAL_PROMPT = '0'
  env.GIT_PAGER = 'cat'
  env.GIT_EDITOR = 'true'
  return env
}

// Settings that would change the output we parse, or run a program named by the
// repository just because it was opened.
const FIXED_CONFIG = [
  'core.fsmonitor=false',
  'core.quotepath=false',
  'i18n.logOutputEncoding=UTF-8',
  'log.showSignature=false',
  'diff.noprefix=false',
  'diff.mnemonicPrefix=false',
].flatMap((c) => ['-c', c])

// These get file names from us, which must not act as patterns. Others must not have the
// option: git passes it on to the commands it runs itself, and `git stash` then leaves
// untracked files behind because its own patterns stop working.
const TAKES_PATHS = new Set(['add', 'reset', 'diff', 'diff-tree'])

/** What git needs to sign in to a server; made by credentials.ts. */
export interface SignIn {
  config: string[]
  env: Record<string, string>
}

export interface RunOptions {
  signIn?: SignIn
  env?: Record<string, string>
  input?: string | Buffer
  /** Exit codes other than 0 that are not failures. */
  allow?: number[]
  /** Leaves the index lock alone; for commands that only read. */
  readOnly?: boolean
  /** Errors include stdout: that is where git describes conflicts. */
  allOutput?: boolean
}

interface Operation {
  signal: AbortSignal
  onLog: (entry: LogEntry) => void
}

const operations = new AsyncLocalStorage<Operation>()

/** Every git command that `task` runs to change something is logged, and ends when the signal aborts. */
export const asOperation = <T>(operation: Operation, task: () => Promise<T>): Promise<T> => operations.run(operation, task)

/** Splits output into lines; one ended by a carriage return is progress that the next line replaces. */
function lineReader(onLog: (entry: LogEntry) => void) {
  const decoder = new StringDecoder('utf8')
  let rest = ''
  const emit = (text: string, kind: 'line' | 'progress') => text.trim() && onLog({ kind, text })
  return {
    add(data: Buffer) {
      const parts = (rest + decoder.write(data)).split(/(\r\n|\r(?!$)|\n)/)
      rest = parts.pop()!
      for (let i = 0; i < parts.length; i += 2) emit(parts[i]!, parts[i + 1] === '\r' ? 'progress' : 'line')
    },
    end: () => emit(rest, 'line'),
  }
}

const quoted = (arg: string) => (/^[\w@%+=:,./{}^~-]+$/.test(arg) ? arg : `'${arg}'`)

const PROGRESS = /^(remote: )?(Enumerating|Counting|Compressing|Receiving|Resolving|Writing|Unpacking|Updating files|Total |Delta )/

const messageLines = (output: Buffer[]) =>
  Buffer.concat(output)
    .toString('utf8')
    .split(/[\r\n]+/)
    .filter((line) => line.trim() && !PROGRESS.test(line))
    .join('\n')

/** Ends git together with the ssh or http helpers it started. */
function killTree(child: ChildProcess): void {
  if (child.pid === undefined) return
  if (process.platform === 'win32') spawn('taskkill', ['/pid', String(child.pid), '/t', '/f'], { windowsHide: true })
  else {
    try {
      process.kill(-child.pid, 'SIGTERM')
    } catch {
      // It has just ended by itself.
    }
  }
}

export function run(cwd: string, args: string[], options: RunOptions = {}): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const env = { ...environment(), ...options.env, ...options.signIn?.env }
    const operation = options.readOnly ? undefined : operations.getStore()
    if (operation?.signal.aborted) return reject(new GitError(t.cancelled, null))
    if (options.readOnly) env.GIT_OPTIONAL_LOCKS = '0'
    const child = spawn('git', [...(TAKES_PATHS.has(args[0]!) ? ['--literal-pathspecs'] : []), ...FIXED_CONFIG, ...(options.signIn?.config ?? []), ...args], {
      cwd,
      env,
      windowsHide: true,
      // Its own process group can be ended as a whole. It also has no terminal, so ssh
      // fails instead of waiting for a password in the terminal gitree was started from.
      detached: operation !== undefined && process.platform !== 'win32',
    })
    const cancel = () => killTree(child)
    operation?.signal.addEventListener('abort', cancel)
    operation?.onLog({ kind: 'command', text: ['git', ...args].map(quoted).join(' ') })
    const out: Buffer[] = []
    const err: Buffer[] = []
    const readers = operation && [lineReader(operation.onLog), lineReader(operation.onLog)]
    child.stdout.on('data', (d: Buffer) => {
      out.push(d)
      readers?.[0]!.add(d)
    })
    child.stderr.on('data', (d: Buffer) => {
      err.push(d)
      readers?.[1]!.add(d)
    })
    child.on('error', (e: NodeJS.ErrnoException) => {
      if (e.code !== 'ENOENT') reject(e)
      else if (!existsSync(cwd)) reject(new GitError(`Folder not found: ${cwd}`, null))
      else reject(new GitError('git was not found. Install git 2.25 or later and restart gitree.', null))
    })
    child.on('close', (code) => {
      operation?.signal.removeEventListener('abort', cancel)
      readers?.forEach((r) => r.end())
      if (code !== 0 && operation?.signal.aborted) return reject(new GitError(t.cancelled, null))
      if (code === 0 || (code !== null && options.allow?.includes(code))) return resolve(Buffer.concat(out))
      // A failed merge explains itself on stdout, after unrelated fetch lines on stderr.
      const text = options.allOutput ? messageLines([...err, Buffer.from('\n'), ...out]) : messageLines(err) || messageLines(out)
      reject(new GitError(text || `git ${args[0]} failed (${code})`, code))
    })
    // git may exit before it has read everything; its exit code tells the story.
    child.stdin.on('error', () => {})
    child.stdin.end(options.input ?? '')
  })
}

export const read = async (cwd: string, args: string[], options: RunOptions = {}): Promise<string> =>
  (await run(cwd, args, { ...options, readOnly: true })).toString('utf8')

const MAX_TERMINAL_OUTPUT = 500_000

/** Runs a command the user typed, with their own configuration and in colour. Resolves to its exit code. */
export function runTyped(cwd: string, args: string[], signal: AbortSignal, onOutput: (text: string) => void, signIn?: SignIn): Promise<number | null> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return resolve(null)
    const env: NodeJS.ProcessEnv = { ...environment(), ...signIn?.env }
    // There is no editor here. Failing is better than going on with a message or a plan nobody
    // saw; only continuing is fine, since its message has been written before.
    const editor = args.includes('--continue') ? 'true' : 'false'
    env.GIT_EDITOR = editor
    env.GIT_SEQUENCE_EDITOR = editor
    const child = spawn('git', ['-c', 'color.ui=always', ...(signIn?.config ?? []), ...args], {
      cwd,
      env,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      detached: process.platform !== 'win32',
    })
    const cancel = () => killTree(child)
    signal.addEventListener('abort', cancel)

    let length = 0
    let pending = ''
    const flush = () => {
      if (pending) onOutput(pending)
      pending = ''
    }
    const timer = setInterval(flush, 50)
    for (const stream of [child.stdout, child.stderr]) {
      const decoder = new StringDecoder('utf8')
      stream.on('data', (d: Buffer) => {
        if (length > MAX_TERMINAL_OUTPUT) return
        length += d.length
        pending += decoder.write(d)
        if (length > MAX_TERMINAL_OUTPUT) {
          pending += `\n${t.outputCut}\n`
          cancel()
        }
      })
    }
    const finish = () => {
      clearInterval(timer)
      signal.removeEventListener('abort', cancel)
      flush()
    }
    child.on('error', (e) => {
      finish()
      reject(e)
    })
    child.on('close', (code) => {
      finish()
      resolve(code)
    })
  })
}
