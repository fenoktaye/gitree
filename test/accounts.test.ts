import assert from 'node:assert/strict'
import { chmodSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { remoteAddresses, renamedSecret, savedLogins, savedSecret, signIn } from '../src/main/credentials.ts'
import { asOperation, runTyped } from '../src/main/exec.ts'
import { reposOf, userOf } from '../src/main/hosting.ts'
import * as sync from '../src/main/sync.ts'
import { cloneSource, kindOf, nameOf, repositoryKey, serverOf } from '../src/shared/hosts.ts'
import type { LogEntry } from '../src/shared/types.ts'
import { sampleRepo } from './helpers.ts'
import { gitServer, ODD_TOKEN, TOKEN } from './server.ts'

// Keeps the developer's own saved passwords out of the tests.
const folder = mkdtempSync(join(tmpdir(), 'gitree-hesap-'))
const config = join(folder, 'gitconfig')
writeFileSync(config, '')
process.env.GIT_CONFIG_GLOBAL = config
process.env.GIT_CONFIG_NOSYSTEM = '1'

test('sends passwords only over https, and recognises services and repositories', () => {
  assert.deepEqual(serverOf('https://ay%40se@GitHub.com/a/b.git'), { origin: 'https://github.com', username: 'ay@se' })
  for (const address of ['http://example.com/a', 'git@github.com:a/b.git', 'ssh://git@github.com/a', 'file:///a', '--upload-pack=x', '']) assert.equal(serverOf(address), null)
  assert.deepEqual(['https://github.com', 'https://gitlab.ornek.com', 'https://notgithub.com', 'https://bitbucket.org'].map(kindOf), ['github', 'gitlab', 'other', 'other'])
  const same = ['https://ayse@github.com/Ekip/Uygulama.git', 'git@github.com:ekip/uygulama.git', 'ssh://git@github.com:22/ekip/uygulama', 'https://github.com/ekip/uygulama/']
  assert.deepEqual([...new Set(same.map(repositoryKey))], ['github.com/ekip/uygulama'])
})

test('tells https and ssh addresses from what must not reach git', () => {
  const kind = (address: string) => cloneSource(address).kind
  assert.deepEqual(cloneSource('https://ayse@github.com/a/b'), { kind: 'https', origin: 'https://github.com', username: 'ayse' })
  for (const address of ['git@github.com:a/b.git', 'takma-ad:a/b', 'ssh://git@example.com:2222/a/b.git']) assert.equal(kind(address), 'ssh', address)
  const refused = ['', 'github.com', 'https://github.com', 'http://example.com/a.git', 'file:///a/b', '/a/b', 'C:\\a', 'C:/a', 'ext::sh -c id', 'ext::sh', '--upload-pack=x', '-oProxyCommand=x:a', 'git@-x:a', 'https://a.com/b c']
  for (const address of refused) assert.equal(kind(address), 'invalid', address)
  const withPassword = cloneSource('https://ayse:gizli@github.com/a/b')
  assert.match(withPassword.kind === 'invalid' ? withPassword.reason : '', /password out of the address/)
  assert.deepEqual(['https://x.com/a/b.git', 'https://x.com/a/b/', 'git@x.com:b.git', 'x.com:a/b.c'].map(nameOf), ['b', 'b', 'b', 'b.c'])
})

test('clones over ssh', async (context) => {
  const repo = sampleRepo()
  // Stands in for ssh: runs here what would run on the server.
  const ssh = join(folder, 'ssh.sh')
  writeFileSync(ssh, `#!/bin/sh\necho "$@" > "${folder}/ssh-args"\nfor command; do :; done\neval "$command"\n`)
  chmodSync(ssh, 0o755)
  Object.assign(process.env, { GIT_SSH: ssh, GIT_SSH_VARIANT: 'simple' })
  context.after(() => {
    delete process.env.GIT_SSH
    delete process.env.GIT_SSH_VARIANT
  })
  const target = join(mkdtempSync(join(folder, 'ssh-')), 'depo')
  await sync.clone(`git@example.com:${repo.path}/.git`, target, [{ origin: 'https://example.com', username: 'ayse', password: ODD_TOKEN }])
  assert.equal(existsSync(join(target, 'README.md')), true)
  assert.match(readFileSync(join(folder, 'ssh-args'), 'utf8'), /^git@example\.com git-upload-pack/)
})

test('clones and fetches with an account, without showing its password', async (context) => {
  const server = await gitServer()
  context.after(server.close)
  const url = `${server.origin.replace('//', '//ayse@')}/ekip/uygulama.git`
  const target = join(mkdtempSync(join(folder, 'klon-')), 'uygulama')
  const log: LogEntry[] = []
  const logged = (task: () => Promise<void>) => asOperation({ signal: new AbortController().signal, onLog: (e) => log.push(e) }, task)

  await assert.rejects(sync.clone(url, target), /add an account for it/)
  assert.equal(existsSync(target), false)
  const wrong = [{ origin: server.origin, username: 'mehmet', password: ODD_TOKEN }, { origin: 'https://example.com', username: 'ayse', password: ODD_TOKEN }]
  await assert.rejects(sync.clone(url, target, wrong), /add an account for it/)
  await assert.rejects(sync.clone('ext::sh -c id', target), /starts with https/)

  const secrets = [...wrong, { origin: server.origin, username: 'Ayse', password: ODD_TOKEN }]
  await logged(() => sync.clone(url, target, secrets))
  assert.equal(existsSync(join(target, 'README.md')), true)
  assert.deepEqual(await remoteAddresses(target), [url])
  await logged(() => sync.fetch(target, { remote: null, prune: false, tags: false }, secrets))
  assert.ok(log.length > 1)
  assert.doesNotMatch(JSON.stringify(log), /gizli|GITREE_|credential/)
  let output = ''
  const typed = await runTyped(target, ['ls-remote', 'origin'], new AbortController().signal, (text) => (output += text), signIn(secrets, [url]))
  assert.equal(typed, 0)
  assert.match(output, /refs\/heads\/main/)
})

test('offers a password to no other server, and picks the account the address names', () => {
  const secrets = ['bir', 'iki'].map((username) => ({ origin: 'https://github.com', username, password: `parola-${username}` }))
  const { config, env } = signIn(secrets, ['https://iki@github.com/a.git', 'https://github.com/b.git', 'https://üç@github.com/c.git', 'https://example.com/d.git'])
  assert.deepEqual(Object.values(env), ['bir', 'parola-bir', 'iki', 'parola-iki'])
  assert.deepEqual(config.filter((c) => c.endsWith('=')), ['credential.https://github.com.helper=', 'credential.https://iki@github.com.helper='])
  assert.doesNotMatch(config.join(), /parola/)
})

test('lists the sign-ins git has saved, and only asks its helpers', async () => {
  const helper = join(folder, 'helper.sh')
  const asked = join(folder, 'asked')
  writeFileSync(helper, `#!/bin/sh\ntest "$1" = get || exit 0\ncat > "${folder}/in"\ngrep -q host=github.com "${folder}/in" || exit 0\nprintf 'username=ayse\\npassword=saklanan\\n'\n`)
  writeFileSync(join(folder, 'askpass.sh'), `#!/bin/sh\ntouch "${asked}"\necho x\n`, { mode: 0o755 })
  writeFileSync(config, `[credential]\n\thelper = "!sh '${helper}'"\n[core]\n\taskPass = ${join(folder, 'askpass.sh')}\n`)
  try {
    assert.deepEqual(await savedSecret({ origin: 'https://github.com', username: '' }), { origin: 'https://github.com', username: 'ayse', password: 'saklanan' })
    assert.equal(await savedSecret({ origin: 'https://example.com', username: 'ayse' }), null)
    assert.equal(existsSync(asked), false)
  } finally {
    writeFileSync(config, '')
  }
  assert.deepEqual(await savedLogins(['https://ayse@example.com/a.git', 'git@example.com:a.git']), [])
})

test('uses a token saved under another name only for the user it belongs to', async (context) => {
  const server = await gitServer()
  context.after(() => {
    server.close()
    writeFileSync(config, '')
  })
  // Like the macOS keychain: finds nothing when asked for another name.
  const helper = join(folder, 'numara.sh')
  writeFileSync(helper, `#!/bin/sh\ntest "$1" = get || exit 0\nif grep '^username=' | grep -qv '=7151$'; then exit 0; fi\nprintf 'username=7151\\npassword=${TOKEN}\\n'\n`)
  writeFileSync(config, `[credential]\n\thelper = "!sh '${helper}'"\n`)
  const login = { origin: server.origin, username: 'ayse' }
  const url = `${server.origin.replace('//', '//ayse@')}/ekip/uygulama.git`
  const target = join(mkdtempSync(join(folder, 'ad-')), 'uygulama')
  assert.equal(await savedSecret(login), null)
  await assert.rejects(sync.clone(url, target), /asks for the user ayse[\s\S]*add an account for it/)

  const found = await renamedSecret(login, 'gitlab')
  assert.deepEqual(found, { ...login, password: TOKEN })
  assert.equal(await renamedSecret({ ...login, username: 'mehmet' }, 'gitlab'), null)
  assert.equal(await renamedSecret(login, 'other'), null)
  await sync.clone(url, target, [found!])
  assert.equal(existsSync(join(target, 'README.md')), true)
})

test('lists every page of repositories, and explains a refused token', async (context) => {
  const server = await gitServer()
  context.after(server.close)
  assert.equal(await userOf('gitlab', server.origin, TOKEN), 'ayse')
  await assert.rejects(userOf('gitlab', server.origin, 'yanlis'), /did not accept the token/)
  const secret = { origin: server.origin, username: 'ayse', password: TOKEN }
  const repos = await reposOf('gitlab', secret)
  assert.equal(repos.length, 101)
  assert.deepEqual(repos[0], { name: 'ekip/uygulama', description: 'Açıklama', private: true, url: `${server.origin.replace('//', '//ayse@')}/ekip/uygulama.git` })
  assert.equal(repos.at(-1)!.name, 'ekip/son')
  await assert.rejects(reposOf('other', secret), /cannot list/)
})

test('does not follow a server that sends the token elsewhere', async (context) => {
  let reached = false
  const other = createServer((_req, res) => {
    reached = true
    res.end('{"username":"x"}')
  }).listen(0, '127.0.0.1')
  await new Promise((resolve) => other.once('listening', resolve))
  const first = createServer((_req, res) => res.writeHead(302, { Location: `http://127.0.0.1:${(other.address() as AddressInfo).port}/` }).end()).listen(0, '127.0.0.1')
  await new Promise((resolve) => first.once('listening', resolve))
  context.after(() => [first, other].forEach((s) => (s.closeAllConnections(), s.close())))
  await assert.rejects(userOf('gitlab', `http://127.0.0.1:${(first.address() as AddressInfo).port}`, TOKEN), /could not be reached/)
  assert.equal(reached, false)
})
