import { useEffect, useState } from 'react'
import { CLONE, cloneSource, nameOf, SERVERS, withUser, type HostKind } from '../shared/hosts.ts'
import { t } from '../shared/strings.ts'
import type { Account, NewAccount, RemoteRepo, RepoInfo } from '../shared/types.ts'
import { messageOf } from './ErrorBar.tsx'
import { followOperation } from './followOperation.ts'
import type { OperationState } from './LogView.tsx'
import { Modal } from './Modal.tsx'

export function AddAccountDialog({ onAdded, onClose }: { onAdded: (account: Account) => void; onClose: () => void }) {
  const [form, setForm] = useState<NewAccount>({ kind: 'github', server: SERVERS.github, username: '', password: '' })
  const change = (part: Partial<NewAccount>) => setForm({ ...form, ...part })
  const other = form.kind === 'other'
  const ready = form.server.trim() && form.password.trim() && (!other || form.username.trim())
  const save = async () => onAdded(await window.gitree.addAccount(form))
  return (
    <Modal title={t.addAccount} saveLabel={t.addAccount} onSave={ready ? save : null} onClose={onClose}>
      <fieldset>
        <label>
          {t.serverKind}
          <select
            value={form.kind}
            onChange={(e) => {
              const kind = e.target.value as HostKind
              change({ kind, server: SERVERS[kind] })
            }}
          >
            {Object.entries(t.serverKinds).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t.server}
          <input value={form.server} placeholder="https://" spellCheck={false} onChange={(e) => change({ server: e.target.value })} />
        </label>
        {other && (
          <label>
            {t.username}
            <input value={form.username} spellCheck={false} onChange={(e) => change({ username: e.target.value })} />
          </label>
        )}
        <label>
          {other ? t.password : t.token}
          <input autoFocus type="password" autoComplete="off" value={form.password} onChange={(e) => change({ password: e.target.value })} />
        </label>
        <p className="hint">{t.tokenHints[form.kind]}</p>
        <p className="hint">{t.storedSafely}</p>
      </fieldset>
    </Modal>
  )
}

interface CloneProps {
  /** Without one, the user types the address. */
  repo?: RemoteRepo
  onCloned: (repo: RepoInfo) => void
  onClose: () => void
}

export function CloneDialog({ repo, onCloned, onClose }: CloneProps) {
  const [typed, setTyped] = useState('')
  // The address is judged when the user is done with it, not at every key.
  const [judged, setJudged] = useState(false)
  const [parent, setParent] = useState('')
  // null until the user changes the name that follows from the address.
  const [folder, setFolder] = useState<string | null>(null)
  const [accounts, setAccounts] = useState<Account[] | null>(null)
  const [chosen, setChosen] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [operation, setOperation] = useState<OperationState | null>(null)
  useEffect(() => {
    window.gitree.cloneFolder().then(setParent, (e) => setError(messageOf(e)))
  }, [])

  const address = repo?.url ?? typed.trim()
  const source = cloneSource(address)
  const name = folder ?? (source.kind === 'invalid' ? '' : nameOf(address))
  const server = !repo && source.kind === 'https' ? withUser(source.origin, source.username) : null
  useEffect(() => {
    setAccounts(null)
    setChosen(null)
    if (!server) return
    let current = true
    // Waits until the typing pauses.
    const timer = setTimeout(() => {
      window.gitree.accountsFor(server).then(
        (list) => current && setAccounts(list),
        (e) => current && setError(messageOf(e)),
      )
    }, 250)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [server])
  const account = accounts?.find((a) => a.id === chosen) ?? accounts?.[0]

  const clone = async () => {
    if (source.kind === 'invalid') {
      setJudged(true)
      return false
    }
    let cloned: RepoInfo | null = null
    const url = account && server ? withUser(address, account.username) : address
    const work = async () => {
      cloned = await window.gitree.clone({ url, parent, name: name.trim() })
    }
    const result = await followOperation(CLONE, t.clone, work, setOperation)
    if (cloned) return onCloned(cloned)
    setOperation(result)
    return false
  }

  const signIn = () => {
    if (source.kind === 'ssh') return t.signInSsh
    if (!accounts) return server ? t.loading : ''
    return account ? t.accountFrom(account.username, t.sources[account.source]) : t.signInNone
  }

  return (
    <Modal
      title={t.clone}
      subtitle={repo?.name}
      saveLabel={t.clone}
      error={error ?? (judged && source.kind === 'invalid' ? source.reason : null)}
      operation={operation}
      onCancel={() => void window.gitree.cancelClone()}
      onSave={parent && address && (name.trim() || source.kind === 'invalid') ? clone : null}
      onClose={onClose}
    >
      <fieldset>
        {!repo && (
          <>
            <label>
              {t.address}
              <input autoFocus value={typed} placeholder={t.addressHint} spellCheck={false} onChange={(e) => (setTyped(e.target.value), setJudged(false))} />
            </label>
            {accounts && accounts.length > 1 ? (
              <label>
                {t.signInAs}
                <select value={account!.id} onChange={(e) => setChosen(e.target.value)}>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {t.accountFrom(a.username, t.sources[a.source])}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <div className="field">
                <span>{t.signInAs}</span>
                <span className="folder">{signIn()}</span>
              </div>
            )}
          </>
        )}
        <div className="field">
          <span>{t.cloneInto}</span>
          <span className="folder" title={parent}>
            {parent}
          </span>
          <button type="button" onClick={() => void window.gitree.chooseFolder().then((picked) => picked && setParent(picked))}>
            {t.choose}
          </button>
        </div>
        <label>
          {t.folderName}
          <input value={name} spellCheck={false} onChange={(e) => setFolder(e.target.value)} />
        </label>
      </fieldset>
    </Modal>
  )
}
