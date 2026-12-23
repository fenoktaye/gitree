import { useEffect, useState } from 'react'
import { t } from '../shared/strings.ts'
import type { RepoInfo } from '../shared/types.ts'
import { CloneDialog } from './AccountDialogs.tsx'
import { RemoteList } from './RemoteList.tsx'

interface Props {
  active: boolean
  onBrowse: () => void
  onOpen: (path: string) => void
  onCloned: (repo: RepoInfo) => void
}

/** What a new tab shows: the repositories opened before, those on servers, and a way to open another. */
export function RepositoryList({ active, onBrowse, onOpen, onCloned }: Props) {
  const [recents, setRecents] = useState<RepoInfo[] | null>(null)
  const [place, setPlace] = useState<'local' | 'remote'>('local')
  const [cloning, setCloning] = useState(false)
  useEffect(() => {
    if (active) void window.gitree.recents().then(setRecents)
  }, [active])

  return (
    <main className="browser">
      <header>
        <h1>{t.repositories}</h1>
        <div className="segments">
          {(['local', 'remote'] as const).map((p) => (
            <button key={p} aria-pressed={p === place} onClick={() => setPlace(p)}>
              {t[p]}
            </button>
          ))}
        </div>
        <button onClick={() => setCloning(true)}>{t.dialog(t.clone)}</button>
        <button className="primary" onClick={onBrowse}>
          {t.open}
        </button>
      </header>
      {place === 'remote' ? (
        <RemoteList onOpen={onOpen} onCloned={onCloned} />
      ) : (
        <>
          {recents?.length === 0 && <p className="empty">{t.noRepositories}</p>}
          <ul>
            {recents?.map((r) => (
              <li key={r.path}>
                <button className="repo" onClick={() => onOpen(r.path)}>
                  <strong>{r.name}</strong>
                  <span>{r.path}</span>
                </button>
                <button
                  className="remove"
                  aria-label={t.removeFromList(r.name)}
                  title={t.removeHint}
                  onClick={() => void window.gitree.removeRecent(r.path).then(setRecents)}
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {cloning && <CloneDialog onCloned={onCloned} onClose={() => setCloning(false)} />}
    </main>
  )
}
