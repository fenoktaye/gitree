import { useEffect, useRef } from 'react'
import { t } from '../shared/strings.ts'
import type { LogEntry } from '../shared/types.ts'

const BAD = /^\s*((remote: )?(error|fatal|warning: Pulling)\b|CONFLICT|! \[|Automatic merge failed|Aborting)/i

export interface OperationState {
  title: string
  log: LogEntry[]
  running: boolean
  error: string | null
}

/** Adds an entry; progress is replaced by whatever comes after it. */
export const addEntry = (log: LogEntry[], entry: LogEntry): LogEntry[] => [...(log.at(-1)?.kind === 'progress' ? log.slice(0, -1) : log), entry]

export function LogView({ log, running, error }: Omit<OperationState, 'title'>) {
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => {
    // Its result is a promise, which an effect must not return.
    void end.current?.scrollIntoView({ block: 'nearest' })
  }, [log, error])

  const printed = new Set(log.map((e) => e.text.trim()))
  // What git printed is in the log already; the rest is what gitree has to add.
  const added = error?.split('\n').filter((line) => line.trim() && !printed.has(line.trim())) ?? []
  // A hook, for one, fails without any word that marks an error. Then everything it printed is suspect.
  const marked = added.length > 0 || log.some((e) => e.kind === 'line' && BAD.test(e.text))
  const isBad = (e: LogEntry) => error !== null && e.kind === 'line' && (!marked || BAD.test(e.text))

  return (
    <div className="log" role="log" aria-label={t.log}>
      {log.map((e, i) => (
        <div key={i} className={isBad(e) ? 'bad' : e.kind}>
          {e.kind === 'command' ? `$ ${e.text}` : e.text}
        </div>
      ))}
      {added.map((line, i) => (
        <div key={`error:${i}`} className="bad">
          {line}
        </div>
      ))}
      {running && <div className="progress">{t.working}</div>}
      {error !== null && (
        <div className="bad result" role="alert">
          {t.failed}
        </div>
      )}
      <div ref={end} />
    </div>
  )
}
