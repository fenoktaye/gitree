import { t } from '../shared/strings.ts'
import type { StashOptions } from '../shared/types.ts'
import { GitError, read, run } from './exec.ts'

const list = async (repo: string) => (await read(repo, ['stash', 'list', '--format=%H'])).split('\n').filter(Boolean)

export async function save(repo: string, { message, keepStaged, untracked }: StashOptions): Promise<void> {
  const before = (await list(repo)).length
  await run(repo, [
    'stash',
    'push',
    keepStaged ? '--keep-index' : '--no-keep-index',
    ...(untracked ? ['--include-untracked'] : []),
    ...(message.trim() ? [`--message=${message.trim()}`] : []),
  ])
  // git reports success when there was nothing to stash.
  if ((await list(repo)).length === before) throw new GitError(t.nothingToStash, null)
}

/** Applies a stash; with `drop` it is deleted afterwards, but only if it applied without conflicts. */
export async function apply(repo: string, hash: string, dropAfter: boolean): Promise<void> {
  await position(repo, hash)
  await run(repo, ['stash', 'apply', hash], { allOutput: true })
  if (dropAfter) await drop(repo, hash)
}

export async function drop(repo: string, hash: string): Promise<void> {
  await run(repo, ['stash', 'drop', `stash@{${await position(repo, hash)}}`])
}

/** Stashes are numbered from the newest, so a number seen earlier may mean another one by now. */
async function position(repo: string, hash: string): Promise<number> {
  const at = (await list(repo)).indexOf(hash)
  if (at === -1) throw new GitError(t.stashGone, null)
  return at
}
