import type { DiffLine, Hunk } from './types.ts'

export interface ParsedDiff {
  header: string[]
  hunks: Hunk[]
  binary: boolean
}

const HUNK = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/

/**
 * Parses the unified diff of a single file. Hunk bodies are read by the line
 * counts in their header, so content that looks like a diff header is safe.
 */
export function parseDiff(text: string): ParsedDiff {
  const lines = text.split('\n')
  if (lines.at(-1) === '') lines.pop()
  const header: string[] = []
  const hunks: Hunk[] = []
  let i = 0
  while (i < lines.length && !HUNK.test(lines[i]!)) header.push(lines[i++]!)

  while (i < lines.length) {
    const match = HUNK.exec(lines[i]!)
    if (!match) break
    const hunk: Hunk = {
      header: lines[i]!,
      oldStart: Number(match[1]),
      oldCount: Number(match[2] ?? 1),
      newStart: Number(match[3]),
      newCount: Number(match[4] ?? 1),
      lines: [],
    }
    i++
    let oldNo = hunk.oldStart
    let newNo = hunk.newStart
    const oldEnd = oldNo + hunk.oldCount
    const newEnd = newNo + hunk.newCount
    while (i < lines.length) {
      const raw = lines[i]!
      const kind = raw[0] as DiffLine['kind'] | undefined
      if (kind !== '\\' && oldNo >= oldEnd && newNo >= newEnd) break
      const line: DiffLine = { kind: kind ?? ' ', text: raw.slice(1) }
      if (kind === '-') line.oldNo = oldNo++
      else if (kind === '+') line.newNo = newNo++
      else if (kind !== '\\') {
        line.oldNo = oldNo++
        line.newNo = newNo++
      }
      hunk.lines.push(line)
      i++
    }
    hunks.push(hunk)
  }
  const binary = header.some((l) => l.startsWith('Binary files ') || l === 'GIT binary patch')
  return { header, hunks, binary }
}

/** Builds a patch with one hunk. Mode changes are left out: they belong to the file, not the hunk. */
export function hunkPatch(diff: ParsedDiff, index: number): string {
  const hunk = diff.hunks[index]
  if (!hunk) throw new Error('Hunk not found')
  const header = diff.header.filter((l) => !/^(old|new) mode /.test(l))
  const body = hunk.lines.map((l) => l.kind + l.text)
  return [...header, hunk.header, ...body].join('\n') + '\n'
}
