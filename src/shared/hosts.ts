import { t } from './strings.ts'

export type HostKind = 'github' | 'gitlab' | 'other'

export const SERVERS: Record<HostKind, string> = { github: 'https://github.com', gitlab: 'https://gitlab.com', other: '' }

/** What the operation log of a clone goes by; other operations use the path of their repository. */
export const CLONE = 'clone'

/** A guess from the name, for servers the user has not described. */
export function kindOf(origin: string): HostKind {
  const { hostname } = new URL(origin)
  if (hostname === 'github.com' || /(^|\.)github\./.test(hostname)) return 'github'
  return /(^|\.)gitlab\./.test(hostname) ? 'gitlab' : 'other'
}

const LOOPBACK = ['localhost', '127.0.0.1', '[::1]']

/**
 * The server a password may be sent to, and the user name in the address. Null for anything
 * but https: ssh needs no password, and plain http would show it to the network.
 */
export function serverOf(address: string): { origin: string; username: string } | null {
  try {
    const url = new URL(address)
    if (url.protocol !== 'https:' && !(url.protocol === 'http:' && LOOPBACK.includes(url.hostname))) return null
    return { origin: url.origin, username: decodeURIComponent(url.username) }
  } catch {
    return null
  }
}

/** The same for every address of one repository, whether https or ssh. */
export function repositoryKey(address: string): string {
  const short = /^(?:[^@/]+@)?([^:/]+):(?!\/\/)(.+)$/.exec(address)
  let place = short ? `${short[1]}/${short[2]}` : address
  if (!short) {
    try {
      const url = new URL(address)
      // An ssh port says nothing about the web address.
      place = `${url.protocol === 'ssh:' ? url.hostname : url.host}/${url.pathname}`
    } catch {
      // A folder on this computer.
    }
  }
  return place.replace(/\/{2,}/g, '/').replace(/\/$/, '').replace(/\.git$/, '').toLowerCase()
}

export type CloneSource = { kind: 'https'; origin: string; username: string } | { kind: 'ssh' } | { kind: 'invalid'; reason: string }

/** How git reaches an address someone typed. Only what clones over https or ssh is let through. */
export function cloneSource(address: string): CloneSource {
  // The short form of ssh; a single letter before the colon is a Windows drive.
  if (/^([\w.-]+@)?\w[\w.-]+:(?!:|\/\/)[^\s-]\S*$/.test(address)) return { kind: 'ssh' }
  const invalid: CloneSource = { kind: 'invalid', reason: t.invalidAddress }
  if (!URL.canParse(address)) return invalid
  const url = new URL(address)
  if (url.pathname.length < 2 || /\s/.test(address)) return invalid
  // git would keep it in the repository's settings, for anyone to read.
  if (url.password) return { kind: 'invalid', reason: t.passwordInAddress }
  if (url.protocol === 'ssh:' && url.hostname) return { kind: 'ssh' }
  const server = serverOf(address)
  return server ? { kind: 'https', ...server } : invalid
}

/** The folder name git would choose. */
export const nameOf = (address: string) => /([^/:]+?)(\.git)?\/*$/.exec(address)?.[1] ?? ''

/** With the name in the address, git later picks the right one of several accounts on a server. */
export function withUser(address: string, username: string): string {
  const url = new URL(address)
  url.username = username
  return url.href
}
