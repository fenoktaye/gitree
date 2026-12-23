import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { t } from '../shared/strings.ts'
import { ErrorBar, messageOf } from './ErrorBar.tsx'
import { LogView, type OperationState } from './LogView.tsx'

/** Whether a dialog is in front; the menu must not act on what is behind it. */
export const isModalOpen = () => document.querySelector('dialog[open]') !== null

/** What a dialog that runs git needs besides its own form. */
export interface OperationProps {
  operation: OperationState | null
  onCancel: () => void
  onClose: () => void
}

interface Props {
  title: string
  subtitle?: string
  /** Shown instead of the form's own errors, for example when loading failed. */
  error?: string | null
  /** The dialog closes unless this resolves to false or rejects; a rejection is shown. */
  onSave: (() => Promise<boolean | void>) | null
  onClose: () => void
  saveLabel?: string
  /** The git operation this dialog started; its output appears under the form. */
  operation?: OperationState | null
  /** Stops that operation. */
  onCancel?: () => void
  children: ReactNode
}

export function Modal({ title, subtitle, error = null, onSave, onClose, saveLabel = t.save, operation, onCancel, children }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const heading = useId()
  const [failure, setFailure] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  useEffect(() => dialog.current?.showModal(), [])

  const save = async () => {
    if (!onSave || saving) return
    setSaving(true)
    setFailure(null)
    try {
      if ((await onSave()) !== false) return onClose()
    } catch (e) {
      setFailure(messageOf(e))
    }
    setSaving(false)
  }
  const dismiss = () => {
    if (!saving) onClose()
    else onCancel?.()
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby={heading}
      onCancel={(e) => {
        e.preventDefault()
        dismiss()
      }}
    >
      <form
        className="dialog-box"
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <header>
          <h1 id={heading}>{title}</h1>
          {subtitle && <p>{subtitle}</p>}
        </header>
        <ErrorBar error={error ?? failure} />
        <div className="modal-body">
          <fieldset className="plain" disabled={saving}>
            {children}
          </fieldset>
          {operation && <LogView {...operation} />}
        </div>
        <footer>
          <button type="button" disabled={saving && !onCancel} onClick={dismiss}>
            {operation && !saving ? t.close : t.cancel}
          </button>
          <button className="primary" type="submit" disabled={!onSave || saving}>
            {saveLabel}
          </button>
        </footer>
      </form>
    </dialog>
  )
}
