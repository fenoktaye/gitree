import { useEffect, useState } from 'react'
import { t } from '../shared/strings.ts'
import type { FetchOptions, PullOptions, PushBranch, PushOptions, Snapshot } from '../shared/types.ts'
import { Modal, type OperationProps } from './Modal.tsx'

interface Props<T> extends OperationProps {
  snapshot: Snapshot
  /** Resolves to whether it worked. */
  onStart: (options: T) => Promise<boolean>
}

const Check = ({ label, checked, onChange, disabled }: { label: string; checked: boolean; onChange: (on: boolean) => void; disabled?: boolean }) => (
  <label className="check">
    <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
    {label}
  </label>
)

const Select = ({ label, value, options, onChange }: { label: string; value: string; options: string[]; onChange: (value: string) => void }) => (
  <label>
    {label}
    <select value={value} onChange={(e) => onChange(e.target.value)}>
      {options.map((o) => (
        <option key={o}>{o}</option>
      ))}
    </select>
  </label>
)

const currentBranch = (snapshot: Snapshot) => snapshot.branches.find((b) => b.current)

const defaultRemote = (snapshot: Snapshot) => {
  const upstream = currentBranch(snapshot)?.upstreamRemote
  if (upstream && snapshot.remoteNames.includes(upstream)) return upstream
  return snapshot.remoteNames.includes('origin') ? 'origin' : snapshot.remoteNames[0]!
}

export function FetchDialog({ snapshot, onStart, ...operation }: Props<FetchOptions>) {
  const [all, setAll] = useState(true)
  const [prune, setPrune] = useState(false)
  const [tags, setTags] = useState(false)
  const [remote, setRemote] = useState(defaultRemote(snapshot))
  return (
    <Modal title={t.fetch} saveLabel={t.fetch} {...operation} onSave={() => onStart({ remote: all ? null : remote, prune, tags })}>
      <fieldset>
        <Check label={t.fetchAll} checked={all} onChange={setAll} />
        {!all && <Select label={t.remoteName} value={remote} options={snapshot.remoteNames} onChange={setRemote} />}
        <Check label={t.prune} checked={prune} onChange={setPrune} />
        <Check label={t.fetchTags} checked={tags} onChange={setTags} />
      </fieldset>
    </Modal>
  )
}

export function PullDialog({ repo, snapshot, onStart, ...operation }: Props<PullOptions> & { repo: string }) {
  const local = currentBranch(snapshot)
  const [remote, setRemote] = useState(defaultRemote(snapshot))
  const [picked, setPicked] = useState<string | null>(null)
  const [mergeCommit, setMergeCommit] = useState(false)
  const [rebase, setRebase] = useState(false)
  const name = snapshot.branch

  useEffect(() => {
    // Starts from the user's own git configuration; a failed read leaves git's default, a merge.
    if (name) window.gitree.pullRebases(repo, name).then(setRebase, () => {})
  }, [repo, name])

  if (!name) {
    return (
      <Modal title={t.pull} onSave={null} saveLabel={t.pull} {...operation}>
        <p>{t.pullNeedsBranch}</p>
      </Modal>
    )
  }
  const expected = (local?.upstreamRemote === remote && local.upstreamBranch) || name
  const known = snapshot.remotes.filter((r) => r.name.startsWith(`${remote}/`)).map((r) => r.name.slice(remote.length + 1))
  const branch = picked ?? expected
  return (
    <Modal title={t.pull} saveLabel={t.pull} {...operation} onSave={() => onStart({ remote, branch, rebase, mergeCommit: mergeCommit && !rebase })}>
      <fieldset>
        <Select
          label={t.pullFrom}
          value={remote}
          options={snapshot.remoteNames}
          onChange={(r) => {
            setRemote(r)
            setPicked(null)
          }}
        />
        {/* The expected branch is offered even before the first fetch has listed any. */}
        <Select label={t.pullBranch} value={branch} options={[...new Set([expected, ...known])]} onChange={setPicked} />
        <div className="field">
          <span>{t.pullInto}</span>
          <strong>{name}</strong>
        </div>
        <Check label={t.mergeCommit} checked={mergeCommit && !rebase} disabled={rebase} onChange={setMergeCommit} />
        <Check label={t.rebase} checked={rebase} onChange={setRebase} />
      </fieldset>
    </Modal>
  )
}

export function PushDialog({ snapshot, onStart, ...operation }: Props<PushOptions>) {
  const [remote, setRemote] = useState(defaultRemote(snapshot))
  const [chosen, setChosen] = useState<string[]>(snapshot.branch ? [snapshot.branch] : [])
  const [edits, setEdits] = useState<Record<string, Partial<PushBranch>>>({})
  const [tags, setTags] = useState(false)

  const rows = snapshot.branches.map((b): PushBranch => {
    const upstreamHere = b.upstreamRemote === remote && b.upstreamBranch
    return { local: b.name, remote: upstreamHere || b.name, track: !b.upstreamRemote || b.upstreamRemote === remote, ...edits[b.name] }
  })
  const edit = (name: string, part: Partial<PushBranch>) => setEdits((e) => ({ ...e, [name]: { ...e[name], ...part } }))
  const branches = rows.filter((r) => chosen.includes(r.local)).map((r) => ({ ...r, remote: r.remote.trim() }))
  const ready = (branches.length > 0 || tags) && branches.every((b) => b.remote)

  return (
    <Modal title={t.push} saveLabel={t.push} {...operation} onSave={ready ? () => onStart({ remote, branches, tags }) : null}>
      <fieldset>
        <Select
          label={t.pushTo}
          value={remote}
          options={snapshot.remoteNames}
          onChange={(r) => {
            setRemote(r)
            setEdits({})
          }}
        />
        <div className="push-table">
          <table>
            <thead>
              <tr>
                <th>{t.pushColumn}</th>
                <th>{t.localBranch}</th>
                <th>{t.remoteBranch}</th>
                <th>{t.track}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const on = chosen.includes(r.local)
                return (
                  <tr key={r.local}>
                    <td>
                      <input
                        type="checkbox"
                        aria-label={t.pushBranch(r.local)}
                        checked={on}
                        onChange={() => setChosen(on ? chosen.filter((n) => n !== r.local) : [...chosen, r.local])}
                      />
                    </td>
                    <td title={r.local}>{r.local}</td>
                    <td>
                      <input aria-label={t.remoteBranchOf(r.local)} disabled={!on} value={r.remote} onChange={(e) => edit(r.local, { remote: e.target.value })} />
                    </td>
                    <td>
                      <input type="checkbox" aria-label={t.trackBranch(r.local)} disabled={!on} checked={r.track} onChange={(e) => edit(r.local, { track: e.target.checked })} />
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <Check label={t.pushTags} checked={tags} onChange={setTags} />
      </fieldset>
    </Modal>
  )
}
