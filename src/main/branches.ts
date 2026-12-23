import { t } from '../shared/strings.ts'
import type { CheckoutTarget, MergeSource } from '../shared/types.ts'
import { GitError, read, run } from './exec.ts'

/** The full name of a local branch, after checking that git can use it and will not read it as an option. */
export async function branchRef(repo: string, name: string): Promise<string> {
  const valid = !name.startsWith('-') && (await read(repo, ['check-ref-format', `refs/heads/${name}`]).then(() => true, () => false))
  if (!valid) throw new GitError(`'${name}' is not a valid branch name`, null)
  return `refs/heads/${name}`
}

function checkHash(hash: string): string {
  if (!/^[0-9a-f]{40,64}$/.test(hash)) throw new GitError('Invalid commit id', null)
  return hash
}

export async function checkout(repo: string, target: CheckoutTarget): Promise<void> {
  if (target.kind === 'commit') {
    await run(repo, ['switch', '--detach', checkHash(target.hash)])
    return
  }
  await branchRef(repo, target.name)
  if (target.kind === 'branch') await run(repo, ['switch', '--no-guess', target.name])
  else {
    const track = target.track ? '--track' : '--no-track'
    await run(repo, ['switch', track, '--create', target.name, `refs/remotes/${target.remoteBranch}`])
  }
}

/** Creates a branch at `start`, which can be anything that names a commit; empty means the current one. */
export async function createBranch(repo: string, name: string, start: string, checkOut: boolean): Promise<void> {
  await branchRef(repo, name)
  const from = start.trim() ? [await resolveCommit(repo, start.trim())] : []
  await run(repo, checkOut ? ['switch', '--no-track', '--create', name, ...from] : ['branch', '--no-track', name, ...from])
}

async function resolveCommit(repo: string, text: string): Promise<string> {
  const hash = (await read(repo, ['rev-parse', '--verify', '--quiet', '--end-of-options', `${text}^{commit}`], { allow: [1, 128] })).trim()
  if (!hash) throw new GitError(t.noSuchCommit(text), null)
  return hash
}

/** Without `force`, git keeps branches whose commits are not merged anywhere. */
export async function deleteBranches(repo: string, names: string[], force: boolean): Promise<void> {
  for (const name of names) await branchRef(repo, name)
  await run(repo, ['branch', '--delete', ...(force ? ['--force'] : []), '--', ...names])
}

export async function merge(repo: string, source: MergeSource, mergeCommit: boolean): Promise<void> {
  // Full names keep a tag of the same name out, but git would also put them in the message.
  const from =
    source.kind === 'commit' ? checkHash(source.hash) : source.kind === 'branch' ? await branchRef(repo, source.name) : `refs/remotes/${source.name}`
  const missing = await read(repo, ['rev-list', '--count', '--max-count=1', from, '^HEAD'])
  if (missing.trim() === '0') throw new GitError(t.alreadyMerged, null)
  await run(repo, ['merge', '--no-edit', mergeCommit ? '--no-ff' : '--ff', ...(await message(repo, source)), from], { allOutput: true })
}

/** The message git itself writes when it is given the short name. */
async function message(repo: string, source: MergeSource): Promise<string[]> {
  if (source.kind === 'commit') return []
  const current = (await read(repo, ['symbolic-ref', '--quiet', '--short', 'HEAD'], { allow: [1] })).trim() || 'HEAD'
  const what = source.kind === 'branch' ? 'branch' : 'remote-tracking branch'
  return ['-m', `Merge ${what} '${source.name}'${['main', 'master'].includes(current) ? '' : ` into ${current}`}`]
}
