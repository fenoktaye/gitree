import { useState } from 'react'
import { t } from '../shared/strings.ts'
import type { MergeSource, Snapshot } from '../shared/types.ts'
import { Modal, type OperationProps } from './Modal.tsx'

interface BranchProps extends OperationProps {
  snapshot: Snapshot
  /** Commit the new branch starts at, when the dialog was opened from one. */
  start: string | undefined
  /** Branch to delete, when the dialog was opened for that. */
  remove: string | undefined
  onCreate: (name: string, start: string, checkOut: boolean) => Promise<boolean>
  onDelete: (names: string[], force: boolean) => Promise<boolean>
}

export function BranchDialog({ snapshot, start, remove, onCreate, onDelete, ...operation }: BranchProps) {
  const [deleting, setDeleting] = useState(remove !== undefined)
  const [name, setName] = useState('')
  const [specified, setSpecified] = useState(start !== undefined)
  const [commit, setCommit] = useState(start ?? '')
  const [checkOut, setCheckOut] = useState(true)
  const [chosen, setChosen] = useState<string[]>(remove === undefined ? [] : [remove])
  const [force, setForce] = useState(false)
  const others = snapshot.branches.filter((b) => !b.current)

  const create = name.trim() && (!specified || commit.trim()) ? () => onCreate(name.trim(), specified ? commit : '', checkOut) : null
  const drop = chosen.length ? () => onDelete(chosen, force) : null
  return (
    <Modal title={t.branch} saveLabel={deleting ? t.delete : t.create} {...operation} onSave={deleting ? drop : create}>
      <div className="segments" role="group" aria-label={t.branch}>
        <button type="button" aria-pressed={!deleting} onClick={() => setDeleting(false)}>
          {t.newBranch}
        </button>
        <button type="button" aria-pressed={deleting} onClick={() => setDeleting(true)}>
          {t.deleteBranches}
        </button>
      </div>
      {deleting ? (
        <fieldset>
          {others.length === 0 && <p className="hint">{t.noOtherBranches}</p>}
          <div className="choices">
            {others.map((b) => (
              <label className="check" key={b.name}>
                <input
                  type="checkbox"
                  checked={chosen.includes(b.name)}
                  onChange={(e) => setChosen(e.target.checked ? [...chosen, b.name] : chosen.filter((n) => n !== b.name))}
                />
                {b.name}
              </label>
            ))}
          </div>
          <label className="check">
            <input type="checkbox" checked={force} onChange={(e) => setForce(e.target.checked)} />
            {t.forceDelete}
          </label>
          <p className="hint">{t.deleteHint}</p>
        </fieldset>
      ) : (
        <fieldset>
          <div className="field">
            <span>{t.currentBranch}</span>
            <strong>{snapshot.branch ?? 'HEAD'}</strong>
          </div>
          <label>
            {t.branchName}
            <input autoFocus value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="check">
            <input type="radio" name="start" checked={!specified} onChange={() => setSpecified(false)} />
            {t.workingParent}
          </label>
          <label className="check">
            <input type="radio" name="start" checked={specified} onChange={() => setSpecified(true)} />
            {t.specifiedCommit}
          </label>
          {specified && (
            <label>
              {t.startAt}
              <input placeholder={t.commitOrRef} value={commit} onChange={(e) => setCommit(e.target.value)} />
            </label>
          )}
          <label className="check">
            <input type="checkbox" checked={checkOut} onChange={(e) => setCheckOut(e.target.checked)} />
            {t.checkOutNew}
          </label>
        </fieldset>
      )}
    </Modal>
  )
}

interface MergeProps extends OperationProps {
  snapshot: Snapshot
  source: MergeSource | undefined
  onMerge: (source: MergeSource, mergeCommit: boolean) => Promise<boolean>
}

export function MergeDialog({ snapshot, source, onMerge, ...operation }: MergeProps) {
  const options: { label: string; source: MergeSource }[] = [
    ...(source?.kind === 'commit' ? [{ label: source.hash.slice(0, 10), source }] : []),
    ...snapshot.branches.filter((b) => !b.current).map((b) => ({ label: b.name, source: { kind: 'branch' as const, name: b.name } })),
    ...snapshot.remotes.map((r) => ({ label: r.name, source: { kind: 'remote' as const, name: r.name } })),
  ]
  const wanted = options.findIndex((o) => source && source.kind !== 'commit' && o.source.kind === source.kind && o.label === source.name)
  const [picked, setPicked] = useState(Math.max(0, wanted))
  const [mergeCommit, setMergeCommit] = useState(false)
  const chosen = options[picked]
  return (
    <Modal title={t.merge} saveLabel={t.merge} {...operation} onSave={chosen ? () => onMerge(chosen.source, mergeCommit) : null}>
      {chosen ? (
        <fieldset>
          <label>
            {t.mergeFrom}
            <select value={picked} onChange={(e) => setPicked(Number(e.target.value))}>
              {options.map((o, i) => (
                <option key={i} value={i}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
          <div className="field">
            <span>{t.mergeInto}</span>
            <strong>{snapshot.branch ?? 'HEAD'}</strong>
          </div>
          <label className="check">
            <input type="checkbox" checked={mergeCommit} onChange={(e) => setMergeCommit(e.target.checked)} />
            {t.mergeCommit}
          </label>
        </fieldset>
      ) : (
        <p>{t.nothingToMerge}</p>
      )}
    </Modal>
  )
}
