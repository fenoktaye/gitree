import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, resolve } from 'node:path'
import type { Identity, Remote, RemoteEdit, RepoSettings } from '../shared/types.ts'
import { GitError, read, run } from './exec.ts'

type Scope = '--global' | '--local'

// git config exits with 1 when a key is not set, and with 5 when there is nothing to unset.
const get = async (cwd: string, scope: Scope, key: string) =>
  (await read(cwd, ['config', scope, '--includes', '--get', key], { allow: [1] })).replace(/\r?\n$/, '')

const set = (cwd: string, scope: Scope, key: string, value: string) =>
  value ? run(cwd, ['config', scope, '--replace-all', key, value]) : run(cwd, ['config', scope, '--unset-all', key], { allow: [5] })

async function identity(cwd: string, scope: Scope): Promise<Identity> {
  const [name, email] = await Promise.all([get(cwd, scope, 'user.name'), get(cwd, scope, 'user.email')])
  return { name, email }
}

// One after the other: git locks the file while it writes.
async function saveIdentity(cwd: string, scope: Scope, { name, email }: Identity): Promise<void> {
  await set(cwd, scope, 'user.name', name.trim())
  await set(cwd, scope, 'user.email', email.trim())
}

export const globalIdentity = () => identity(homedir(), '--global')
export const saveGlobalIdentity = (value: Identity) => saveIdentity(homedir(), '--global', value)

export const gitVersion = async () => (await read(homedir(), ['--version'])).trim().replace(/^git version /, '')

async function remotes(repo: string): Promise<Remote[]> {
  const names = (await read(repo, ['remote'])).split('\n').filter(Boolean)
  // Read as written: `git remote get-url` would apply insteadOf rules.
  return Promise.all(names.map(async (name) => ({ name, url: (await get(repo, '--local', `remote.${name}.url`)).trim() })))
}

const excludeFile = async (repo: string) =>
  resolve(repo, (await read(repo, ['rev-parse', '--git-path', 'info/exclude'])).replace(/\r?\n$/, ''))

async function readExclude(repo: string): Promise<string> {
  try {
    return await readFile(await excludeFile(repo), 'utf8')
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return ''
    throw e
  }
}

export async function repoSettings(repo: string): Promise<RepoSettings> {
  const [local, global, list, ignore] = await Promise.all([identity(repo, '--local'), globalIdentity(), remotes(repo), readExclude(repo)])
  return { identity: local, globalIdentity: global, remotes: list, ignore }
}

/** Applies only what differs from `git`'s current state, so an unchanged form writes nothing. */
export async function saveRepoSettings(repo: string, next: { identity: Identity; remotes: RemoteEdit[]; ignore: string }): Promise<void> {
  const now = await repoSettings(repo)
  const edits = next.remotes.map((r) => ({ ...r, name: r.name.trim(), url: r.url.trim() }))
  if (edits.some((r) => !r.name || !r.url)) throw new GitError('Every remote needs a name and a URL.', null)
  // git would take the name but later read it as an option.
  const option = edits.find((r) => r.name.startsWith('-'))
  if (option) throw new GitError(`'${option.name}' is not a valid remote name`, null)
  if (new Set(edits.map((r) => r.name)).size < edits.length) throw new GitError('Two remotes have the same name.', null)

  const kept = new Set(edits.map((r) => r.original))
  for (const { name } of now.remotes) if (!kept.has(name)) await run(repo, ['remote', 'remove', '--', name])
  for (const { original, name, url } of edits) {
    const before = now.remotes.find((r) => r.name === original)
    if (!before) await run(repo, ['remote', 'add', '--', name, url])
    else {
      if (before.name !== name) await run(repo, ['remote', 'rename', '--', before.name, name])
      if (before.url !== url) await run(repo, ['remote', 'set-url', '--', name, url])
    }
  }
  if (now.identity.name !== next.identity.name.trim() || now.identity.email !== next.identity.email.trim()) {
    await saveIdentity(repo, '--local', next.identity)
  }
  if (now.ignore !== next.ignore) {
    const file = await excludeFile(repo)
    await mkdir(dirname(file), { recursive: true })
    await writeFile(file, next.ignore && !next.ignore.endsWith('\n') ? `${next.ignore}\n` : next.ignore)
  }
}
