import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DEFAULTS, toSettings } from '../src/shared/settings.ts'
import { NO_TABS, tabsReducer, type TabAction } from '../src/shared/tabs.ts'

const repo = (name: string) => ({ path: `/${name}`, name })
const after = (...actions: TabAction[]) => {
  const { list, active } = actions.reduce(tabsReducer, NO_TABS)
  return { names: list.map((t) => t.repo?.name ?? '-'), active: list.findIndex((t) => t.id === active) }
}
const open = (name: string): TabAction => ({ type: 'open', repo: repo(name) })

test('opens repositories in tabs, once each', () => {
  assert.deepEqual(after(open('a')), { names: ['a'], active: 0 })
  assert.deepEqual(after(open('a'), open('b')), { names: ['a', 'b'], active: 1 })
  assert.deepEqual(after(open('a'), { type: 'new' }, open('b')), { names: ['a', 'b'], active: 1 })
  assert.deepEqual(after(open('a'), open('b'), open('a')), { names: ['a', 'b'], active: 0 })
  assert.deepEqual(after(open('a'), open('b'), { type: 'new' }, open('a')), { names: ['a', 'b'], active: 0 })
  assert.deepEqual(after(open('a'), { type: 'new' }, { type: 'step', by: 1 }, { type: 'new' }), { names: ['a', '-'], active: 1 })
})

test('closing keeps a neighbour in front and never leaves the window empty', () => {
  const three = [open('a'), open('b'), open('c')]
  assert.deepEqual(after(...three, { type: 'close', id: 2 }), { names: ['a', 'b'], active: 1 })
  assert.deepEqual(after(...three, { type: 'close', id: 0 }), { names: ['b', 'c'], active: 1 })
  assert.deepEqual(after(...three, { type: 'select', id: 1 }, { type: 'close', id: 1 }), { names: ['a', 'c'], active: 1 })
  assert.deepEqual(after(open('a'), { type: 'close', id: 0 }), { names: ['-'], active: 0 })
})

test('restores tabs and steps through them in a circle', () => {
  const restore: TabAction = { type: 'restore', repos: [repo('a'), repo('b')], active: '/b' }
  assert.deepEqual(after(restore), { names: ['a', 'b'], active: 1 })
  assert.deepEqual(after(restore, { type: 'step', by: 1 }), { names: ['a', 'b'], active: 0 })
  assert.deepEqual(after({ type: 'restore', repos: [], active: null }), { names: ['-'], active: 0 })
})

test('ignores invalid stored settings', () => {
  assert.deepEqual(toSettings(null), DEFAULTS)
  assert.deepEqual(toSettings({ theme: 'pink', contextLines: 0, tabSize: 2 }), { ...DEFAULTS, tabSize: 2 })
})
