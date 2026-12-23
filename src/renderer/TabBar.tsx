import { useEffect, useRef } from 'react'
import { t } from '../shared/strings.ts'
import type { TabAction, Tabs } from '../shared/tabs.ts'
import { Icon } from './Icon.tsx'

interface Props {
  tabs: Tabs
  dispatch: (action: TabAction) => void
  onSettings: () => void
}

export function TabBar({ tabs, dispatch, onSettings }: Props) {
  const strip = useRef<HTMLDivElement>(null)
  useEffect(() => {
    strip.current?.querySelector('.tab.active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [tabs.active, tabs.list.length])

  return (
    <div className="tab-bar">
      <div className="tab-strip" role="tablist" aria-label={t.tabs} ref={strip}>
        {tabs.list.map(({ id, repo }) => {
          const name = repo?.name ?? t.newTab
          return (
            <div
              key={id}
              role="presentation"
              className={id === tabs.active ? 'tab active' : 'tab'}
              onAuxClick={(e) => e.button === 1 && dispatch({ type: 'close', id })}
            >
              <button
                role="tab"
                aria-selected={id === tabs.active}
                className="tab-name"
                title={repo?.path ?? name}
                onClick={() => dispatch({ type: 'select', id })}
              >
                {name}
              </button>
              <button className="tab-close" aria-label={t.closeTabOf(name)} title={t.closeTab} onClick={() => dispatch({ type: 'close', id })}>
                ×
              </button>
            </div>
          )
        })}
      </div>
      <button className="tab-new" aria-label={t.newTab} title={t.newTab} onClick={() => dispatch({ type: 'new' })}>
        +
      </button>
      <button className="tab-settings" aria-label={t.globalSettings} title={t.globalSettings} onClick={onSettings}>
        <Icon name="settings" />
      </button>
    </div>
  )
}
