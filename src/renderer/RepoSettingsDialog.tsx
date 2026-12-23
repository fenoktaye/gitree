import { useCallback, useEffect, useRef, useState } from 'react'
import { t } from '../shared/strings.ts'
import type { Identity, RemoteEdit, RepoInfo } from '../shared/types.ts'
import { messageOf } from './ErrorBar.tsx'
import { Icon } from './Icon.tsx'
import { Modal } from './Modal.tsx'

interface Props {
  repo: RepoInfo
  onSaved: () => void
  onClose: () => void
}

interface Form {
  identity: Identity
  globalIdentity: Identity
  useGlobal: boolean
  remotes: (RemoteEdit & { key: number })[]
  ignore: string
}

export function RepoSettingsDialog({ repo, onSaved, onClose }: Props) {
  const [form, setForm] = useState<Form | null>(null)
  const [error, setError] = useState<string | null>(null)
  const nextKey = useRef(0)

  const load = useCallback(async () => {
    const s = await window.gitree.repoSettings(repo.path)
    setForm({
      identity: s.identity,
      globalIdentity: s.globalIdentity,
      useGlobal: !s.identity.name && !s.identity.email,
      remotes: s.remotes.map((r) => ({ ...r, original: r.name, key: nextKey.current++ })),
      ignore: s.ignore,
    })
  }, [repo.path])
  useEffect(() => {
    load().catch((e) => setError(messageOf(e)))
  }, [load])

  const change = (part: Partial<Form>) => setForm((f) => f && { ...f, ...part })

  const save = async () => {
    const { useGlobal, identity, remotes, ignore } = form!
    try {
      await window.gitree.saveRepoSettings(repo.path, {
        identity: useGlobal ? { name: '', email: '' } : identity,
        remotes: remotes.map(({ key: _, ...r }) => r),
        ignore,
      })
    } catch (e) {
      // Some of the remotes may have been changed before the failure, so names are matched again.
      const now = new Set((await window.gitree.repoSettings(repo.path)).remotes.map((r) => r.name))
      change({
        remotes: remotes.map(({ original, ...r }) => {
          const known = now.has(r.name.trim()) ? r.name.trim() : original !== undefined && now.has(original) ? original : undefined
          return known === undefined ? r : { ...r, original: known }
        }),
      })
      throw e
    } finally {
      onSaved()
    }
  }

  const setRemote = (key: number, part: Partial<RemoteEdit>) =>
    change({ remotes: form!.remotes.map((r) => (r.key === key ? { ...r, ...part } : r)) })

  const shownIdentity = form && (form.useGlobal ? form.globalIdentity : form.identity)

  return (
    <Modal title={t.repoSettings} subtitle={repo.path} error={error} onSave={form && save} onClose={onClose}>
      {form && shownIdentity && (
        <>
          <fieldset>
            <legend>{t.remotes}</legend>
            {form.remotes.length === 0 && <p className="hint">{t.none}</p>}
            {form.remotes.map((r) => (
              <div className="remote" key={r.key}>
                <input aria-label={t.remoteName} placeholder={t.remoteName} value={r.name} onChange={(e) => setRemote(r.key, { name: e.target.value })} />
                <input aria-label={t.remoteUrl} placeholder={t.remoteUrl} value={r.url} onChange={(e) => setRemote(r.key, { url: e.target.value })} />
                <button
                  type="button"
                  aria-label={t.removeRemote(r.name)}
                  title={t.removeRemote(r.name)}
                  onClick={() => change({ remotes: form.remotes.filter((x) => x.key !== r.key) })}
                >
                  <Icon name="remove" />
                </button>
              </div>
            ))}
            <button type="button" onClick={() => change({ remotes: [...form.remotes, { key: nextKey.current++, name: form.remotes.length ? '' : 'origin', url: '' }] })}>
              {t.addRemote}
            </button>
            <p className="hint">{t.removeRemoteHint}</p>
          </fieldset>
          <fieldset>
            <legend>{t.authorSection}</legend>
            <label className="check">
              <input type="checkbox" checked={form.useGlobal} onChange={(e) => change({ useGlobal: e.target.checked })} />
              {t.useGlobalAuthor}
            </label>
            {(['name', 'email'] as const).map((field) => (
              <label key={field}>
                {t[field]}
                <input
                  disabled={form.useGlobal}
                  value={shownIdentity[field]}
                  placeholder={form.globalIdentity[field] || t.notSet}
                  onChange={(e) => change({ identity: { ...form.identity, [field]: e.target.value } })}
                />
              </label>
            ))}
          </fieldset>
          <fieldset>
            <legend>{t.ignoreList}</legend>
            <textarea aria-label={t.ignoreList} spellCheck={false} value={form.ignore} onChange={(e) => change({ ignore: e.target.value })} />
            <p className="hint">{t.ignoreHint}</p>
          </fieldset>
        </>
      )}
    </Modal>
  )
}
