import type { ReactNode } from 'react'
import { t } from '../shared/strings.ts'
import type { Ref, Snapshot } from '../shared/types.ts'
import { Icon, type IconName } from './Icon.tsx'
import type { View } from './Repository.tsx'

export interface SidebarItem extends Ref {
  kind: 'branch' | 'remote' | 'tag' | 'stash'
}

interface Props {
  snapshot: Snapshot
  view: View
  onView: (view: View) => void
  onReveal: (hash: string) => void
  /** A double click, or a right click, on something listed. */
  onActivate: (item: SidebarItem) => void
  onMenu: (item: SidebarItem) => void
}

const Section = ({ title, icon, count, children }: { title: string; icon: IconName; count: number; children: ReactNode }) => (
  <details open>
    <summary>
      <Icon name={icon} />
      {title}
    </summary>
    {count ? <ul>{children}</ul> : <p className="none">{t.none}</p>}
  </details>
)

export function Sidebar({ snapshot, view, onView, onReveal, onActivate, onMenu }: Props) {
  const { status, branches, tags, remotes, stashes } = snapshot
  const changes = status.staged.length + status.unstaged.length
  const refs = (kind: SidebarItem['kind'], list: Ref[]) =>
    list.map((r, i) => (
      <li key={`${r.name}:${i}`}>
        <button
          title={`${r.name}\n${kind === 'stash' ? t.applyStashHint : t.checkoutHint}`}
          onClick={() => onReveal(r.hash)}
          onDoubleClick={() => onActivate({ ...r, kind })}
          onContextMenu={() => onMenu({ ...r, kind })}
        >
          <span className="name">{r.name}</span>
        </button>
      </li>
    ))

  return (
    <nav className="sidebar" aria-label={t.repository}>
      <h2>{t.workspace}</h2>
      <ul>
        <li>
          <button aria-current={view === 'status'} onClick={() => onView('status')}>
            <Icon name="status" />
            <span className="name">{t.fileStatus}</span>
            {changes > 0 && <span className="badge">{changes}</span>}
          </button>
        </li>
        <li>
          <button aria-current={view === 'history'} onClick={() => onView('history')}>
            <Icon name="history" />
            <span className="name">{t.history}</span>
          </button>
        </li>
        <li>
          <button disabled title={t.notYet(t.search)}>
            <Icon name="search" />
            <span className="name">{t.search}</span>
          </button>
        </li>
      </ul>
      <Section title={t.branches} icon="branch" count={branches.length}>
        {branches.map((b) => (
          <li key={b.name}>
            <button
              className={b.current ? 'current' : ''}
              title={[b.upstream ? t.tracks(b.name, b.upstream) : b.name, ...(b.current ? [] : [t.checkoutHint])].join('\n')}
              onClick={() => onReveal(b.hash)}
              onDoubleClick={() => onActivate({ kind: 'branch', name: b.name, hash: b.hash })}
              onContextMenu={() => onMenu({ kind: 'branch', name: b.name, hash: b.hash })}
            >
              <span className="marker" aria-label={b.current ? t.currentBranch : undefined}>
                {b.current ? '●' : ''}
              </span>
              <span className="name">{b.name}</span>
              {b.ahead > 0 && <span className="badge" title={t.ahead(b.ahead)}>{b.ahead}↑</span>}
              {b.behind > 0 && <span className="badge" title={t.behind(b.behind)}>{b.behind}↓</span>}
            </button>
          </li>
        ))}
      </Section>
      <Section title={t.tags} icon="tag" count={tags.length}>{refs('tag', tags)}</Section>
      <Section title={t.remotes} icon="remote" count={remotes.length}>{refs('remote', remotes)}</Section>
      <Section title={t.stashes} icon="stash" count={stashes.length}>{refs('stash', stashes)}</Section>
    </nav>
  )
}
