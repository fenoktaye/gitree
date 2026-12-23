import { useEffect, useRef, useState } from 'react'
import { t } from '../shared/strings.ts'
import { LogView, type OperationState } from './LogView.tsx'

interface Props {
  operation: OperationState
  /** Stops a running operation. */
  onCancel: () => void
  onClose: () => void
}

/** Shows an operation that has no form of its own, such as a commit, or the output of a finished one. */
export function OperationDialog({ operation, onCancel, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const { title, running } = operation
  // Most operations end at once; a dialog that only flashes would be noise.
  const [late, setLate] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setLate(true), 250)
    return () => clearTimeout(timer)
  }, [])
  const visible = late || !running
  useEffect(() => {
    if (visible) dialog.current?.showModal()
  }, [visible])

  if (!visible) return null
  const dismiss = running ? onCancel : onClose
  return (
    <dialog
      ref={dialog}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        dismiss()
      }}
    >
      <div className="dialog-box">
        <header>
          <h1>{title}</h1>
        </header>
        <div className="modal-body">
          <LogView {...operation} />
        </div>
        <footer>
          <button type="button" onClick={dismiss}>
            {running ? t.cancel : t.close}
          </button>
        </footer>
      </div>
    </dialog>
  )
}
