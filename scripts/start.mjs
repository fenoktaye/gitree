// Starts the built app. macOS takes the name and icon in the Dock and the menu bar from
// the app bundle, so there the app is packaged first; Electron's own would say "Electron".
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { join } from 'node:path'

let command
let args = process.argv.slice(2)
if (process.platform === 'darwin') {
  const { packageApp } = await import('./packageApp.mjs')
  command = join(await packageApp('darwin', process.arch, { quiet: true }), 'gitree.app/Contents/MacOS/gitree')
} else {
  command = createRequire(import.meta.url)('electron')
  args = [...args, '.']
}
const child = spawn(command, args, { stdio: 'inherit' })
child.on('error', (e) => {
  console.error(e.message)
  process.exitCode = 1
})
child.on('close', (code) => (process.exitCode = code ?? 0))
