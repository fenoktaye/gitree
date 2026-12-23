import { randomUUID } from 'node:crypto'
import { safeStorage } from 'electron'
import { kindOf, serverOf, type HostKind } from '../shared/hosts.ts'
import { t } from '../shared/strings.ts'
import type { Account, NewAccount } from '../shared/types.ts'
import { renamedSecret, savedLogins, savedSecret, type Secret } from './credentials.ts'
import { userOf } from './hosting.ts'
import { load, save } from './store.ts'

interface Stored {
  id: string
  kind: HostKind
  origin: string
  username: string
  /** Encrypted with a key the operating system keeps, in base64. */
  secret: string
}

function stored(): Stored[] {
  const data = load('accounts')
  if (!Array.isArray(data)) return []
  return data.filter((a): a is Stored => ['id', 'kind', 'origin', 'username', 'secret'].every((key) => typeof a?.[key] === 'string'))
}

const shown = ({ id, kind, origin, username }: Stored): Account => ({ id, kind, origin, username, source: 'gitree' })
export const accounts = (): Account[] => stored().map(shown)

async function encrypt(text: string): Promise<string> {
  // Without a keyring, Linux would use a key that everyone knows.
  const open = process.platform === 'linux' && safeStorage.getSelectedStorageBackend() === 'basic_text'
  if (open || !(await safeStorage.isAsyncEncryptionAvailable())) throw new Error(t.noSafeStorage)
  return (await safeStorage.encryptStringAsync(text)).toString('base64')
}

async function decrypt({ origin, username, secret }: Stored): Promise<Secret> {
  try {
    return { origin, username, password: (await safeStorage.decryptStringAsync(Buffer.from(secret, 'base64'))).result }
  } catch {
    throw new Error(t.accountUnreadable(username))
  }
}

export async function addAccount({ kind, server, username, password }: NewAccount): Promise<Account> {
  const address = server.trim()
  const origin = serverOf(address.includes('://') ? address : `https://${address}`)?.origin
  if (!origin) throw new Error(t.invalidServer)
  const secret = password.trim()
  // A line break would end the answer to git early.
  if (!secret || /[\x00-\x1f\x7f]/.test(secret + username)) throw new Error(t.invalidSecret)
  const name = kind === 'other' ? username.trim() : await userOf(kind, origin, secret)
  if (!name) throw new Error(t.usernameNeeded)
  const account: Stored = { id: randomUUID(), kind, origin, username: name, secret: await encrypt(secret) }
  const others = stored().filter((a) => a.origin !== origin || a.username.toLowerCase() !== name.toLowerCase())
  save('accounts', [...others, account])
  return shown(account)
}

export function removeAccount(id: string): Account[] {
  save('accounts', stored().filter((a) => a.id !== id))
  return accounts()
}

/** For git. One that cannot be read is left out: git then says that it could not sign in. */
export async function secrets(): Promise<Secret[]> {
  const results = await Promise.allSettled(stored().map(decrypt))
  return results.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []))
}

const device = new Map<string, Account>()

/** Sign-ins other git tools have saved. They stay where they are; gitree keeps no copy. */
export async function deviceAccounts(addresses: string[]): Promise<Account[]> {
  const logins = await savedLogins(addresses)
  device.clear()
  for (const { origin, username } of logins) {
    const id = `device:${origin}:${username}`
    device.set(id, { id, kind: kindOf(origin), origin, username, source: 'device' })
  }
  return [...device.values()]
}

/** Accounts git could use for an address: gitree's own first, then what git has saved for that server. */
export async function accountsFor(address: string): Promise<Account[]> {
  const server = serverOf(address)
  if (!server) return []
  const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()
  const own = accounts().filter((a) => a.origin === server.origin && (!server.username || same(a.username, server.username)))
  if (server.username && own.length) return own
  const saved = (await savedSecret(server)) ?? (server.username ? await renamedSecret(server) : null)
  if (!saved || own.some((a) => same(a.username, saved.username))) return own
  const { origin, username } = saved
  return [...own, { id: `device:${origin}:${username}`, kind: kindOf(origin), origin, username, source: 'device' }]
}

export async function secretOf(id: string): Promise<{ kind: HostKind; secret: Secret }> {
  const own = stored().find((a) => a.id === id)
  if (own) return { kind: own.kind, secret: await decrypt(own) }
  const saved = device.get(id)
  const secret = saved && (await savedSecret(saved))
  if (!secret) throw new Error(t.accountGone)
  return { kind: saved.kind, secret }
}
