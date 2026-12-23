import { t } from '../shared/strings.ts'

export const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e))

export const ErrorBar = ({ error, onDismiss }: { error: string | null; onDismiss?: () => void }) =>
  error === null ? null : (
    <div className="error" role="alert">
      <pre>{error}</pre>
      {onDismiss && (
        <button type="button" onClick={onDismiss}>
          {t.dismiss}
        </button>
      )}
    </div>
  )
