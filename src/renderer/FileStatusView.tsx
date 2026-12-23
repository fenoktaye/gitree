import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
import { t } from '../shared/strings.ts'
import type { Area, FileChange, Snapshot } from '../shared/types.ts'
import { DiffView } from './DiffView.tsx'
import { FileLabel } from './FileRow.tsx'
import { SplitPane } from './SplitPane.tsx'

interface Props {
  repo: string
  active: boolean
  snapshot: Snapshot
  revision: number
  message: string
  setMessage: (message: string) => void
  amend: boolean
  setAmend: (amend: boolean) => void
  /** Above zero when the message box should take focus. */
  focusMessage: number
  act: (change: () => Promise<void>) => Promise<boolean>
  /** Resolves to whether the commit was made. */
  onCommit: () => Promise<boolean>
}

interface Selection {
  area: Area
  paths: string[]
  /** Where a Shift click starts from. */
  anchor: string
}

export function FileStatusView(props: Props) {
  const { repo, active, snapshot, revision, message, setMessage, amend, setAmend, focusMessage, act, onCommit } = props
  const { staged, unstaged } = snapshot.status
  const [selection, setSelection] = useState<Selection | null>(null)
  const [committing, setCommitting] = useState(false)
  const messageBox = useRef<HTMLTextAreaElement>(null)

  const list = selection?.area === 'staged' ? staged : unstaged
  const selected = selection ? list.filter((f) => selection.paths.includes(f.path)) : []
  const shown = (selection && selected.find((f) => f.path === selection.anchor)) ?? selected[0] ?? null

  useEffect(() => {
    if (focusMessage > 0) messageBox.current?.focus()
  }, [focusMessage])

  const move = useCallback(
    (from: Area, files: FileChange[]) => {
      if (files.length) void act(() => (from === 'staged' ? window.gitree.unstage(repo, files) : window.gitree.stage(repo, files)))
    },
    [act, repo],
  )

  useEffect(() => {
    if (!active) return
    return window.gitree.onMenu((command) => {
      if (command === 'stage-selected' && selection?.area === 'unstaged') move('unstaged', selected)
      if (command === 'unstage-selected' && selection?.area === 'staged') move('staged', selected)
    })
  }, [active, move, selection, selected])

  const select = (area: Area, files: FileChange[], file: FileChange, e: MouseEvent) => {
    const same = selection?.area === area ? selection : null
    if (e.shiftKey && same) {
      const at = files.findIndex((f) => f.path === same.anchor)
      const to = files.indexOf(file)
      const range = files.slice(Math.min(at, to), Math.max(at, to) + 1)
      return setSelection({ ...same, paths: range.map((f) => f.path) })
    }
    if ((e.metaKey || e.ctrlKey) && same) {
      const has = same.paths.includes(file.path)
      const paths = has ? same.paths.filter((p) => p !== file.path) : [...same.paths, file.path]
      return setSelection(paths.length ? { area, paths, anchor: has ? paths[0]! : file.path } : null)
    }
    setSelection({ area, paths: [file.path], anchor: file.path })
  }

  const area = selection?.area ?? 'unstaged'
  const load = useMemo(
    () => (shown ? () => window.gitree.workingDiff(repo, area, shown) : null),
    // `shown` is a new object after every refresh; its fields and the revision say when to read again.
    [repo, area, shown?.path, shown?.status, shown?.origPath, revision],
  )

  const commit = async () => {
    if (!canCommit) return
    setCommitting(true)
    // A successful commit leads to the history, which unmounts this view.
    if (!(await onCommit())) setCommitting(false)
  }
  const hasContent = staged.length > 0 || amend || snapshot.operation === 'merge'
  const missing = !hasContent ? t.commitHint.stage : message.trim() === '' ? t.commitHint.message : null
  const canCommit = !committing && missing === null

  const toggleAmend = async (on: boolean) => {
    setAmend(on)
    if (on && !message.trim() && snapshot.head) {
      const last = await window.gitree.commitDetail(repo, snapshot.head).catch(() => null)
      if (last) setMessage(last.message)
    }
  }

  const fileList = (of: Area, title: string, files: FileChange[]) => {
    const checked = of === 'staged'
    // Conflicts are left for the user to stage one by one, after resolving them.
    const all = files.filter((f) => f.status !== 'conflict')
    return (
      <section className="files" aria-label={title}>
        <header>
          <label>
            <input type="checkbox" checked={checked && files.length > 0} disabled={all.length === 0} onChange={() => move(of, all)} />
            {title}
          </label>
          <span className="count">{files.length}</span>
          <button disabled={selection?.area !== of || selected.length === 0} onClick={() => move(of, selected)}>
            {checked ? t.unstageSelected : t.stageSelected}
          </button>
        </header>
        <ul>
          {files.map((file) => (
            <li key={file.path} className={selection?.area === of && selection.paths.includes(file.path) ? 'selected' : ''}>
              <input
                type="checkbox"
                checked={checked}
                aria-label={checked ? t.unstage(file.path) : t.stage(file.path)}
                onChange={() => move(of, [file])}
              />
              <button onClick={(e) => select(of, files, file, e)}>
                <FileLabel file={file} />
              </button>
            </li>
          ))}
        </ul>
      </section>
    )
  }

  return (
    <div className="status-view">
      <SplitPane name="files" direction="row" initial={380} min={220}>
        <SplitPane name="staged" direction="column" initial={200} min={80}>
          {fileList('staged', t.staged, staged)}
          {fileList('unstaged', t.unstaged, unstaged)}
        </SplitPane>
        <DiffView
          file={shown}
          load={load}
          {...(shown?.status === 'modified' && {
            hunkAction: {
              label: area === 'staged' ? t.unstageHunk : t.stageHunk,
              run: (index: number, diffId: string) => void act(() => window.gitree.applyHunk(repo, area, shown, index, diffId)),
            },
          })}
        />
      </SplitPane>
      <form
        className="commit-form"
        onSubmit={(e) => {
          e.preventDefault()
          void commit()
        }}
      >
        <div className="author">
          {snapshot.author || t.noAuthor}
        </div>
        <textarea
          ref={messageBox}
          aria-label={t.commitMessage}
          placeholder={t.commitMessage}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) void commit()
          }}
        />
        <div className="commit-actions">
          <label>
            <input type="checkbox" checked={amend} disabled={!snapshot.head} onChange={(e) => void toggleAmend(e.target.checked)} />
            {t.amend}
          </label>
          <span className="hint">{missing}</span>
          <button className="primary" type="submit" disabled={!canCommit}>
            {committing ? t.committing : t.commit}
          </button>
        </div>
      </form>
    </div>
  )
}
