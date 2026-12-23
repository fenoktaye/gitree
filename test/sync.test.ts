import assert from 'node:assert/strict'
import { chmodSync, existsSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { test } from 'node:test'
import { asOperation } from '../src/main/exec.ts'
import { commit, snapshot, stage } from '../src/main/git.ts'
import * as branches from '../src/main/branches.ts'
import * as sync from '../src/main/sync.ts'
import type { LogEntry } from '../src/shared/types.ts'
import { emptyRepo, type TestRepo } from './helpers.ts'

process.env.GIT_CONFIG_GLOBAL = '/dev/null'

/** A server repository and two clones that share it. */
function clones(): { server: TestRepo; mine: TestRepo; other: TestRepo } {
  const server = emptyRepo('server')
  server.git('config', 'core.bare', 'true')
  const clone = (name: string) => {
    const repo = emptyRepo(name)
    repo.git('remote', 'add', 'origin', join(server.path, '.git'))
    return repo
  }
  const [mine, other] = [clone('mine'), clone('other')]
  mine.write('a.txt', 'bir\n')
  mine.git('add', '-A')
  mine.git('commit', '-qm', 'ilk')
  mine.git('push', '-q', 'origin', 'main')
  other.git('pull', '-q', 'origin', 'main')
  return { server, mine, other }
}

const save = (repo: TestRepo, file: string, text: string) => {
  repo.write(file, text)
  repo.git('add', '-A')
  repo.git('commit', '-qm', text.trim())
}
const PULL = { remote: 'origin', branch: 'main', rebase: false, mergeCommit: false }
const current = async (repo: TestRepo) => (await snapshot(repo.path)).branches.find((b) => b.current)!

test('pushes, tracks, fetches and pulls', async () => {
  const { server, mine, other } = clones()
  save(mine, 'b.txt', 'iki\n')
  mine.git('tag', 'v1')
  await sync.push(mine.path, { remote: 'origin', branches: [{ local: 'main', remote: 'main', track: true }], tags: true })
  assert.equal(server.git('rev-parse', 'main'), mine.git('rev-parse', 'main'))
  assert.equal(server.git('tag').trim(), 'v1')
  const b = await current(mine)
  assert.deepEqual([b.upstream, b.upstreamRemote, b.upstreamBranch, b.ahead], ['origin/main', 'origin', 'main', 0])

  other.git('branch', '-q', '--set-upstream-to=origin/main')
  await sync.fetch(other.path, { remote: null, prune: true, tags: true })
  assert.equal((await current(other)).behind, 1)
  await sync.pull(other.path, PULL)
  assert.equal(other.git('rev-parse', 'main'), mine.git('rev-parse', 'main'))
})

test('explains a rejected push', async () => {
  const { mine, other } = clones()
  save(mine, 'a.txt', 'benim\n')
  save(other, 'b.txt', 'onun\n')
  other.git('push', '-q', 'origin', 'main')
  await assert.rejects(
    sync.push(mine.path, { remote: 'origin', branches: [{ local: 'main', remote: 'main', track: true }], tags: false }),
    /rejected[\s\S]*fetch first/,
  )
  assert.equal((await current(mine)).upstream, undefined)
  await sync.pull(mine.path, { ...PULL, rebase: true })
  assert.equal(mine.git('rev-list', '--merges', '--count', 'HEAD').trim(), '0')
})

test('a pull with conflicts can be finished or aborted', async () => {
  for (const rebase of [false, true]) {
    const { mine, other } = clones()
    save(mine, 'a.txt', 'benim\n')
    save(other, 'a.txt', 'onun\n')
    other.git('push', '-q', 'origin', 'main')
    const before = mine.git('rev-parse', 'HEAD')
    const operation = rebase ? 'rebase' : 'merge'
    await assert.rejects(sync.pull(mine.path, { ...PULL, rebase }), /CONFLICT/)
    assert.equal((await snapshot(mine.path)).operation, operation)
    await sync.resume(mine.path, operation, 'abort')
    assert.equal((await snapshot(mine.path)).operation, null)
    assert.equal(mine.git('rev-parse', 'HEAD'), before)

    await assert.rejects(sync.pull(mine.path, { ...PULL, rebase }))
    mine.write('a.txt', 'ikisi\n')
    await stage(mine.path, (await snapshot(mine.path)).status.unstaged)
    if (rebase) await sync.resume(mine.path, 'rebase', 'continue')
    else await commit(mine.path, 'birleştir', false)
    assert.equal((await snapshot(mine.path)).operation, null)
    assert.equal(mine.git('show', 'HEAD:a.txt'), 'ikisi\n')
  }
})

test('checks out branches, remote branches and commits', async () => {
  const { mine, other } = clones()
  mine.git('switch', '-qc', 'özellik/bir')
  save(mine, 'c.txt', 'üç\n')
  mine.git('push', '-q', 'origin', 'özellik/bir')
  await branches.checkout(mine.path, { kind: 'branch', name: 'main' })
  assert.equal((await snapshot(mine.path)).branch, 'main')

  await sync.fetch(other.path, { remote: 'origin', prune: false, tags: false })
  await branches.checkout(other.path, { kind: 'remote', remoteBranch: 'origin/özellik/bir', name: 'bir', track: true })
  const b = await current(other)
  assert.deepEqual([b.name, b.upstream], ['bir', 'origin/özellik/bir'])
  await branches.checkout(other.path, { kind: 'commit', hash: other.git('rev-parse', 'main').trim() })
  assert.equal((await snapshot(other.path)).branch, null)

  other.write('c.txt', 'kaydedilmemiş\n')
  await assert.rejects(branches.checkout(other.path, { kind: 'branch', name: 'bir' }), /would be overwritten/)
  assert.equal(readFileSync(join(other.path, 'c.txt'), 'utf8'), 'kaydedilmemiş\n')
  await assert.rejects(branches.checkout(other.path, { kind: 'branch', name: '--orphan' }), /not a valid branch name/)
})

test('says how to sign in, and can be cancelled while a server does not answer', async () => {
  const { mine } = clones()
  const server = createServer((req, res) => {
    if (req.url!.startsWith('/kilitli')) res.writeHead(401, { 'WWW-Authenticate': 'Basic realm="x"' }).end()
  }).listen(0, '127.0.0.1')
  await new Promise((resolve) => server.once('listening', resolve))
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  mine.git('remote', 'add', 'kilitli', `${url}/kilitli.git`)
  mine.git('remote', 'add', 'sessiz', `${url}/sessiz.git`)
  const fetch = (remote: string) => sync.fetch(mine.path, { remote, prune: false, tags: false })
  await assert.rejects(fetch('kilitli'), /add an account for it/)

  const connected = new Promise((resolve) => server.once('request', resolve))
  const controller = new AbortController()
  const pending = assert.rejects(asOperation({ signal: controller.signal, onLog: () => {} }, () => fetch('sessiz')), /Cancelled/)
  await connected
  controller.abort()
  await pending
  assert.equal(existsSync(join(mine.path, '.git/index.lock')), false)
  server.closeAllConnections()
  server.close()
})

test('does not ask for a password through the program that started gitree', async (context) => {
  const { mine } = clones()
  const server = createServer((_req, res) => res.writeHead(401, { 'WWW-Authenticate': 'Basic realm="x"' }).end()).listen(0, '127.0.0.1')
  await new Promise((resolve) => server.once('listening', resolve))
  const before = process.env.GIT_ASKPASS
  context.after(() => {
    if (before === undefined) delete process.env.GIT_ASKPASS
    else process.env.GIT_ASKPASS = before
    server.closeAllConnections()
    server.close()
  })
  mine.git('remote', 'add', 'kilitli', `http://127.0.0.1:${(server.address() as AddressInfo).port}/kilitli.git`)
  mine.write('askpass.sh', '#!/bin/sh\ntouch asked\necho x\n')
  process.env.GIT_ASKPASS = join(mine.path, 'askpass.sh')
  chmodSync(process.env.GIT_ASKPASS, 0o755)
  const push = sync.push(mine.path, { remote: 'kilitli', branches: [{ local: 'main', remote: 'main', track: false }], tags: false })
  await assert.rejects(push, /add an account for it/)
  assert.equal(existsSync(join(mine.path, 'asked')), false)
})

test('logs the commands of an operation, with progress apart from lines', async () => {
  const { mine } = clones()
  save(mine, 'b.txt', 'iki\n')
  const log: LogEntry[] = []
  await asOperation({ signal: new AbortController().signal, onLog: (e) => log.push(e) }, () =>
    sync.push(mine.path, { remote: 'origin', branches: [{ local: 'main', remote: 'main', track: false }], tags: false }),
  )
  assert.deepEqual(log[0], { kind: 'command', text: 'git push --progress origin refs/heads/main:refs/heads/main' })
  assert.ok(log.some((e) => e.kind === 'line' && e.text.includes('main -> main')))
  assert.ok(log.some((e) => e.kind === 'progress' && e.text.startsWith('Writing objects')))
})
