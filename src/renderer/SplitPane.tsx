import { useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { t } from '../shared/strings.ts'

interface Props {
  /** Key under which the size is remembered. */
  name: string
  direction: 'row' | 'column'
  initial: number
  min: number
  /** Hides the second pane without unmounting it. */
  collapsed?: boolean
  children: [ReactNode, ReactNode]
}

/** Two panes with a draggable divider; the first has a fixed size and the second takes the rest. */
export function SplitPane({ name, direction, initial, min, collapsed = false, children }: Props) {
  const key = `split:${name}`
  const [size, setSize] = useState(() => Number(localStorage.getItem(key)) || initial)
  const box = useRef<HTMLDivElement>(null)
  const row = direction === 'row'

  const resize = (next: number) => {
    const rect = box.current!.getBoundingClientRect()
    const max = (row ? rect.width : rect.height) - min
    const value = Math.round(Math.max(min, Math.min(next, max)))
    setSize(value)
    localStorage.setItem(key, String(value))
  }
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
    const rect = box.current!.getBoundingClientRect()
    resize(row ? e.clientX - rect.left : e.clientY - rect.top)
  }
  const onKey = (e: KeyboardEvent) => {
    const step = { ArrowLeft: -16, ArrowUp: -16, ArrowRight: 16, ArrowDown: 16 }[e.key]
    if (step === undefined) return
    e.preventDefault()
    resize(size + step)
  }

  return (
    <div className={`split ${direction}`} ref={box}>
      <div className="pane" style={{ flex: collapsed ? '1 1 0' : `0 1 ${size}px`, [row ? 'minWidth' : 'minHeight']: min }}>
        {children[0]}
      </div>
      <div
        className="divider"
        hidden={collapsed}
        role="separator"
        aria-orientation={row ? 'vertical' : 'horizontal'}
        aria-label={t.resize(name)}
        aria-valuenow={size}
        tabIndex={0}
        onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
        onPointerMove={onMove}
        onKeyDown={onKey}
      />
      <div className="pane grow" hidden={collapsed}>{children[1]}</div>
    </div>
  )
}
