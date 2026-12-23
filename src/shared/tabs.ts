import type { RepoInfo } from './types.ts'

export interface Tab {
  id: number
  /** null while the tab shows the repository list. */
  repo: RepoInfo | null
}

export interface Tabs {
  /** Never empty. */
  list: Tab[]
  active: number
  nextId: number
}

export type TabAction =
  | { type: 'restore'; repos: RepoInfo[]; active: string | null }
  | { type: 'new' }
  | { type: 'open'; repo: RepoInfo }
  | { type: 'close'; id: number }
  | { type: 'select'; id: number }
  | { type: 'step'; by: 1 | -1 }

export const NO_TABS: Tabs = { list: [{ id: 0, repo: null }], active: 0, nextId: 1 }

const append = (tabs: Tabs, repo: RepoInfo | null): Tabs => ({
  list: [...tabs.list, { id: tabs.nextId, repo }],
  active: tabs.nextId,
  nextId: tabs.nextId + 1,
})

export function tabsReducer(tabs: Tabs, action: TabAction): Tabs {
  const { list, active } = tabs
  switch (action.type) {
    case 'restore': {
      if (action.repos.length === 0) return tabs
      const restored = action.repos.map((repo, i) => ({ id: tabs.nextId + i, repo }))
      const chosen = restored.find((t) => t.repo.path === action.active) ?? restored[0]!
      return { list: restored, active: chosen.id, nextId: tabs.nextId + restored.length }
    }
    case 'new': {
      // One repository list is enough; asking for another shows the one that is open.
      const blank = list.find((t) => !t.repo)
      return blank ? { ...tabs, active: blank.id } : append(tabs, null)
    }
    case 'open': {
      const current = list.find((t) => t.id === active)!
      const existing = list.find((t) => t.repo?.path === action.repo.path)
      if (existing) return { ...tabs, list: current.repo ? list : list.filter((t) => t !== current), active: existing.id }
      if (current.repo) return append(tabs, action.repo)
      return { ...tabs, list: list.map((t) => (t === current ? { ...t, repo: action.repo } : t)) }
    }
    case 'close': {
      const at = list.findIndex((t) => t.id === action.id)
      if (at === -1) return tabs
      const rest = list.filter((t) => t.id !== action.id)
      if (rest.length === 0) return append({ ...tabs, list: [] }, null)
      return { ...tabs, list: rest, active: action.id === active ? rest[Math.min(at, rest.length - 1)]!.id : active }
    }
    case 'select':
      return list.some((t) => t.id === action.id) ? { ...tabs, active: action.id } : tabs
    case 'step': {
      const at = list.findIndex((t) => t.id === active)
      return { ...tabs, active: list[(at + action.by + list.length) % list.length]!.id }
    }
  }
}
