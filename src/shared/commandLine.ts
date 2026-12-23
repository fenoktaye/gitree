import { t } from './strings.ts'

/** Global git options that would make a command work in another folder. */
const OTHER_FOLDER = ['-C', '--git-dir', '--work-tree']

export type CommandLine = { args: string[]; error?: undefined } | { args?: undefined; error: string }

/**
 * Reads a line typed in the terminal. No shell is involved: quotes are understood,
 * and what only a shell could do is refused instead of being passed to git.
 */
export function parseCommandLine(line: string): CommandLine {
  const words: string[] = []
  let word: string | null = null
  let quote: string | null = null
  for (let i = 0; i < line.length; i++) {
    const c = line[i]!
    const next = line[i + 1]
    if (quote) {
      if (c === quote) quote = null
      else if (c === '\\' && quote === '"' && (next === '"' || next === '\\')) word += line[++i]!
      else word += c
    } else if (c === '"' || c === "'") {
      quote = c
      word ??= ''
    } else if (/\s/.test(c)) {
      if (word !== null) words.push(word)
      word = null
    } else if ('|&;<>`'.includes(c) || (c === '$' && next === '(')) return { error: t.noShell(c) }
    else if (c === '\\' && next !== undefined && /[\s"'\\]/.test(next)) word = (word ?? '') + line[++i]!
    else word = (word ?? '') + c
  }
  if (quote) return { error: t.openQuote }
  if (word !== null) words.push(word)

  const [program, ...args] = words
  if (program !== 'git') return { error: t.onlyGit }
  for (let i = 0; args[i]?.startsWith('-'); i++) {
    if (OTHER_FOLDER.includes(args[i]!.split('=')[0]!)) return { error: t.onlyThisRepo(args[i]!.split('=')[0]!) }
    if (args[i] === '-c') i++
  }
  return { args }
}
