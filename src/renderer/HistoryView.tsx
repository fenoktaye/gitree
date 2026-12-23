import { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { layoutGraph, type GraphRow } from '../shared/graph.ts'
import { t } from '../shared/strings.ts'
import type { Commit, CommitDetail, FileChange, LogOptions, Snapshot } from '../shared/types.ts'
import { DiffView } from './DiffView.tsx'
import { FileLabel } from './FileRow.tsx'
import type { Target } from './Repository.tsx'
import { SettingsContext } from './settingsContext.ts'
import { SplitPane } from './SplitPane.tsx'

interface Props {
  repo: string
  snapshot: Snapshot
  revision: number
  target: Target | null
  onOpenStatus: () => void
  onCheckout: (hash: string) => void
  onCommitMenu: (hash: string) => void
  onError: (error: unknown) => void
}

const PAGE = 1000
const ROW = 24
const LANE = 14
const MAX_LANES = 16
/** Stands for the working copy in the graph; not a valid commit id. */
const WORKING = 'working-copy'

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })
const formatDate = (seconds: number) => dateFormat.format(new Date(seconds * 1000))

function GraphCell({ row, width, working }: { row: GraphRow; width: number; working: boolean }) {
  const x = (lane: number) => lane * LANE + LANE / 2 + 2
  const mid = ROW / 2
  return (
    <svg className="graph" width={width} height={ROW} aria-hidden="true">
      {row.segments.map((s, i) => {
        const [y1, y2] = { top: [0, mid], bottom: [mid, ROW], full: [0, ROW] }[s.part] as [number, number]
        const [a, b] = [x(s.from), x(s.to)]
        const bend = (y1 + y2) / 2
        const d = a === b ? `M${a} ${y1}V${y2}` : `M${a} ${y1}C${a} ${bend} ${b} ${bend} ${b} ${y2}`
        return <path key={i} d={d} className={`lane c${s.color % 8}`} />
      })}
      <circle cx={x(row.lane)} cy={mid} r={4} className={working ? 'dot working' : `dot c${row.color % 8}`} />
    </svg>
  )
}

export function HistoryView({ repo, snapshot, revision, target, onOpenStatus, onCheckout, onCommitMenu, onError }: Props) {
  const [filter, setFilter] = useState<Pick<LogOptions, 'scope' | 'remotes' | 'order'>>({ scope: 'all', remotes: true, order: 'date' })
  const [commits, setCommits] = useState<Commit[] | null>(null)
  const [complete, setComplete] = useState(false)
  const [selected, setSelected] = useState<string | null>(null)
  const [scroll, setScroll] = useState({ top: 0, height: 600 })
  const scroller = useRef<HTMLDivElement>(null)
  const loading = useRef(false)

  // The history is read again only when a ref moved, not on every refresh.
  const refsKey = useMemo(
    () => [snapshot.head, ...[...snapshot.branches, ...snapshot.tags, ...snapshot.remotes].map((r) => `${r.name}=${r.hash}`)].join('\n'),
    [snapshot],
  )
  const query = `${filter.scope}|${filter.remotes}|${filter.order}|${refsKey}`
  const currentQuery = useRef(query)
  currentQuery.current = query

  const loadPage = useCallback(
    async (skip: number, limit: number) => {
      loading.current = true
      try {
        const page = await window.gitree.log(repo, { ...filter, skip, limit })
        // The refs or the filter changed meanwhile; that change loads its own page.
        if (currentQuery.current !== query) return
        setCommits((old) => (skip ? [...(old ?? []), ...page] : page))
        setComplete(page.length < limit)
      } catch (e) {
        if (currentQuery.current === query) {
          setCommits((old) => old ?? [])
          setComplete(true)
          onError(e)
        }
      } finally {
        if (currentQuery.current === query) loading.current = false
      }
    },
    // onError is a new function on each render and is only called, never compared.
    [repo, query],
  )

  const loadedCount = useRef(0)
  loadedCount.current = commits?.length ?? 0
  useEffect(() => void loadPage(0, Math.max(PAGE, loadedCount.current)), [loadPage])

  const changes = snapshot.status.staged.length + snapshot.status.unstaged.length
  const rows = useMemo(() => {
    const working: Commit = {
      hash: WORKING,
      parents: snapshot.head ? [snapshot.head] : [],
      author: '',
      email: '',
      date: 0,
      subject: t.uncommitted,
    }
    return [...(changes > 0 ? [working] : []), ...(commits ?? [])]
  }, [commits, changes > 0, snapshot.head])
  const graph = useMemo(() => layoutGraph(rows), [rows])
  const graphWidth = Math.max(60, Math.min(MAX_LANES, graph.reduce((w, r) => Math.max(w, r.width), 1)) * LANE + 8)

  const labels = useMemo(() => {
    const map = new Map<string, { name: string; kind: string }[]>()
    const add = (hash: string, name: string, kind: string) => map.set(hash, [...(map.get(hash) ?? []), { name, kind }])
    if (!snapshot.branch && snapshot.head) add(snapshot.head, 'HEAD', 'current')
    for (const b of snapshot.branches) add(b.hash, b.name, b.current ? 'current' : 'local')
    for (const r of snapshot.remotes) add(r.hash, r.name, 'remote')
    for (const t of snapshot.tags) add(t.hash, t.name, 'tag')
    return map
  }, [snapshot])

  const reveal = useCallback((index: number) => {
    const box = scroller.current
    if (!box) return
    const top = index * ROW
    if (top < box.scrollTop) box.scrollTop = top
    else if (top + ROW > box.scrollTop + box.clientHeight) box.scrollTop = top + ROW - box.clientHeight
  }, [])

  // Falls back to the first row, also when the selected row is gone (after a commit or an amend).
  const isListed = selected !== null && rows.some((r) => r.hash === selected)
  const isTarget = selected !== null && selected === target?.hash
  const active = isListed || isTarget ? selected : (rows[0]?.hash ?? null)

  const pending = useRef<Target | null>(null)
  useEffect(() => {
    if (!target) return
    pending.current = target
    setSelected(target.hash)
  }, [target])
  useEffect(() => {
    if (!pending.current || !commits) return
    const index = rows.findIndex((r) => r.hash === pending.current!.hash)
    if (index === -1) return
    pending.current = null
    reveal(index)
  }, [target, rows, commits, reveal])

  useLayoutEffect(() => {
    const box = scroller.current!
    const observer = new ResizeObserver(() => setScroll({ top: box.scrollTop, height: box.clientHeight }))
    observer.observe(box)
    return () => observer.disconnect()
  }, [])

  const onScroll = () => {
    const box = scroller.current!
    setScroll({ top: box.scrollTop, height: box.clientHeight })
    const nearEnd = box.scrollTop + box.clientHeight > box.scrollHeight - 50 * ROW
    if (nearEnd && commits && !complete && !loading.current) void loadPage(commits.length, PAGE)
  }

  const onKey = (e: KeyboardEvent) => {
    const page = Math.max(1, Math.floor(scroll.height / ROW) - 1)
    const step = { ArrowUp: -1, ArrowDown: 1, PageUp: -page, PageDown: page, Home: -Infinity, End: Infinity }[e.key]
    if (step === undefined || rows.length === 0) return
    e.preventDefault()
    const at = rows.findIndex((r) => r.hash === active)
    const next = Math.max(0, Math.min(rows.length - 1, at + step))
    setSelected(rows[next]!.hash)
    reveal(next)
  }

  const first = Math.max(0, Math.floor(scroll.top / ROW) - 10)
  const last = Math.min(rows.length, Math.ceil((scroll.top + scroll.height) / ROW) + 10)

  return (
    <SplitPane name="history" direction="column" initial={360} min={120}>
      <section className="history" aria-label={t.history}>
        <div className="filters">
          <select aria-label={t.branchesShown} value={filter.scope} onChange={(e) => setFilter({ ...filter, scope: e.target.value as LogOptions['scope'] })}>
            <option value="all">{t.allBranches}</option>
            <option value="current">{t.onlyCurrentBranch}</option>
          </select>
          <label>
            <input
              type="checkbox"
              checked={filter.remotes}
              disabled={filter.scope === 'current'}
              onChange={(e) => setFilter({ ...filter, remotes: e.target.checked })}
            />
            {t.showRemotes}
          </label>
          <select aria-label={t.order} value={filter.order} onChange={(e) => setFilter({ ...filter, order: e.target.value as LogOptions['order'] })}>
            <option value="date">{t.dateOrder}</option>
            <option value="topo">{t.ancestorOrder}</option>
          </select>
        </div>
        <div className="row head" aria-hidden="true">
          <span style={{ width: graphWidth }}>{t.graph}</span>
          <span className="subject">{t.description}</span>
          <span className="hash">{t.commit}</span>
          <span className="who">{t.author}</span>
          <span className="date">{t.date}</span>
        </div>
        <div
          className="commits"
          ref={scroller}
          onScroll={onScroll}
          onKeyDown={onKey}
          tabIndex={0}
          role="listbox"
          aria-label={t.commits}
          aria-activedescendant={active ? `commit-${active}` : undefined}
        >
          <div style={{ height: rows.length * ROW, position: 'relative' }}>
            {rows.slice(first, last).map((commit, i) => {
              const index = first + i
              const working = commit.hash === WORKING
              return (
                <div
                  key={commit.hash}
                  id={`commit-${commit.hash}`}
                  role="option"
                  aria-selected={commit.hash === active}
                  className="row"
                  style={{ top: index * ROW }}
                  onClick={() => setSelected(commit.hash)}
                  onContextMenu={() => {
                    setSelected(commit.hash)
                    if (!working) onCommitMenu(commit.hash)
                  }}
                  onDoubleClick={working ? onOpenStatus : () => onCheckout(commit.hash)}
                >
                  <GraphCell row={graph[index]!} width={graphWidth} working={working} />
                  <span className="subject" title={commit.subject}>
                    {labels.get(commit.hash)?.map((l) => (
                      <span key={l.kind + l.name} className={`label ${l.kind}`}>
                        {l.name}
                      </span>
                    ))}
                    {commit.subject}
                  </span>
                  <span className="hash">{working ? '*' : commit.hash.slice(0, 7)}</span>
                  <span className="who">{working ? '*' : `${commit.author} <${commit.email}>`}</span>
                  <span className="date">{working ? '' : formatDate(commit.date)}</span>
                </div>
              )
            })}
          </div>
          {commits?.length === 0 && changes === 0 && <p className="empty">{t.noCommits}</p>}
        </div>
      </section>
      {active === WORKING ? (
        <WorkingDetail repo={repo} snapshot={snapshot} revision={revision} />
      ) : active ? (
        <CommitPanel key={active} repo={repo} hash={active} onSelect={(hash) => setSelected(hash)} listed={rows} />
      ) : (
        <div className="empty">{t.nothing}</div>
      )}
    </SplitPane>
  )
}

function WorkingDetail({ repo, snapshot, revision }: { repo: string; snapshot: Snapshot; revision: number }) {
  const { staged, unstaged } = snapshot.status
  const files = [...staged.map((file) => ({ file, area: 'staged' as const })), ...unstaged.map((file) => ({ file, area: 'unstaged' as const }))]
  const [picked, setPicked] = useState<string | null>(null)
  const keyOf = (f: (typeof files)[number]) => `${f.area}:${f.file.path}`
  const shown = files.find((f) => keyOf(f) === picked) ?? files[0]
  const load = useMemo(
    () => (shown ? () => window.gitree.workingDiff(repo, shown.area, shown.file) : null),
    [repo, shown && keyOf(shown), shown?.file.status, revision],
  )
  return (
    <SplitPane name="detail" direction="row" initial={420} min={220}>
      <div className="detail">
        <ul className="file-list">
          {files.map((f) => (
            <li key={keyOf(f)} className={f === shown ? 'selected' : ''}>
              <button onClick={() => setPicked(keyOf(f))}>
                <FileLabel file={f.file} />
                <span className="area">{t.areas[f.area]}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      <DiffView file={shown?.file ?? null} load={load} />
    </SplitPane>
  )
}

interface CommitPanelProps {
  repo: string
  hash: string
  onSelect: (hash: string) => void
  listed: Commit[]
}

function CommitPanel({ repo, hash, onSelect, listed }: CommitPanelProps) {
  const [detail, setDetail] = useState<CommitDetail | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [picked, setPicked] = useState<FileChange | null>(null)

  useEffect(() => {
    let stale = false
    window.gitree.commitDetail(repo, hash).then(
      (d) => stale || setDetail(d),
      (e: Error) => stale || setError(e.message),
    )
    return () => {
      stale = true
    }
  }, [repo, hash])

  const shown = picked ?? detail?.files[0] ?? null
  const { contextLines } = useContext(SettingsContext)
  const load = useMemo(() => (shown ? () => window.gitree.commitDiff(repo, hash, shown) : null), [repo, hash, shown, contextLines])

  if (!detail) return <div className="empty">{error ?? ''}</div>
  return (
    <SplitPane name="detail" direction="row" initial={420} min={220}>
      <div className="detail">
        <pre className="message">{detail.message}</pre>
        <dl>
          <dt>{t.commit}</dt>
          <dd className="mono">{detail.hash}</dd>
          <dt>{t.parents}</dt>
          <dd className="mono">
            {detail.parents.length === 0 && t.none}
            {detail.parents.map((p) => (
              <button key={p} className="link" disabled={!listed.some((c) => c.hash === p)} onClick={() => onSelect(p)}>
                {p.slice(0, 10)}
              </button>
            ))}
          </dd>
          <dt>{t.author}</dt>
          <dd>{`${detail.author} <${detail.email}>`}</dd>
          <dt>{t.date}</dt>
          <dd>{formatDate(detail.date)}</dd>
        </dl>
        <ul className="file-list" aria-label={t.changedFiles}>
          {detail.files.map((file) => (
            <li key={file.path} className={file === shown ? 'selected' : ''}>
              <button onClick={() => setPicked(file)}>
                <FileLabel file={file} />
              </button>
            </li>
          ))}
        </ul>
      </div>
      <DiffView file={shown} load={load} />
    </SplitPane>
  )
}
