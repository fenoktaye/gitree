import { useEffect, useState } from 'react'
import { CONTEXT_LINES, TAB_SIZES, type Settings } from '../shared/settings.ts'
import { t } from '../shared/strings.ts'
import type { GlobalSettings, Identity } from '../shared/types.ts'
import { messageOf } from './ErrorBar.tsx'
import { Modal } from './Modal.tsx'

interface Props {
  onSaved: (settings: Settings) => void
  onClose: () => void
}

export function GlobalSettingsDialog({ onSaved, onClose }: Props) {
  const [form, setForm] = useState<GlobalSettings | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    window.gitree.globalSettings().then(setForm, (e) => setError(messageOf(e)))
  }, [])

  const change = (part: Partial<Settings>) => setForm((f) => f && { ...f, settings: { ...f.settings, ...part } })
  const author = (part: Partial<Identity>) => setForm((f) => f && { ...f, identity: { ...f.identity, ...part } })
  const save = async () => onSaved(await window.gitree.saveGlobalSettings(form!.settings, form!.identity))

  return (
    <Modal title={t.globalSettings} error={error} onSave={form && save} onClose={onClose}>
      {form && (
        <>
          <fieldset>
            <legend>{t.authorSection}</legend>
            <label>
              {t.name}
              <input value={form.identity.name} onChange={(e) => author({ name: e.target.value })} />
            </label>
            <label>
              {t.email}
              <input value={form.identity.email} onChange={(e) => author({ email: e.target.value })} />
            </label>
            <p className="hint">{t.authorHint}</p>
          </fieldset>
          <fieldset>
            <legend>{t.appearance}</legend>
            <label>
              {t.theme}
              <select value={form.settings.theme} onChange={(e) => change({ theme: e.target.value as Settings['theme'] })}>
                {Object.entries(t.themes).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          </fieldset>
          <fieldset>
            <legend>{t.diffSection}</legend>
            <label>
              {t.contextLines}
              <select value={form.settings.contextLines} onChange={(e) => change({ contextLines: Number(e.target.value) })}>
                {CONTEXT_LINES.map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </label>
            <label>
              {t.tabSize}
              <select value={form.settings.tabSize} onChange={(e) => change({ tabSize: Number(e.target.value) })}>
                {TAB_SIZES.map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </label>
          </fieldset>
          <fieldset>
            <legend>{t.startup}</legend>
            <label className="check">
              <input type="checkbox" checked={form.settings.reopenTabs} onChange={(e) => change({ reopenTabs: e.target.checked })} />
              {t.reopenTabs}
            </label>
            <div className="field">
              <span>{t.defaultFolder}</span>
              <span className="folder" title={form.settings.defaultFolder}>
                {form.settings.defaultFolder || t.systemChoice}
              </span>
              <button type="button" onClick={() => void window.gitree.chooseFolder().then((folder) => folder && change({ defaultFolder: folder }))}>
                {t.choose}
              </button>
              {form.settings.defaultFolder && (
                <button type="button" onClick={() => change({ defaultFolder: '' })}>
                  {t.clear}
                </button>
              )}
            </div>
          </fieldset>
          <p className="hint">{t.gitVersion(form.gitVersion)}</p>
        </>
      )}
    </Modal>
  )
}
