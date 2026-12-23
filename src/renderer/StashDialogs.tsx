import { useState } from 'react'
import { t } from '../shared/strings.ts'
import type { StashOptions } from '../shared/types.ts'
import { Modal, type OperationProps } from './Modal.tsx'

export function StashDialog({ onStash, ...operation }: OperationProps & { onStash: (options: StashOptions) => Promise<boolean> }) {
  const [options, setOptions] = useState<StashOptions>({ message: '', keepStaged: false, untracked: false })
  const change = (part: Partial<StashOptions>) => setOptions({ ...options, ...part })
  return (
    <Modal title={t.stash} saveLabel={t.stash} {...operation} onSave={() => onStash(options)}>
      <fieldset>
        <label>
          {t.stashMessage}
          <input autoFocus placeholder={t.optional} value={options.message} onChange={(e) => change({ message: e.target.value })} />
        </label>
        <label className="check">
          <input type="checkbox" checked={options.keepStaged} onChange={(e) => change({ keepStaged: e.target.checked })} />
          {t.keepStaged}
        </label>
        <label className="check">
          <input type="checkbox" checked={options.untracked} onChange={(e) => change({ untracked: e.target.checked })} />
          {t.includeUntracked}
        </label>
      </fieldset>
    </Modal>
  )
}

interface ApplyProps extends OperationProps {
  name: string
  onApply: (dropAfter: boolean) => Promise<boolean>
}

export function ApplyStashDialog({ name, onApply, ...operation }: ApplyProps) {
  const [drop, setDrop] = useState(false)
  return (
    <Modal title={t.applyStash} subtitle={name} saveLabel={t.applyStash} {...operation} onSave={() => onApply(drop)}>
      <fieldset>
        <label className="check">
          <input type="checkbox" checked={drop} onChange={(e) => setDrop(e.target.checked)} />
          {t.deleteAfterApply}
        </label>
      </fieldset>
    </Modal>
  )
}
