import { withUser, type HostKind } from '../shared/hosts.ts'
import { t } from '../shared/strings.ts'
import type { Secret } from './credentials.ts'

export interface HostedRepo {
  /** With its owner, such as gitree/gitree. */
  name: string
  description: string
  private: boolean
  /** The https address to clone from. */
  url: string
}

const apiOf = (kind: HostKind, origin: string) => {
  if (kind === 'gitlab') return `${origin}/api/v4`
  return origin === 'https://github.com' ? 'https://api.github.com' : `${origin}/api/v3`
}

async function get(address: string, token: string): Promise<{ data: unknown; more: boolean }> {
  const { host } = new URL(address)
  let response: Response
  try {
    response = await fetch(address, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json', 'User-Agent': 'gitree' },
      // Following one could take the token to another server.
      redirect: 'error',
      signal: AbortSignal.timeout(20_000),
    })
  } catch (e) {
    const { cause, message } = e as Error
    throw new Error(t.serverUnreachable(host, cause instanceof Error ? cause.message : message))
  }
  if (response.status === 401) throw new Error(t.tokenRefused(host))
  if (!response.ok) throw new Error(t.serverError(host, response.status))
  const data = await response.json().catch(() => {
    throw new Error(t.serverError(host, response.status))
  })
  return { data, more: /rel="?next"?/.test(response.headers.get('link') ?? '') }
}

/** The name of the user a token belongs to; fails when the server refuses the token. */
export async function userOf(kind: HostKind, origin: string, token: string): Promise<string> {
  const user = (await get(`${apiOf(kind, origin)}/user`, token)).data as { login?: string; username?: string }
  const name = kind === 'github' ? user.login : user.username
  if (!name) throw new Error(t.serverError(new URL(origin).host, 200))
  return name
}

interface GitHubRepo {
  full_name: string
  description: string | null
  private: boolean
  clone_url: string
}

interface GitLabProject {
  path_with_namespace: string
  description: string | null
  visibility?: string
  http_url_to_repo: string
}

/** The repositories an account can reach, the most recently changed first. */
export async function reposOf(kind: HostKind, { origin, username, password }: Secret): Promise<HostedRepo[]> {
  if (kind === 'other') throw new Error(t.cannotList(new URL(origin).host))
  const list = kind === 'github' ? 'user/repos?sort=pushed' : 'projects?membership=true&order_by=last_activity_at'
  const repos: HostedRepo[] = []
  for (let page = 1, more = true; more; page++) {
    const answer = await get(`${apiOf(kind, origin)}/${list}&per_page=100&page=${page}`, password)
    more = answer.more
    if (kind === 'github') {
      for (const r of answer.data as GitHubRepo[]) {
        repos.push({ name: r.full_name, description: r.description ?? '', private: r.private, url: withUser(r.clone_url, username) })
      }
    } else {
      for (const r of answer.data as GitLabProject[]) {
        const url = withUser(r.http_url_to_repo, username)
        repos.push({ name: r.path_with_namespace, description: r.description ?? '', private: r.visibility !== 'public', url })
      }
    }
  }
  return repos
}
