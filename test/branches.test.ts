import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import * as branches from '../src/main/branches.ts'
import { snapshot } from '../src/main/git.ts'
import * as stash from '../src/main/stash.ts'
import { sampleRepo } from './helpers.ts'

process.env.GIT_CONFIG_GLOBAL = '/dev/null'

test('creates and deletes branches', async () => {
  const { path, git } = sampleRepo()
  await branches.createBranch(path, 'yeni/dal', '', true)
  assert.equal((await snapshot(path)).branch, 'yeni/dal')
  await branches.createBranch(path, 'eski', 'v0.1', false)
  assert.equal(git('rev-parse', 'eski'), git('rev-parse', 'v0.1^{commit}'))
  assert.equal((await snapshot(path)).branch, 'yeni/dal')
  await assert.rejects(branches.createBranch(path, 'x', 'yok', true), /No commit found for 'yok'/)
  await assert.rejects(branches.createBranch(path, 'a b', '', true), /not a valid branch name/)
  await assert.rejects(branches.createBranch(path, '-D', '', false), /not a valid branch name/)

  await assert.rejects(branches.deleteBranches(path, ['deneme'], false), /not fully merged/)
  await branches.deleteBranches(path, ['eski', 'feature/giris'], false)
  await branches.deleteBranches(path, ['deneme'], true)
  assert.deepEqual((await snapshot(path)).branches.map((b) => b.name), ['main', 'yeni/dal'])
})

test('merges branches and commits, and reports conflicts', async () => {
  const { path, git, write } = sampleRepo()
  await assert.rejects(branches.merge(path, { kind: 'branch', name: 'feature/giris' }, false), /Already up to date/)
  git('tag', 'deneme', 'v0.1^{commit}')
  await branches.merge(path, { kind: 'branch', name: 'deneme' }, false)
  assert.equal(git('log', '-1', '--format=%s').trim(), "Merge branch 'deneme'")

  await branches.createBranch(path, 'ileri', '', true)
  write('README.md', 'ileri\n')
  git('commit', '-qam', 'ileri')
  const tip = git('rev-parse', 'HEAD').trim()
  git('switch', '-q', 'main')
  await branches.merge(path, { kind: 'commit', hash: tip }, true)
  assert.equal(git('rev-list', '--parents', '-1', 'HEAD').trim().split(' ').length, 3)
  git('reset', '-q', '--hard', 'HEAD~1')
  await branches.merge(path, { kind: 'branch', name: 'ileri' }, false)
  assert.equal(git('rev-parse', 'HEAD').trim(), tip)

  git('switch', '-qc', 'yan', 'HEAD~1')
  write('README.md', 'yan\n')
  git('commit', '-qam', 'yan')
  await assert.rejects(branches.merge(path, { kind: 'branch', name: 'main' }, false), /CONFLICT.*README\.md/)
  assert.equal((await snapshot(path)).operation, 'merge')
})

test('stashes, applies and drops the right stash', async () => {
  const { path, git, write } = sampleRepo()
  git('stash', 'drop', '-q')
  write('yeni.txt', 'yeni\n')
  const only = { message: '', keepStaged: false, untracked: false }
  await assert.rejects(stash.save(path, only), /no changes to stash/)
  await stash.save(path, { ...only, message: '--yeni dosya', untracked: true })
  assert.equal(existsSync(join(path, 'yeni.txt')), false)
  const [first] = (await snapshot(path)).stashes
  assert.match(first!.name, /--yeni dosya$/)

  write('README.md', 'staged\n')
  git('add', 'README.md')
  write('uygulama.txt', 'değişti\n')
  await stash.save(path, { ...only, keepStaged: true })
  assert.equal(git('status', '--porcelain').trim(), 'M  README.md')
  const second = (await snapshot(path)).stashes[0]!

  await stash.apply(path, first!.hash, true)
  assert.equal(existsSync(join(path, 'yeni.txt')), true)
  assert.deepEqual((await snapshot(path)).stashes.map((s) => s.hash), [second.hash])
  await assert.rejects(stash.drop(path, first!.hash), /no longer exists/)

  git('add', '-A')
  git('commit', '-qm', 'farklı')
  write('uygulama.txt', 'bambaşka\n')
  git('commit', '-qam', 'bambaşka')
  await assert.rejects(stash.apply(path, second.hash, true), /CONFLICT/)
  assert.equal((await snapshot(path)).stashes.length, 1)
})
