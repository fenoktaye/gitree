import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import * as config from '../src/main/config.ts'
import { snapshot } from '../src/main/git.ts'
import { sampleRepo } from './helpers.ts'

const globalFile = join(mkdtempSync(join(tmpdir(), 'gitree-config-')), 'gitconfig')
process.env.GIT_CONFIG_GLOBAL = globalFile

test('reads and writes the global author without touching other settings', async () => {
  writeFileSync(globalFile, '# yorum\n[alias]\n\tst = status\n')
  assert.deepEqual(await config.globalIdentity(), { name: '', email: '' })
  await config.saveGlobalIdentity({ name: 'Ali "A" Çelik', email: 'ali@example.com' })
  assert.deepEqual(await config.globalIdentity(), { name: 'Ali "A" Çelik', email: 'ali@example.com' })
  await config.saveGlobalIdentity({ name: 'Ali', email: '' })
  assert.deepEqual(await config.globalIdentity(), { name: 'Ali', email: '' })
  assert.match(readFileSync(globalFile, 'utf8'), /# yorum\n\[alias\]\n\tst = status/)
})

test('changes remotes, author and ignore rules of a repository', async () => {
  await config.saveGlobalIdentity({ name: 'Genel', email: 'genel@example.com' })
  const { path, git, write } = sampleRepo()
  const before = await config.repoSettings(path)
  assert.deepEqual(before.identity, { name: 'Ayşe Örnek', email: 'ayse@example.com' })
  assert.deepEqual(before.remotes, [{ name: 'origin', url: 'https://example.invalid/ornek.git' }])

  await config.saveRepoSettings(path, {
    identity: { name: '', email: '' },
    remotes: [
      { original: 'origin', name: 'sunucu', url: 'https://example.invalid/yeni.git' },
      { name: 'yedek', url: 'git@example.invalid:yedek.git' },
    ],
    ignore: '*.log',
  })
  const after = await config.repoSettings(path)
  assert.deepEqual(after.identity, { name: '', email: '' })
  assert.deepEqual(after.remotes.map((r) => [r.name, r.url]), [
    ['sunucu', 'https://example.invalid/yeni.git'],
    ['yedek', 'git@example.invalid:yedek.git'],
  ])
  write('a.log', 'x')
  const s = await snapshot(path)
  assert.deepEqual(s.status.unstaged, [])
  assert.equal(s.author, 'Genel <genel@example.com>')
  assert.equal(s.branches.find((b) => b.current)!.upstream, 'sunucu/main')

  await config.saveRepoSettings(path, { identity: after.identity, remotes: [], ignore: after.ignore })
  assert.equal(git('remote'), '')
})

test('refuses remotes git could not use, before changing any', async () => {
  const { path, git } = sampleRepo()
  const save = (remotes: { original?: string; name: string; url: string }[]) =>
    config.saveRepoSettings(path, { identity: { name: '', email: '' }, remotes, ignore: '' })
  await assert.rejects(save([{ name: 'a', url: '' }]), /needs a name and a URL/)
  await assert.rejects(save([{ name: 'a', url: 'x' }, { name: 'a', url: 'y' }]), /same name/)
  assert.equal(git('remote').trim(), 'origin')
  await assert.rejects(save([{ original: 'origin', name: 'origin', url: 'x' }, { name: '--mirror', url: 'y' }]), /not a valid remote name/)
})
