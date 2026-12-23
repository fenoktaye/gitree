import assert from 'node:assert/strict'
import { test } from 'node:test'
import { layoutGraph } from '../src/shared/graph.ts'

const node = (hash: string, ...parents: string[]) => ({ hash, parents })

test('a linear history stays in one lane', () => {
  const rows = layoutGraph([node('c', 'b'), node('b', 'a'), node('a')])
  assert.deepEqual(rows.map((r) => r.lane), [0, 0, 0])
  assert.deepEqual(rows[0]!.segments.map((s) => s.part), ['bottom'])
  assert.deepEqual(rows[2]!.segments.map((s) => s.part), ['top'])
})

test('a merged branch opens and closes a lane', () => {
  const rows = layoutGraph([node('m', 'b', 'f'), node('f', 'a'), node('b', 'a'), node('a')])
  assert.deepEqual(rows.map((r) => r.lane), [0, 1, 0, 0])
  assert.deepEqual(
    rows[3]!.segments.map((s) => [s.from, s.to, s.part]),
    [[0, 0, 'top'], [1, 0, 'top']],
  )
})

test('every line that leaves a row enters the next one', () => {
  const rows = layoutGraph([
    node('t1', 'm'),
    node('t2', 'x', 'y', 'z'),
    node('m', 'x', 'y'),
    node('x', 'r'),
    node('z', 'r'),
    node('y', 'r'),
    node('r'),
    node('other'),
  ])
  const lanes = (i: number, side: 'in' | 'out') =>
    [...new Set(rows[i]!.segments.filter((s) => s.part !== (side === 'in' ? 'bottom' : 'top')).map((s) => (side === 'in' ? s.from : s.to)))].sort()
  for (let i = 0; i + 1 < rows.length; i++) assert.deepEqual(lanes(i, 'out'), lanes(i + 1, 'in'), `row ${i}`)
})
