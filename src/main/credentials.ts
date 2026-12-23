import { createHash } from 'node:crypto'
import { homedir } from 'node:os'
import { kindOf, serverOf } from '../shared/hosts.ts'
import { read, type SignIn } from './exec.ts'
import { userOf } from './hosting.ts'

export interface Login {
  origin: string
  username: string
}

export interface Secret extends Login {
  password: string
}

const sameUser = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()

/**
 * Lets git sign in with gitree's own accounts. The password goes through the environment:
 * arguments show up in process lists and logs. Each is tied to its server, so git cannot
 * hand it to another one, and other helpers are left out so that they do not keep a copy.
 */
export function signIn(secrets: Secret[], addresses: string[]): SignIn {
  const result: SignIn = { config: [], env: {} }
  const servers = new Map<string, { origin: string; username: string }>()
  for (const address of addresses) {
    const server = serverOf(address)
    if (server) servers.set(`${server.origin} ${server.username}`, server)
  }
  // Git lets the later entry win, so those for one user follow those for the whole server.
  const ordered = [...servers.values()].sort((a, b) => Number(a.username !== '') - Number(b.username !== ''))
  ordered.forEach(({ origin, username }, i) => {
    const secret = secrets.find((s) => s.origin === origin && (!username || sameUser(s.username, username)))
    if (!secret) return
    const key = `credential.${username ? origin.replace('://', `://${encodeURIComponent(username)}@`) : origin}.helper`
    result.config.push('-c', `${key}=`)
    result.config.push('-c', `${key}=!f() { test "$1" != get || printf 'username=%s\\npassword=%s\\n' "$GITREE_USERNAME_${i}" "$GITREE_PASSWORD_${i}"; }; f`)
    // The name as the address has it: git ignores an answer for another one.
    result.env[`GITREE_USERNAME_${i}`] = username || secret.username
    result.env[`GITREE_PASSWORD_${i}`] = secret.password
  })
  return result
}

/** Every address git uses for the remotes of a repository, after its insteadOf and pushurl settings. */
export async function remoteAddresses(repo: string): Promise<string[]> {
  const names = (await read(repo, ['remote'])).split('\n').filter(Boolean)
  const lists = await Promise.all(
    names.flatMap((name) => [[], ['--push']].map((push) => read(repo, ['remote', 'get-url', ...push, '--all', name]).catch(() => ''))),
  )
  return [...new Set(lists.join('\n').split(/\r?\n/).filter(Boolean))]
}

/** The sign-ins for some addresses: gitree's accounts, and saved ones that git would not find by itself. */
export async function signInTo(addresses: string[], secrets: Secret[]): Promise<SignIn> {
  const found = [...secrets]
  for (const address of addresses) {
    const server = serverOf(address)
    if (!server?.username || found.some((s) => s.origin === server.origin && sameUser(s.username, server.username))) continue
    if (await savedSecret(server)) continue
    const renamed = await renamedSecret(server)
    if (renamed) found.push(renamed)
  }
  return signIn(found, addresses)
}

export const signInFor = async (repo: string, secrets: Secret[]): Promise<SignIn> => signInTo(await remoteAddresses(repo), secrets)

/** Asks the credential helpers set up in git (keychain, Git Credential Manager, ...); never the user. */
export async function savedSecret({ origin, username }: Login): Promise<Secret | null> {
  const url = new URL(origin)
  const input = `protocol=${url.protocol.slice(0, -1)}\nhost=${url.host}\n${username ? `username=${username}\n` : ''}\n`
  // An empty GIT_ASKPASS also turns off core.askPass and SSH_ASKPASS.
  const env = { GIT_ASKPASS: '', GCM_INTERACTIVE: 'never' }
  // git fails when no helper has an answer.
  const text = await read(homedir(), ['credential', 'fill'], { input, env }).catch(() => '')
  const value = (key: string) => text.split(/\r?\n/).find((line) => line.startsWith(`${key}=`))?.slice(key.length + 1)
  const [user, password] = [value('username'), value('password')]
  return user && password ? { origin, username: user, password } : null
}

const owners = new Map<string, string>()

/**
 * Some tools save a token under a number or a made-up name. Helpers then find nothing for the
 * user in an address, although the token is that user's. Only the server can tell, and it is
 * asked before the token is used: a push must not go out under someone else's name.
 */
export async function renamedSecret({ origin, username }: Login, kind = kindOf(origin)): Promise<Secret | null> {
  if (kind === 'other') return null
  const saved = await savedSecret({ origin, username: '' })
  if (!saved) return null
  const key = createHash('sha256').update(`${origin} ${saved.password}`).digest('hex')
  const owner = owners.get(key) ?? (await userOf(kind, origin, saved.password).catch(() => null))
  if (owner === null) return null
  owners.set(key, owner)
  return sameUser(owner, username) ? { origin, username, password: saved.password } : null
}

/**
 * The sign-ins git has saved on this computer. Helpers cannot list what they hold, so the
 * well-known servers and those of the given addresses are asked about one by one.
 */
export async function savedLogins(addresses: string[]): Promise<Login[]> {
  const asked = new Map<string, Login>()
  for (const address of ['https://github.com', 'https://gitlab.com', 'https://bitbucket.org', ...addresses]) {
    const server = serverOf(address)
    if (!server) continue
    for (const username of new Set(['', server.username])) asked.set(`${server.origin} ${username}`, { origin: server.origin, username })
  }
  const found = new Map<string, Login>()
  for (const secret of await Promise.all([...asked.values()].map(savedSecret))) {
    if (secret) found.set(`${secret.origin} ${secret.username.toLowerCase()}`, { origin: secret.origin, username: secret.username })
  }
  return [...found.values()]
}
