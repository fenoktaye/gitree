import type { LogEntry } from '../shared/types.ts'
import { messageOf } from './ErrorBar.tsx'
import { addEntry, type OperationState } from './LogView.tsx'

/** Runs a git operation, shows its output while it runs, and resolves to how it ended. `source` is what its log goes by. */
export async function followOperation(source: string, title: string, work: () => Promise<void>, show: (state: OperationState) => void): Promise<OperationState> {
  let log: LogEntry[] = []
  const complete = Promise.withResolvers<void>()
  const stop = window.gitree.onLog((from, entry) => {
    if (from !== source) return
    if (!entry) return complete.resolve()
    log = addEntry(log, entry)
    show({ title, log, running: true, error: null })
  })
  show({ title, log, running: true, error: null })
  let error: string | null = null
  try {
    await work()
  } catch (e) {
    error = messageOf(e)
  }
  // The answer can overtake the last lines of the log. An operation that never began has no log to wait for.
  await Promise.race([complete.promise, new Promise((resolve) => setTimeout(resolve, 500))])
  stop()
  return { title, log, running: false, error }
}
