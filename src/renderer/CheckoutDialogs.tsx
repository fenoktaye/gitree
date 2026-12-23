import { useState } from 'react'
import { t } from '../shared/strings.ts'
import type { CheckoutTarget, Snapshot } from '../shared/types.ts'
import { Modal, type OperationProps } from './Modal.tsx'

interface Props extends OperationProps {
  /** Resolves to whether it worked. */
  onCheckout: (target: CheckoutTarget) => Promise<boolean>
}

interface RemoteProps extends Props {
  remoteBranch: string
  /** The branch's name without its remote. */
  suggested: string
}

export function CheckoutRemoteDialog({ remoteBranch, suggested, onCheckout, ...operation }: RemoteProps) {
  const [name, setName] = useState(suggested)
  const [track, setTrack] = useState(true)
  const ready = name.trim() !== ''
  return (
    <Modal
      title={t.checkoutRemote}
      saveLabel={t.checkout}
      {...operation}
      onSave={ready ? () => onCheckout({ kind: 'remote', remoteBranch, name: name.trim(), track }) : null}
    >
      <fieldset>
        <div className="field">
          <span>{t.checkoutFrom}</span>
          <strong>{remoteBranch}</strong>
        </div>
        <label>
          {t.newLocalBranch}
          <input value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="check">
          <input type="checkbox" checked={track} onChange={(e) => setTrack(e.target.checked)} />
          {t.trackRemote(remoteBranch)}
        </label>
      </fieldset>
    </Modal>
  )
}

/** Offers the branches that point to the commit first: checking one out does not detach HEAD. */
export function CheckoutCommitDialog({ hash, snapshot, onCheckout, ...operation }: Props & { hash: string; snapshot: Snapshot }) {
  const branches = snapshot.branches.filter((b) => b.hash === hash && !b.current).map((b) => b.name)
  const [branch, setBranch] = useState<string | null>(branches[0] ?? null)
  return (
    <Modal
      title={t.checkout}
      subtitle={hash}
      saveLabel={t.checkout}
      {...operation}
      onSave={() => onCheckout(branch === null ? { kind: 'commit', hash } : { kind: 'branch', name: branch })}
    >
      <fieldset>
        {[...branches, null].map((b) => (
          <label className="check" key={b ?? ''}>
            <input type="radio" name="target" checked={branch === b} onChange={() => setBranch(b)} />
            {b ?? t.detached}
          </label>
        ))}
        {branch === null && <p className="hint">{t.detachedHint}</p>}
      </fieldset>
    </Modal>
  )
}
