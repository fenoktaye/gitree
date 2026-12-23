export interface Styled {
  text: string
  /** Class names: `fg0` to `fg7`, `bold`; empty for plain text. */
  style: string
}

/** Turns terminal output into styled pieces. Colours and bold are kept, other control codes dropped. */
export function parseAnsi(output: string): Styled[] {
  // A carriage return starts the line over, which is how progress is shown.
  const text = output.replaceAll('\r\n', '\n').replace(/[^\n]*\r/g, '')
  const pieces: Styled[] = []
  let color: number | null = null
  let bold = false
  let from = 0
  const push = (until: number) => {
    if (until > from) pieces.push({ text: text.slice(from, until), style: [color === null ? '' : `fg${color}`, bold ? 'bold' : ''].join(' ').trim() })
  }
  for (const match of text.matchAll(/\x1b\[([\d;]*)([A-Za-z])/g)) {
    push(match.index)
    from = match.index + match[0].length
    if (match[2] !== 'm') continue
    for (const code of (match[1] || '0').split(';').map(Number)) {
      if (code === 0) [color, bold] = [null, false]
      else if (code === 1) bold = true
      else if (code === 22) bold = false
      else if (code === 39) color = null
      else if (code >= 30 && code <= 37) color = code - 30
      else if (code >= 90 && code <= 97) color = code - 90
    }
  }
  push(text.length)
  return pieces
}
