import { useCallback, useEffect, useReducer, useState } from 'react'
import { DEFAULTS, type Settings } from '../shared/settings.ts'
import { NO_TABS, tabsReducer } from '../shared/tabs.ts'
import type { RepoInfo } from '../shared/types.ts'
import { ErrorBar, messageOf } from './ErrorBar.tsx'
import { GlobalSettingsDialog } from './GlobalSettingsDialog.tsx'
import { isModalOpen } from './Modal.tsx'
import { Repository } from './Repository.tsx'
import { RepositoryList } from './RepositoryList.tsx'
import { RepoSettingsDialog } from './RepoSettingsDialog.tsx'
import { SettingsContext } from './settingsContext.ts'
import { TabBar } from './TabBar.tsx'

type Dialog = { kind: 'global' } | { kind: 'repo'; repo: RepoInfo }

export function App() {
  const [tabs, dispatch] = useReducer(tabsReducer, NO_TABS)
  const [settings, setSettings] = useState<Settings>(DEFAULTS)
  const [ready, setReady] = useState(false)
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [error, setError] = useState<string | null>(null)
  const activeTab = tabs.list.find((t) => t.id === tabs.active)!

  useEffect(() => {
    const start = async () => {
      setSettings(await window.gitree.settings())
      const { repos, active, errors } = await window.gitree.restoreTabs()
      dispatch({ type: 'restore', repos, active })
      if (errors.length) setError(errors.join('\n'))
    }
    start()
      .catch((e) => setError(messageOf(e)))
      .finally(() => setReady(true))
  }, [])

  useEffect(() => {
    if (!ready) return
    const paths = tabs.list.flatMap((t) => (t.repo ? [t.repo.path] : []))
    window.gitree.saveTabs(paths, activeTab.repo?.path ?? null).catch((e) => setError(messageOf(e)))
  }, [ready, tabs])

  useEffect(() => {
    document.title = activeTab.repo ? `${activeTab.repo.name} — gitree` : 'gitree'
  }, [activeTab])

  useEffect(() => document.documentElement.style.setProperty('--tab-size', String(settings.tabSize)), [settings.tabSize])

  const open = useCallback(async (path?: string) => {
    try {
      const repo = path === undefined ? await window.gitree.openDialog() : await window.gitree.openRepo(path)
      if (!repo) return
      setError(null)
      dispatch({ type: 'open', repo })
    } catch (e) {
      setError(messageOf(e))
    }
  }, [])

  useEffect(
    () =>
      window.gitree.onMenu((command) => {
        if (isModalOpen()) return
        if (command === 'open') void open()
        else if (command === 'new-tab') dispatch({ type: 'new' })
        else if (command === 'next-tab') dispatch({ type: 'step', by: 1 })
        else if (command === 'previous-tab') dispatch({ type: 'step', by: -1 })
        else if (command === 'settings') setDialog({ kind: 'global' })
        else if (command === 'repo-settings' && activeTab.repo) setDialog({ kind: 'repo', repo: activeTab.repo })
        else if (command === 'close-tab') {
          // As in a browser, closing the last, empty tab closes the window.
          if (tabs.list.length === 1 && !activeTab.repo) void window.gitree.closeWindow()
          else dispatch({ type: 'close', id: tabs.active })
        }
      }),
    [open, tabs, activeTab],
  )

  if (!ready) return null
  return (
    <SettingsContext value={settings}>
      <div className="app">
        <TabBar tabs={tabs} dispatch={dispatch} onSettings={() => setDialog({ kind: 'global' })} />
        <ErrorBar error={error} onDismiss={() => setError(null)} />
        {tabs.list.map(({ id, repo }) => {
          const active = id === tabs.active
          return (
            // Hidden tabs stay mounted, so each keeps its view, selection and commit message.
            <div className="tab-page" role="tabpanel" hidden={!active} key={id}>
              {repo ? (
                <Repository repo={repo} active={active && !dialog} onSettings={() => setDialog({ kind: 'repo', repo })} />
              ) : (
                <RepositoryList active={active} onBrowse={() => void open()} onOpen={(path) => void open(path)} onCloned={(repo) => dispatch({ type: 'open', repo })} />
              )}
            </div>
          )
        })}
      </div>
      {dialog?.kind === 'global' && <GlobalSettingsDialog onSaved={setSettings} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'repo' && (
        <RepoSettingsDialog repo={dialog.repo} onSaved={() => setSettings((s) => ({ ...s }))} onClose={() => setDialog(null)} />
      )}
    </SettingsContext>
  )
}
