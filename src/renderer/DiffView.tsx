import { useEffect, useState } from 'react'
import { t } from '../shared/strings.ts'
import type { FileChange, FileDiff } from '../shared/types.ts'

interface Props {
  file: FileChange | null
  /** Reads the diff; must change identity when the diff has to be read again. */
  load: (() => Promise<FileDiff>) | null
  /** Label and action of the button on each hunk. */
  hunkAction?: { label: string; run: (index: number, diffId: string) => void }
}

const range = (start: number, count: number) => `${start}-${start + count - 1}`

export function DiffView({ file, load, hunkAction }: Props) {
  const [state, setState] = useState<{ path: string; diff?: FileDiff; error?: string } | null>(null)
  const path = file?.path

  useEffect(() => {
    if (!load || path === undefined) return setState(null)
    let stale = false
    load().then(
      (diff) => stale || setState({ path, diff }),
      (e: Error) => stale || setState({ path, error: e.message }),
    )
    return () => {
      stale = true
    }
  }, [load, path])

  if (!file) return <div className="diff empty">{t.selectFile}</div>
  // Keeps the old diff on screen while the same file is read again.
  const { diff, error } = state?.path === path ? (state ?? {}) : {}

  return (
    <section className="diff" aria-label={t.diff}>
      <header title={file.path}>{file.origPath ? `${file.origPath} → ${file.path}` : file.path}</header>
      <div className="diff-body">
        {error && <p className="empty">{error}</p>}
        {diff?.binary && <p className="empty">{t.binary}</p>}
        {diff && !diff.binary && diff.hunks.length === 0 && (
          <p className="empty">{diff.notes.length ? diff.notes.join('\n') : t.noTextChanges}</p>
        )}
        {diff?.hunks.map((hunk, index) => (
          <div className="hunk" key={`${diff.id}:${index}`}>
            <div className="hunk-header">
              <span>{t.hunk(index + 1, hunk.newCount ? range(hunk.newStart, hunk.newCount) : range(hunk.oldStart, hunk.oldCount))}</span>
              {hunkAction && <button onClick={() => hunkAction.run(index, diff.id)}>{hunkAction.label}</button>}
            </div>
            <table>
              <tbody>
                {hunk.lines.map((line, i) => (
                  <tr key={i} className={{ '+': 'add', '-': 'del', ' ': '', '\\': 'meta' }[line.kind]}>
                    <td className="no">{line.oldNo}</td>
                    <td className="no">{line.newNo}</td>
                    <td className="sign">{line.kind === '\\' ? '' : line.kind}</td>
                    <td className="text">{line.text.replace(/\r$/, '')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
        {diff?.truncated && <p className="empty">{t.longDiff}</p>}
      </div>
    </section>
  )
}
