import { Fragment, useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { flushSync } from 'react-dom'
import { parseAnsi } from '../shared/ansi.ts'
import { EXAMPLES } from '../shared/gitExamples.ts'
import { t } from '../shared/strings.ts'
import { messageOf } from './ErrorBar.tsx'

interface Props {
  repo: string
  /** Goes up each time the terminal is opened, to give its input the focus. */
  opened: number
  onFinished: () => void
  onClose: () => void
}

interface Block {
  id: number
  command: string
  output: string
  running: boolean
  /** Why it did not run, or a code other than 0. */
  error?: string
}

const MAX_BLOCKS = 100

export function Terminal({ repo, opened, onFinished, onClose }: Props) {
  const [blocks, setBlocks] = useState<Block[]>([])
  const [line, setLine] = useState('')
  const [help, setHelp] = useState(true)
  const history = useRef<string[]>([])
  const position = useRef(0)
  const nextId = useRef(0)
  const input = useRef<HTMLInputElement>(null)
  const screen = useRef<HTMLDivElement>(null)
  const running = blocks.at(-1)?.running ?? false

  useEffect(() => {
    if (opened) input.current?.focus()
  }, [opened])
  useEffect(() => {
    const box = screen.current
    if (box) box.scrollTop = box.scrollHeight
  }, [blocks])

  const changeLast = (change: (block: Block) => Block) => setBlocks((all) => all.map((b, i) => (i === all.length - 1 ? change(b) : b)))
  useEffect(
    () =>
      window.gitree.onTerminal((path, output) => {
        if (path === repo) changeLast((b) => ({ ...b, output: b.output + output }))
      }),
    [repo],
  )

  const run = async (text: string) => {
    const command = text.trim()
    if (!command || running) return
    if (history.current.at(-1) !== command) history.current.push(command)
    position.current = history.current.length
    setLine('')
    setBlocks((all) => [...all, { id: nextId.current++, command, output: '', running: true }].slice(-MAX_BLOCKS))
    let error: string | undefined
    try {
      const code = await window.gitree.terminalRun(repo, command)
      if (code === null) error = t.cancelled
      else if (code !== 0) error = t.exitCode(code)
    } catch (e) {
      error = messageOf(e)
    }
    changeLast((b) => ({ ...b, running: false, ...(error !== undefined && { error }) }))
    input.current?.focus()
    onFinished()
  }

  const recall = (step: number) => {
    position.current = Math.max(0, Math.min(history.current.length, position.current + step))
    setLine(history.current[position.current] ?? '')
  }

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') void run(line)
    else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') recall(e.key === 'ArrowUp' ? -1 : 1)
    else if (e.key === 'c' && e.ctrlKey && running) void window.gitree.terminalStop(repo)
    else return
    e.preventDefault()
  }

  /** Puts a command in the input with its first <part> selected, ready to be typed over. */
  const insert = (command: string) => {
    // The text has to be in the input before a part of it can be selected.
    flushSync(() => setLine(command))
    const part = /<[^>]+>/.exec(command)
    input.current?.focus()
    if (part) input.current?.setSelectionRange(part.index, part.index + part[0].length)
  }

  return (
    <section className="terminal" aria-label={t.terminal}>
      <header>
        <strong>{t.terminal}</strong>
        <span className="name" title={repo}>
          {repo}
        </span>
        <button aria-pressed={help} onClick={() => setHelp(!help)}>
          {t.examples}
        </button>
        <button onClick={() => setBlocks((all) => all.filter((b) => b.running))}>{t.clear}</button>
        <button onClick={onClose}>{t.close}</button>
      </header>
      <div className="terminal-body">
        <div className="terminal-main">
          <div className="screen" ref={screen} role="log" aria-label={t.log}>
            {blocks.length === 0 && <p className="hint">{t.terminalIntro}</p>}
            {blocks.map((b) => (
              <Fragment key={b.id}>
                <div className="command">$ {b.command}</div>
                <Output text={b.output} />
                {b.error && <div className="bad">{b.error}</div>}
              </Fragment>
            ))}
          </div>
          <div className="prompt">
            <span aria-hidden="true">$</span>
            <input
              ref={input}
              aria-label={t.terminalInput}
              placeholder="git status"
              spellCheck={false}
              autoCapitalize="off"
              autoComplete="off"
              value={line}
              onChange={(e) => setLine(e.target.value)}
              onKeyDown={onKey}
            />
            {running ? (
              <button onClick={() => void window.gitree.terminalStop(repo)}>{t.stop}</button>
            ) : (
              <button disabled={!line.trim()} onClick={() => void run(line)}>
                {t.run}
              </button>
            )}
          </div>
        </div>
        {help && (
          <aside aria-label={t.examples}>
            {EXAMPLES.map(({ title, items }) => (
              <Fragment key={title}>
                <h2>{title}</h2>
                <ul>
                  {items.map(({ command, description, ready }) => (
                    <li key={command}>
                      <button className="example" onClick={() => insert(command)}>
                        <code>{command}</code>
                        <span>{description}</span>
                      </button>
                      {ready && (
                        <button className="run" disabled={running} aria-label={t.runCommand(command)} title={t.run} onClick={() => void run(command)}>
                          ▶
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              </Fragment>
            ))}
          </aside>
        )}
      </div>
    </section>
  )
}

const Output = ({ text }: { text: string }) =>
  text ? (
    <pre>
      {parseAnsi(text).map((p, i) => (
        <span key={i} className={p.style || undefined}>
          {p.text}
        </span>
      ))}
    </pre>
  ) : null
