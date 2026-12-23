import { useCallback, useEffect, useState } from 'react'
import { t } from '../shared/strings.ts'
import type { Account, RemoteRepo, RepoInfo } from '../shared/types.ts'
import { AddAccountDialog, CloneDialog } from './AccountDialogs.tsx'
import { ErrorBar, messageOf } from './ErrorBar.tsx'
import { Modal } from './Modal.tsx'

interface Props {
  onOpen: (path: string) => void
  onCloned: (repo: RepoInfo) => void
}

type Dialog = { kind: 'add' } | { kind: 'remove'; account: Account } | { kind: 'clone'; repo: RemoteRepo }

const hostOf = (account: Account) => new URL(account.origin).host

/** The accounts gitree and git know on this computer, and the repositories of the chosen one. */
export function RemoteList({ onOpen, onCloned }: Props) {
  const [own, setOwn] = useState<Account[]>([])
  const [device, setDevice] = useState<Account[] | null>(null)
  const [chosen, setChosen] = useState(() => localStorage.getItem('account'))
  const [error, setError] = useState<string | null>(null)
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const fail = (e: unknown) => setError(messageOf(e))

  // Goes up on every refresh, so the repositories are read again too.
  const [round, setRound] = useState(0)

  const load = useCallback(() => {
    setRound((n) => n + 1)
    setDevice(null)
    window.gitree.accounts().then(setOwn, fail)
    window.gitree.deviceAccounts().then(setDevice, (e) => {
      setDevice([])
      fail(e)
    })
  }, [])
  useEffect(load, [load])

  // The same user in both places is one account; gitree's own is the one git gets.
  const known = new Set(own.map((a) => `${a.origin} ${a.username.toLowerCase()}`))
  const accounts = [...own, ...(device ?? []).filter((a) => !known.has(`${a.origin} ${a.username.toLowerCase()}`))]
  const account = accounts.find((a) => a.id === chosen)
  const choose = (id: string) => {
    localStorage.setItem('account', id)
    setChosen(id)
  }

  return (
    <>
      <header>
        <h2>{t.accounts}</h2>
        <button onClick={load} disabled={!device}>
          {t.refresh}
        </button>
        <button onClick={() => setDialog({ kind: 'add' })}>{t.dialog(t.addAccount)}</button>
      </header>
      <ErrorBar error={error} onDismiss={() => setError(null)} />
      <ul className="accounts" aria-label={t.accounts}>
        {accounts.map((a) => (
          <li key={a.id}>
            <button className="repo" aria-pressed={a.id === chosen} onClick={() => choose(a.id)}>
              <strong>{a.username}</strong>
              <span>
                {hostOf(a)} · {t.sources[a.source]}
              </span>
            </button>
            {a.source === 'gitree' && (
              <button className="remove" aria-label={t.removeAccountOf(a.username)} title={t.removeAccount} onClick={() => setDialog({ kind: 'remove', account: a })}>
                ×
              </button>
            )}
          </li>
        ))}
      </ul>
      {!device && <p className="hint">{t.searchingDevice}</p>}
      {device && accounts.length === 0 && <p className="empty">{t.noAccounts}</p>}
      {account && <AccountRepos key={`${account.id} ${round}`} account={account} onOpen={onOpen} onClone={(repo) => setDialog({ kind: 'clone', repo })} />}

      {dialog?.kind === 'add' && (
        <AddAccountDialog
          onClose={() => setDialog(null)}
          onAdded={(added) => {
            choose(added.id)
            window.gitree.accounts().then(setOwn, fail)
          }}
        />
      )}
      {dialog?.kind === 'remove' && (
        <Modal
          title={t.removeAccount}
          subtitle={`${dialog.account.username} · ${hostOf(dialog.account)}`}
          saveLabel={t.removeAccount}
          onClose={() => setDialog(null)}
          onSave={async () => setOwn(await window.gitree.removeAccount(dialog.account.id))}
        >
          <p>{t.removeAccountHint}</p>
        </Modal>
      )}
      {dialog?.kind === 'clone' && <CloneDialog repo={dialog.repo} onCloned={onCloned} onClose={() => setDialog(null)} />}
    </>
  )
}

interface ReposProps {
  account: Account
  onOpen: (path: string) => void
  onClone: (repo: RemoteRepo) => void
}

function AccountRepos({ account, onOpen, onClone }: ReposProps) {
  const [repos, setRepos] = useState<RemoteRepo[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [filter, setFilter] = useState('')
  useEffect(() => {
    let current = true
    window.gitree.accountRepos(account.id).then(
      (list) => current && setRepos(list),
      (e) => current && setError(messageOf(e)),
    )
    return () => {
      current = false
    }
  }, [account.id])

  if (error !== null) return <ErrorBar error={error} />
  if (!repos) return <p className="empty">{t.loading}</p>
  const wanted = filter.trim().toLowerCase()
  const shown = repos.filter((r) => `${r.name} ${r.description}`.toLowerCase().includes(wanted))
  return (
    <>
      <input className="filter" type="search" aria-label={t.filterRepositories} placeholder={t.filterRepositories} value={filter} onChange={(e) => setFilter(e.target.value)} />
      {shown.length === 0 && <p className="empty">{t.noMatches}</p>}
      <ul aria-label={t.repositories}>
        {shown.map((r) => (
          <li key={r.url}>
            <div className="repo">
              <strong>{r.name}</strong>
              {r.private && <em className="label">{t.privateRepository}</em>}
              {r.local && (
                <em className="label local" title={r.local}>
                  {t.onThisComputer}
                </em>
              )}
              <span>{r.description}</span>
            </div>
            {r.local ? <button onClick={() => onOpen(r.local!)}>{t.openRepository}</button> : <button onClick={() => onClone(r)}>{t.dialog(t.clone)}</button>}
          </li>
        ))}
      </ul>
    </>
  )
}
