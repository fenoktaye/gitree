import { useCallback, useContext, useEffect, useRef, useState } from 'react'
import { t } from '../shared/strings.ts'
import type { CheckoutTarget, MergeSource, PopupItem, PushOptions, RepoInfo, Snapshot } from '../shared/types.ts'
import { CheckoutCommitDialog, CheckoutRemoteDialog } from './CheckoutDialogs.tsx'
import { ErrorBar, messageOf } from './ErrorBar.tsx'
import { FileStatusView } from './FileStatusView.tsx'
import { followOperation } from './followOperation.ts'
import { HistoryView } from './HistoryView.tsx'
import type { OperationState } from './LogView.tsx'
import { isModalOpen, Modal } from './Modal.tsx'
import { OperationDialog } from './OperationDialogs.tsx'
import { SettingsContext } from './settingsContext.ts'
import { BranchDialog, MergeDialog } from './BranchDialogs.tsx'
import { ApplyStashDialog, StashDialog } from './StashDialogs.tsx'
import { Sidebar, type SidebarItem } from './Sidebar.tsx'
import { FetchDialog, PullDialog, PushDialog } from './SyncDialogs.tsx'
import { Terminal } from './Terminal.tsx'
import { Toolbar, type LocalAction, type Transfer } from './Toolbar.tsx'
import { SplitPane } from './SplitPane.tsx'

export type View = 'status' | 'history'

/** A commit the sidebar asked the history to show; a new object each time, so a repeat click scrolls again. */
export interface Target {
  hash: string
}

const pushed = ({ branches, tags, remote }: PushOptions) =>
  t.done.push([...branches.map((b) => b.local), ...(tags ? [t.allTags] : [])].join(', '), remote)

type Dialog =
  | { kind: Transfer | 'stash' }
  | { kind: 'branch'; start?: string; remove?: string }
  | { kind: 'merge'; source?: MergeSource }
  | { kind: 'apply-stash' | 'drop-stash'; hash: string; name: string }
  | { kind: 'checkout-remote'; remoteBranch: string; suggested: string }
  | { kind: 'checkout-commit'; hash: string }
  | { kind: 'abort'; operation: 'merge' | 'rebase' }

interface Props {
  repo: RepoInfo
  /** Whether this tab is in front; the others neither refresh nor answer the menu. */
  active: boolean
  onSettings: () => void
}

/** The commit message being written; kept until it is committed, even if the tab or the app is closed. */
function useDraft(path: string): [string, (message: string) => void] {
  const key = `draft:${path}`
  const [message, setMessage] = useState(() => localStorage.getItem(key) ?? '')
  const update = (next: string) => {
    setMessage(next)
    if (next) localStorage.setItem(key, next)
    else localStorage.removeItem(key)
  }
  return [message, update]
}

export function Repository({ repo, active, onSettings }: Props) {
  const settings = useContext(SettingsContext)
  const [error, setError] = useState<string | null>(null)
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null)
  // Goes up on every refresh, so open diffs are read again even if the file list is unchanged.
  const [revision, setRevision] = useState(0)
  const [view, setView] = useState<View>('history')
  const [sidebar, setSidebar] = useState(true)
  const [target, setTarget] = useState<Target | null>(null)
  const [message, setMessage] = useDraft(repo.path)
  const [amend, setAmend] = useState(false)
  const [focusMessage, setFocusMessage] = useState(0)
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [operation, setOperation] = useState<OperationState | null>(null)
  const [notice, setNotice] = useState<{ text: string; operation: OperationState } | null>(null)
  const [terminal, setTerminal] = useState({ open: false, opened: 0 })

  const report = useCallback((e: unknown) => setError(e === null ? null : messageOf(e)), [])
  const latest = useRef(0)

  const refresh = useCallback(async (): Promise<Snapshot | null> => {
    const request = ++latest.current
    try {
      const next = await window.gitree.snapshot(repo.path)
      // An older answer must not replace a newer one.
      if (request === latest.current) {
        setSnapshot(next)
        setRevision((r) => r + 1)
      }
      return next
    } catch (e) {
      if (request === latest.current) report(e)
      return null
    }
  }, [repo.path])

  /** Runs a change, then shows the repository as it is now, whether or not the change worked. */
  const act = useCallback(
    async (change: () => Promise<void>): Promise<boolean> => {
      let ok = true
      try {
        await change()
        report(null)
      } catch (e) {
        ok = false
        report(e)
      }
      await refresh()
      return ok
    },
    [refresh],
  )

  /**
   * Runs a git operation and shows its output while it runs. A failure stays on screen
   * until it is closed; a success leaves only a notice.
   */
  const perform = async (title: string, done: string, work: () => Promise<void>): Promise<boolean> => {
    setNotice(null)
    setError(null)
    const result = await followOperation(repo.path, title, work, setOperation)
    const now = await refresh()
    if (result.error === null) {
      setOperation(null)
      setNotice({ text: done, operation: result })
      return true
    }
    setOperation(result)
    // Conflicts are resolved in the file list.
    if (now?.status.unstaged.some((f) => f.status === 'conflict')) setView('status')
    return false
  }

  const cancel = () => void window.gitree.cancel(repo.path)

  const askTransfer = useCallback(
    (kind: Transfer) => {
      if (snapshot?.remoteNames.length) setDialog({ kind })
    },
    [snapshot],
  )

  const requestCheckout = (target: { kind: 'branch' | 'remote'; name: string } | { kind: 'commit'; hash: string }): void => {
    if (target.kind === 'branch' && target.name === snapshot!.branch) return
    if (target.kind === 'commit') return setDialog({ kind: 'checkout-commit', hash: target.hash })
    if (target.kind === 'branch') return void checkout({ kind: 'branch', name: target.name })
    // A local branch that already follows this one is what the user is after.
    const local = snapshot!.branches.find((b) => b.upstream === target.name)
    if (local) return requestCheckout({ kind: 'branch', name: local.name })
    const remote = snapshot!.remoteNames.filter((r) => target.name.startsWith(`${r}/`)).sort((a, b) => b.length - a.length)[0]
    setDialog({ kind: 'checkout-remote', remoteBranch: target.name, suggested: remote ? target.name.slice(remote.length + 1) : target.name })
  }

  const checkout = (target: CheckoutTarget) =>
    perform(t.checkout, t.done.checkout(target.kind === 'commit' ? target.hash.slice(0, 7) : target.name), () => window.gitree.checkout(repo.path, target))

  const activate = ({ kind, name, hash }: SidebarItem) => {
    if (kind === 'stash') setDialog({ kind: 'apply-stash', hash, name })
    else if (kind === 'tag') requestCheckout({ kind: 'commit', hash })
    else requestCheckout({ kind, name })
  }

  const popup = async (items: PopupItem[], actions: Record<string, () => void>) => {
    const chosen = await window.gitree.popup(items)
    if (chosen) actions[chosen]?.()
  }

  const sidebarMenu = (item: SidebarItem) => {
    const { kind, name, hash } = item
    const isCurrent = kind === 'branch' && name === snapshot!.branch
    const source: MergeSource = kind === 'branch' || kind === 'remote' ? { kind, name } : { kind: 'commit', hash }
    const items: PopupItem[] =
      kind === 'stash'
        ? [{ id: 'open', label: t.dialog(t.applyStash) }, null, { id: 'drop', label: t.dialog(t.deleteStash) }]
        : [
            { id: 'open', label: t.dialog(t.checkout), enabled: !isCurrent },
            { id: 'merge', label: t.dialog(t.mergeSelected(name, snapshot!.branch ?? 'HEAD')), enabled: !isCurrent },
            { id: 'branch', label: t.dialog(t.newBranch) },
            ...(kind === 'branch' ? [null, { id: 'delete', label: t.dialog(t.delete), enabled: !isCurrent }] : []),
          ]
    void popup(items, {
      open: () => activate(item),
      merge: () => setDialog({ kind: 'merge', source }),
      branch: () => setDialog({ kind: 'branch', start: hash }),
      delete: () => setDialog({ kind: 'branch', remove: name }),
      drop: () => setDialog({ kind: 'drop-stash', hash, name }),
    })
  }

  const commitMenu = (hash: string) =>
    void popup(
      [
        { id: 'checkout', label: t.dialog(t.checkout) },
        { id: 'merge', label: t.dialog(t.mergeSelected(hash.slice(0, 7), snapshot!.branch ?? 'HEAD')) },
        { id: 'branch', label: t.dialog(t.newBranch) },
      ],
      {
        checkout: () => requestCheckout({ kind: 'commit', hash }),
        merge: () => setDialog({ kind: 'merge', source: { kind: 'commit', hash } }),
        branch: () => setDialog({ kind: 'branch', start: hash }),
      },
    )

  const openAction = useCallback((kind: LocalAction) => setDialog({ kind }), [])

  const abort = (stopped: 'merge' | 'rebase') =>
    perform(t.abort[stopped], t.done.abort[stopped], () => window.gitree.resume(repo.path, stopped, 'abort'))
  const continueRebase = () => perform(t.continueRebase, t.done.continue, () => window.gitree.resume(repo.path, 'rebase', 'continue'))

  const commit = async () => {
    const subject = message.trim().split('\n')[0]!
    const ok = await perform(t.commit, (amend ? t.done.amend : t.done.commit)(subject), () => window.gitree.commit(repo.path, message, amend))
    if (!ok) return false
    setMessage('')
    setAmend(false)
    setFocusMessage(0)
    setTarget(null)
    setView('history')
    return true
  }

  const toggleTerminal = useCallback(() => setTerminal((now) => ({ open: !now.open, opened: now.opened + (now.open ? 0 : 1) })), [])

  // Conflicts are resolved in the file list, so that is where a stopped merge or rebase leads.
  const halted = snapshot?.operation ?? null
  useEffect(() => {
    if (halted) setView('status')
  }, [halted])

  const startCommit = useCallback(() => {
    setView('status')
    setFocusMessage((n) => n + 1)
  }, [])

  useEffect(() => {
    if (!active) return
    void refresh()
    const onFocus = () => void refresh()
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [active, refresh, settings])

  useEffect(
    () => {
      if (!active) return
      return window.gitree.onMenu((command) => {
        if (isModalOpen()) return
        if (command === 'view-status') setView('status')
        else if (command === 'view-history') setView('history')
        else if (command === 'toggle-sidebar') setSidebar((s) => !s)
        else if (command === 'refresh') void refresh()
        else if (command === 'commit') startCommit()
        else if (command === 'branch' || command === 'merge' || command === 'stash') openAction(command)
        else if (command === 'terminal') toggleTerminal()
        else if (command === 'fetch' || command === 'pull' || command === 'push') askTransfer(command)
      })
    },
    [active, refresh, startCommit, askTransfer, openAction, toggleTerminal],
  )

  const errorBar = <ErrorBar error={error} onDismiss={() => setError(null)} />
  if (!snapshot) return error ? errorBar : <p className="empty">{t.loading}</p>

  const current = snapshot.branches.find((b) => b.current)
  const close = () => {
    setDialog(null)
    setOperation(null)
  }
  const shared = { operation, onCancel: cancel, onClose: close }
  const dialogs = () => {
    switch (dialog?.kind) {
      case 'fetch':
        return <FetchDialog snapshot={snapshot} {...shared} onStart={(o) => perform(t.fetch, t.done.fetch, () => window.gitree.fetch(repo.path, o))} />
      case 'pull':
        return (
          <PullDialog repo={repo.path} snapshot={snapshot} {...shared} onStart={(o) => perform(t.pull, t.done.pull(`${o.remote}/${o.branch}`), () => window.gitree.pull(repo.path, o))} />
        )
      case 'push':
        return <PushDialog snapshot={snapshot} {...shared} onStart={(o) => perform(t.push, pushed(o), () => window.gitree.push(repo.path, o))} />
      case 'branch':
        return (
          <BranchDialog
            snapshot={snapshot}
            start={dialog.start}
            remove={dialog.remove}
            {...shared}
            onCreate={(name, ...rest) => perform(t.newBranch, t.done.createBranch(name), () => window.gitree.createBranch(repo.path, name, ...rest))}
            onDelete={(names, force) =>
              perform(t.deleteBranches, t.done.deleteBranches(names.join(', ')), () => window.gitree.deleteBranches(repo.path, names, force))
            }
          />
        )
      case 'merge':
        return (
          <MergeDialog
            snapshot={snapshot}
            source={dialog.source}
            {...shared}
            onMerge={(source, mergeCommit) =>
              perform(t.merge, t.done.merge(source.kind === 'commit' ? source.hash.slice(0, 7) : source.name), () =>
                window.gitree.merge(repo.path, source, mergeCommit),
              )
            }
          />
        )
      case 'stash':
        return <StashDialog {...shared} onStash={(o) => perform(t.stash, t.done.stash, () => window.gitree.stashSave(repo.path, o))} />
      case 'apply-stash':
        return (
          <ApplyStashDialog
            name={dialog.name}
            {...shared}
            onApply={(drop) => perform(t.applyStash, t.done.applyStash, () => window.gitree.stashApply(repo.path, dialog.hash, drop))}
          />
        )
      case 'drop-stash':
        return (
          <Modal
            title={t.deleteStash}
            subtitle={dialog.name}
            saveLabel={t.deleteStash}
            {...shared}
            onSave={() => perform(t.deleteStash, t.done.dropStash, () => window.gitree.stashDrop(repo.path, dialog.hash))}
          >
            <p>{t.deleteStashHint}</p>
          </Modal>
        )
      case 'checkout-remote':
        return <CheckoutRemoteDialog remoteBranch={dialog.remoteBranch} suggested={dialog.suggested} {...shared} onCheckout={checkout} />
      case 'checkout-commit':
        return <CheckoutCommitDialog hash={dialog.hash} snapshot={snapshot} {...shared} onCheckout={checkout} />
      case 'abort':
        return (
          <Modal title={t.abort[dialog.operation]} saveLabel={t.abort[dialog.operation]} {...shared} onSave={() => abort(dialog.operation)}>
            <p>{t.abortHint}</p>
          </Modal>
        )
      default:
        return null
    }
  }

  const content =
    view === 'status' ? (
      <FileStatusView
        repo={repo.path}
        active={active}
        snapshot={snapshot}
        revision={revision}
        message={message}
        setMessage={setMessage}
        amend={amend}
        setAmend={setAmend}
        focusMessage={focusMessage}
        act={act}
        onCommit={commit}
      />
    ) : (
      <HistoryView
        repo={repo.path}
        snapshot={snapshot}
        revision={revision}
        target={target}
        onOpenStatus={() => setView('status')}
        onCheckout={(hash) => requestCheckout({ kind: 'commit', hash })}
        onCommitMenu={commitMenu}
        onError={report}
      />
    )

  return (
    <>
      {errorBar}
      {notice && (
        <div className="notice" role="status">
          <span className="name">{notice.text}</span>
          <button onClick={() => setOperation(notice.operation)}>{t.showLog}</button>
          <button onClick={() => setNotice(null)}>{t.dismiss}</button>
        </div>
      )}
      <Toolbar
        changes={snapshot.status.staged.length + snapshot.status.unstaged.length}
        ahead={current?.ahead ?? 0}
        behind={current?.behind ?? 0}
        hasRemotes={snapshot.remoteNames.length > 0}
        onCommit={startCommit}
        onTransfer={askTransfer}
        onAction={openAction}
        onTerminal={toggleTerminal}
        onSettings={onSettings}
      />
      {halted && (
        <div className="banner">
          <strong>{t.operations[halted]}</strong>
          <span className="name">{t.operationHint[halted]}</span>
          {halted === 'rebase' && (
            <button className="primary" onClick={() => void continueRebase()}>
              {t.continueRebase}
            </button>
          )}
          <button onClick={() => setDialog({ kind: 'abort', operation: halted })}>{t.abort[halted]}</button>
        </div>
      )}
      <SplitPane name="terminal" direction="column" initial={380} min={140} collapsed={!terminal.open}>
        {sidebar ? (
          <SplitPane name="sidebar" direction="row" initial={220} min={150}>
            <Sidebar
              snapshot={snapshot}
              view={view}
              onView={setView}
              onActivate={activate}
              onMenu={sidebarMenu}
              onReveal={(hash) => {
                setTarget({ hash })
                setView('history')
              }}
            />
            {content}
          </SplitPane>
        ) : (
          content
        )}
        <Terminal repo={repo.path} opened={terminal.opened} onFinished={() => void refresh()} onClose={toggleTerminal} />
      </SplitPane>
      {!dialog && operation && <OperationDialog key={operation.title} operation={operation} onCancel={cancel} onClose={() => setOperation(null)} />}
      {dialogs()}
    </>
  )
}
