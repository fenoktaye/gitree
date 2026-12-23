import { app } from 'electron'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { toSettings, type Settings } from '../shared/settings.ts'
import type { RepoInfo } from '../shared/types.ts'

const MAX_RECENTS = 30
const fileOf = (name: string) => join(app.getPath('userData'), `${name}.json`)

export function load(name: string): unknown {
  try {
    return JSON.parse(readFileSync(fileOf(name), 'utf8'))
  } catch {
    // Missing on first start; an unreadable file is not worth blocking the app for.
    return null
  }
}

export function save<T>(name: string, data: T): T {
  writeFileSync(fileOf(name), JSON.stringify(data, null, 2), { mode: 0o600 })
  return data
}

export function recents(): RepoInfo[] {
  const data = load('repositories')
  if (!Array.isArray(data)) return []
  return data.filter((r): r is RepoInfo => typeof r?.path === 'string' && typeof r?.name === 'string')
}

export const addRecent = (repo: RepoInfo) =>
  save('repositories', [repo, ...recents().filter((r) => r.path !== repo.path)].slice(0, MAX_RECENTS))

export const removeRecent = (path: string) => save('repositories', recents().filter((r) => r.path !== path))

let current: Settings | null = null
export const settings = (): Settings => (current ??= toSettings(load('settings')))
export const saveSettings = (next: Settings): Settings => (current = save('settings', toSettings(next)))

export interface SavedTabs {
  paths: string[]
  active: string | null
}

export function savedTabs(): SavedTabs {
  const data = load('tabs') as Partial<SavedTabs> | null
  const paths = Array.isArray(data?.paths) ? data.paths.filter((p) => typeof p === 'string') : []
  return { paths, active: typeof data?.active === 'string' ? data.active : null }
}

export const saveTabs = (tabs: SavedTabs) => save('tabs', tabs)
