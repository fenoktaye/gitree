import assert from 'node:assert/strict'
import { test } from 'node:test'
import { runTyped } from '../src/main/exec.ts'
import { parseAnsi } from '../src/shared/ansi.ts'
import { parseCommandLine } from '../src/shared/commandLine.ts'
import { EXAMPLES } from '../src/shared/gitExamples.ts'
import { sampleRepo } from './helpers.ts'

test('understands quotes and what git writes with special characters', () => {
  assert.deepEqual(parseCommandLine('git  commit -m "iki kelime \\"x\\"" -- \'a b\'').args, ['commit', '-m', 'iki kelime "x"', '--', 'a b'])
  assert.deepEqual(parseCommandLine('git show HEAD^ stash@{0} HEAD~1:a\\ b').args, ['show', 'HEAD^', 'stash@{0}', 'HEAD~1:a b'])
  assert.deepEqual(parseCommandLine('git log --format="%h | %s" ""').args, ['log', '--format=%h | %s', ''])
})

test('refuses anything but git in this repository', () => {
  for (const line of ['cd ..', 'ls', '', 'GIT status', './git status']) assert.match(parseCommandLine(line).error!, /Only git/, line)
  for (const line of ['git log | head', 'git status && ls', 'git status; ls', 'git diff > x', 'git log `x`', 'git log $(x)', 'git switch <branch>'])
    assert.match(parseCommandLine(line).error!, /no shell/, line)
  for (const line of ['git -C /tmp status', 'git --git-dir=/x log', 'git -c a.b=c --work-tree /x status']) assert.match(parseCommandLine(line).error!, /always run in this/, line)
  assert.match(parseCommandLine('git commit -m "x').error!, /not closed/)
})

test('colours text and lets progress overwrite itself', () => {
  assert.deepEqual(parseAnsi('\x1b[1;32m+a\x1b[m\n%1\r%2\r%100, done\n'), [
    { text: '+a', style: 'fg2 bold' },
    { text: '\n%100, done\n', style: '' },
  ])
})

test('every ready command runs, and one that needs an editor fails', async () => {
  const { path } = sampleRepo()
  const run = async (line: string) => {
    let output = ''
    const code = await runTyped(path, parseCommandLine(line).args!, new AbortController().signal, (text) => (output += text))
    return { code, output }
  }
  for (const { command, ready } of EXAMPLES.flatMap((e) => e.items)) {
    if (ready) assert.equal((await run(command)).code, 0, command)
    else assert.match(command, /<|HEAD~1/)
  }
  assert.match((await run('git log --oneline -1')).output, /\x1b\[33m/)
  assert.match((await run('git commit --allow-empty')).output, /problem with the editor/)
  assert.notEqual((await run('git yok')).code, 0)
})
