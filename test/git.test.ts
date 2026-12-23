import assert from 'node:assert/strict'
import { readFileSync, renameSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import * as git from '../src/main/git.ts'
import { layoutGraph } from '../src/shared/graph.ts'
import { emptyRepo, numbered, sampleRepo } from './helpers.ts'

const LOG = { scope: 'all', remotes: true, order: 'date', skip: 0, limit: 100 } as const

test('reads branches, tags, remotes, stashes and history', async () => {
  const repo = sampleRepo()
  const s = await git.snapshot(repo.path)
  assert.equal(s.branch, 'main')
  assert.equal(s.author, 'Ayşe Örnek <ayse@example.com>')
  assert.deepEqual(s.branches.map((b) => b.name), ['deneme', 'feature/giris', 'main'])
  const main = s.branches.find((b) => b.current)!
  assert.deepEqual([main.name, main.upstream, main.ahead, main.behind], ['main', 'origin/main', 1, 0])
  assert.deepEqual(s.remotes.map((r) => r.name), ['origin/main'])
  assert.equal(s.tags[0]!.hash, repo.git('rev-parse', 'v0.1^{commit}').trim())
  assert.match(s.stashes[0]!.name, /yarım kalan/)

  const all = await git.log(repo.path, LOG)
  assert.equal(all.length, 7)
  assert.equal(all[0]!.hash, s.head)
  assert.equal(all.find((c) => c.parents.length === 2)!.subject, "Merge branch 'feature/giris'")
  assert.equal(layoutGraph(all).length, 7)
  assert.equal((await git.log(repo.path, { ...LOG, scope: 'current' })).length, 6)
  assert.deepEqual(await git.log(repo.path, { ...LOG, skip: 2, limit: 2 }), all.slice(2, 4))
})

test('shows what a commit changed, for root and merge commits too', async () => {
  const repo = sampleRepo()
  const all = await git.log(repo.path, LOG)
  const files = async (hash: string) => (await git.commitDetail(repo.path, hash)).files.map((f) => [f.status, f.path])
  assert.deepEqual(await files(all.at(-1)!.hash), [['added', 'README.md'], ['added', 'uygulama.txt']])
  const merge = all.find((c) => c.parents.length === 2)!
  assert.deepEqual(await files(merge.hash), [['added', 'giris.txt']])
  const diff = await git.commitDiff(repo.path, merge.hash, { path: 'giris.txt', status: 'added' }, 3)
  assert.deepEqual(diff.hunks[0]!.lines.map((l) => l.kind + l.text), ['+giriş ekranı', '+parola alanı'])
})

test('works in a repository without commits', async () => {
  const repo = emptyRepo()
  assert.deepEqual(await git.log(repo.path, LOG), [])
  repo.write('a.txt', 'a\n')
  assert.equal((await git.snapshot(repo.path)).head, null)
  const file = { path: 'a.txt', status: 'untracked' } as const
  await git.stage(repo.path, [file])
  assert.deepEqual((await git.snapshot(repo.path)).status.staged, [{ path: 'a.txt', status: 'added' }])
  await git.unstage(repo.path, [file])
  assert.deepEqual((await git.snapshot(repo.path)).status, { staged: [], unstaged: [file] })
  await git.stage(repo.path, [file])
  await git.commit(repo.path, 'ilk\n\n# başlık değil', false)
  assert.equal(repo.git('log', '-1', '--format=%B').trim(), 'ilk\n\n# başlık değil')
})

test('stages awkward file names, renames and deletions', async () => {
  const repo = emptyRepo()
  repo.write('eski ad.txt', numbered(20))
  repo.write('silinecek.txt', 'x\n')
  repo.write('kalan.txt', 'x\n')
  repo.git('add', '-A')
  repo.git('commit', '--quiet', '-m', 'ilk')
  renameSync(join(repo.path, 'eski ad.txt'), join(repo.path, 'yeni çğş.txt'))
  rmSync(join(repo.path, 'silinecek.txt'))
  // A pattern to git, unless paths are taken literally.
  repo.write('*.txt', 'yıldız\n')
  repo.write('kalan.txt', 'y\n')
  let { status } = await git.snapshot(repo.path)
  await git.stage(repo.path, status.unstaged.filter((f) => f.path !== 'kalan.txt'))
  status = (await git.snapshot(repo.path)).status
  assert.deepEqual(status.unstaged, [{ path: 'kalan.txt', status: 'modified' }])
  assert.deepEqual(status.staged, [
    { path: '*.txt', status: 'added' },
    { path: 'silinecek.txt', status: 'deleted' },
    { path: 'yeni çğş.txt', status: 'renamed', origPath: 'eski ad.txt' },
  ])
  await git.unstage(repo.path, [status.staged[2]!])
  status = (await git.snapshot(repo.path)).status
  assert.deepEqual(status.staged.map((f) => f.path), ['*.txt', 'silinecek.txt'])
  assert.deepEqual(status.unstaged.map((f) => [f.status, f.path]), [
    ['deleted', 'eski ad.txt'],
    ['modified', 'kalan.txt'],
    ['untracked', 'yeni çğş.txt'],
  ])
})

test('stages and unstages a single hunk', async () => {
  const repo = emptyRepo()
  repo.git('config', 'diff.noprefix', 'true')
  repo.write('a.txt', numbered(40))
  repo.git('add', '-A')
  repo.git('commit', '--quiet', '-m', 'ilk')
  repo.write('a.txt', numbered(40, { 2: 'iki', 20: 'yirmi', 39: 'otuz dokuz' }))
  const file = { path: 'a.txt', status: 'modified' } as const
  const diff = await git.workingDiff(repo.path, 'unstaged', file, 3)
  assert.equal(diff.hunks.length, 3)
  await git.applyHunk(repo.path, 'unstaged', file, 1, diff.id, 3)
  assert.equal(repo.git('show', ':a.txt'), numbered(40, { 20: 'yirmi' }))
  await assert.rejects(git.applyHunk(repo.path, 'unstaged', file, 1, diff.id, 3), /changed since/)

  const again = await git.workingDiff(repo.path, 'unstaged', file, 3)
  await git.applyHunk(repo.path, 'unstaged', file, 1, again.id, 3)
  const staged = await git.workingDiff(repo.path, 'staged', file, 3)
  await git.applyHunk(repo.path, 'staged', file, 0, staged.id, 3)
  assert.equal(repo.git('show', ':a.txt'), numbered(40, { 39: 'otuz dokuz' }))
  assert.equal(readFileSync(join(repo.path, 'a.txt'), 'utf8'), numbered(40, { 2: 'iki', 20: 'yirmi', 39: 'otuz dokuz' }))
})

test('hunk staging keeps bytes that are not UTF-8, CRLF and a missing final newline', async () => {
  const repo = emptyRepo()
  const body = (first: string, last: string) => Buffer.from(`${first}\r\n${'x\r\n'.repeat(20)}${last}`, 'latin1')
  // 0xFD is ı in Windows-1254.
  repo.write('a.txt', body('eski', 'son'))
  repo.git('add', '-A')
  repo.git('commit', '--quiet', '-m', 'ilk')
  repo.write('a.txt', body('s\xfdra', 's\xfdn'))
  const file = { path: 'a.txt', status: 'modified' } as const
  const diff = await git.workingDiff(repo.path, 'unstaged', file, 3)
  assert.equal(diff.hunks[0]!.lines.find((l) => l.kind === '+')!.text, 'sıra\r')
  await git.applyHunk(repo.path, 'unstaged', file, 1, diff.id, 3)
  await git.commit(repo.path, 'ikinci', false)
  await git.stage(repo.path, [file])
  await git.commit(repo.path, 'üçüncü', false)
  assert.equal(repo.git('status', '--porcelain'), '')
})

test('diffs untracked, binary and conflicted files', async () => {
  const repo = sampleRepo()
  repo.write('yeni.txt', 'bir\niki\n')
  repo.write('resim.bin', Buffer.from([0, 1, 2, 0]))
  const untracked = (path: string) => git.workingDiff(repo.path, 'unstaged', { path, status: 'untracked' }, 3)
  assert.equal((await untracked('yeni.txt')).hunks[0]!.lines.length, 2)
  assert.equal((await untracked('resim.bin')).binary, true)

  repo.git('switch', '--quiet', '-c', 'yan', 'HEAD~1')
  repo.write('README.md', 'başka\n')
  repo.git('commit', '--quiet', '-am', 'yan')
  assert.throws(() => repo.git('merge', 'main'))
  const s = await git.snapshot(repo.path)
  assert.equal(s.operation, 'merge')
  const conflict = s.status.unstaged.find((f) => f.status === 'conflict')!
  assert.equal(conflict.path, 'README.md')
  assert.ok((await git.workingDiff(repo.path, 'unstaged', conflict, 3)).hunks.length > 0)
})

test('amends, and reports why a commit failed', async () => {
  const repo = sampleRepo()
  const count = () => repo.git('rev-list', '--count', 'HEAD').trim()
  const before = count()
  await git.commit(repo.path, 'Düzeltilmiş mesaj', true)
  assert.equal(count(), before)
  assert.equal(repo.git('log', '-1', '--format=%s').trim(), 'Düzeltilmiş mesaj')
  await assert.rejects(git.commit(repo.path, 'boş', false), /nothing to commit/)
  await assert.rejects(git.findRepo('/'), /not a git repository/)
})
