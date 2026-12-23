import { t } from '../shared/strings.ts'
import { Icon } from './Icon.tsx'

export type Transfer = 'fetch' | 'pull' | 'push'
export type LocalAction = 'branch' | 'merge' | 'stash'

interface Props {
  changes: number
  ahead: number
  behind: number
  hasRemotes: boolean
  onCommit: () => void
  onTransfer: (kind: Transfer) => void
  onAction: (kind: LocalAction) => void
  onTerminal: () => void
  onSettings: () => void
}

const Badge = ({ count }: { count: number }) => (count > 0 ? <span className="badge">{count}</span> : null)

export const Toolbar = ({ changes, ahead, behind, hasRemotes, onCommit, onTransfer, onAction, onTerminal, onSettings }: Props) => (
  <div className="toolbar" role="toolbar" aria-label={t.repositoryActions}>
    <button onClick={onCommit}>
      <Icon name="commit" />
      {t.commit}
      <Badge count={changes} />
    </button>
    <div className="group">
      {(['pull', 'push', 'fetch'] as const).map((kind) => (
        <button key={kind} disabled={!hasRemotes} title={hasRemotes ? undefined : t.noRemotes} onClick={() => onTransfer(kind)}>
          <Icon name={kind} />
          {t[kind]}
          <Badge count={{ pull: behind, push: ahead, fetch: 0 }[kind]} />
        </button>
      ))}
    </div>
    <div className="group">
      {(['branch', 'merge', 'stash'] as const).map((kind) => (
        <button key={kind} onClick={() => onAction(kind)}>
          <Icon name={kind} />
          {t[kind]}
        </button>
      ))}
    </div>
    <button className="end" onClick={onTerminal}>
      <Icon name="terminal" />
      {t.terminal}
    </button>
    <button title={t.repoSettings} onClick={onSettings}>
      <Icon name="settings" />
      {t.settings}
    </button>
  </div>
)
