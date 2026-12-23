import { access, rm } from 'node:fs/promises'
import { basename, dirname } from 'node:path'
import { cloneSource, serverOf } from '../shared/hosts.ts'
import { t } from '../shared/strings.ts'
import type { FetchOptions, PullOptions, PushOptions } from '../shared/types.ts'
import { branchRef } from './branches.ts'
import { signInFor, signInTo, type Secret } from './credentials.ts'
import { GitError, read, run, type SignIn } from './exec.ts'

/** Adds what to do about it to the errors git gives when it would have asked for a password. */
function explain(e: unknown): never {
  if (e instanceof GitError) {
    const asked = /could not read Password for '(https?:\/\/[^']+)'/.exec(e.message)
    const server = asked && serverOf(asked[1]!)
    if (server) throw new GitError(`${e.message}\n\n${t.httpsSignInAs(server.username, new URL(server.origin).host)}`, e.code)
    if (/could not read (Username|Password)|terminal prompts disabled|Authentication failed/.test(e.message)) {
      throw new GitError(`${e.message}\n\n${t.httpsSignIn}`, e.code)
    }
    if (/Permission denied \(|Host key verification failed/.test(e.message)) throw new GitError(`${e.message}\n\n${t.sshSignIn}`, e.code)
  }
  throw e
}

const network = (cwd: string, args: string[], signIn: SignIn) => run(cwd, args, { allOutput: true, signIn }).then(() => {}, explain)

/** Remote names come from the page; only those git knows are passed on. */
async function checkRemote(repo: string, name: string): Promise<string> {
  if (!(await read(repo, ['remote'])).split('\n').includes(name)) throw new GitError(`No such remote: ${name}`, null)
  return name
}

export async function fetch(repo: string, { remote, prune, tags }: FetchOptions, secrets: Secret[] = []): Promise<void> {
  const from = remote === null ? '--all' : await checkRemote(repo, remote)
  await network(repo, ['fetch', '--progress', ...(prune ? ['--prune'] : []), ...(tags ? ['--tags'] : []), from], await signInFor(repo, secrets))
}

export async function pull(repo: string, { remote, branch, rebase, mergeCommit }: PullOptions, secrets: Secret[] = []): Promise<void> {
  const how = rebase ? ['--rebase'] : ['--no-rebase', mergeCommit ? '--no-ff' : '--ff']
  const args = ['pull', '--progress', '--no-edit', ...how, await checkRemote(repo, remote), await branchRef(repo, branch)]
  await network(repo, args, await signInFor(repo, secrets))
}

export async function push(repo: string, { remote, branches, tags }: PushOptions, secrets: Secret[] = []): Promise<void> {
  if (!branches.length && !tags) throw new GitError(t.nothingToPush, null)
  await checkRemote(repo, remote)
  const refspecs: string[] = []
  for (const b of branches) refspecs.push(`${await branchRef(repo, b.local)}:${await branchRef(repo, b.remote)}`)
  await network(repo, ['push', '--progress', ...(tags ? ['--tags'] : []), remote, ...refspecs], await signInFor(repo, secrets))
  for (const b of branches) {
    if (!b.track) continue
    await run(repo, ['config', `branch.${b.local}.remote`, remote])
    await run(repo, ['config', `branch.${b.local}.merge`, `refs/heads/${b.remote}`])
  }
}

/** Clones into the folder `target`, which must not hold anything yet. */
export async function clone(url: string, target: string, secrets: Secret[] = []): Promise<void> {
  const source = cloneSource(url)
  if (source.kind === 'invalid') throw new GitError(source.reason, null)
  const existed = await access(target).then(() => true, () => false)
  try {
    await network(dirname(target), ['clone', '--progress', '--', url, basename(target)], await signInTo([url], secrets))
  } catch (e) {
    // git cleans up after itself, except when Windows ends it by force.
    if (!existed) await rm(target, { recursive: true, force: true })
    throw e
  }
}

/** Whether git is set up to rebase when it pulls into this branch. */
export async function pullRebases(repo: string, branch: string): Promise<boolean> {
  const get = async (key: string) => (await read(repo, ['config', '--get', key], { allow: [1] })).trim()
  const value = (await get(`branch.${branch}.rebase`)) || (await get('pull.rebase'))
  return value !== '' && !['false', 'no', 'off', '0'].includes(value.toLowerCase())
}

export async function resume(repo: string, operation: 'merge' | 'rebase', how: 'continue' | 'abort'): Promise<void> {
  await run(repo, [operation, `--${how}`])
}
