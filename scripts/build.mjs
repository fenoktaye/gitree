import { build } from 'esbuild'
import { cp, rm } from 'node:fs/promises'

await rm('dist', { recursive: true, force: true })
const common = { bundle: true, sourcemap: true, logLevel: 'info', legalComments: 'none' }
await Promise.all([
  build({ ...common, entryPoints: ['src/main/main.ts'], outfile: 'dist/main.cjs', platform: 'node', format: 'cjs', target: 'node24', external: ['electron'] }),
  build({ ...common, entryPoints: ['src/preload/preload.ts'], outfile: 'dist/preload.cjs', platform: 'node', format: 'cjs', target: 'node24', external: ['electron'] }),
  build({
    ...common,
    entryPoints: ['src/renderer/index.tsx'],
    outfile: 'dist/renderer.js',
    platform: 'browser',
    format: 'iife',
    target: 'chrome150',
    jsx: 'automatic',
    minify: true,
    define: { 'process.env.NODE_ENV': '"production"' },
  }),
  cp('src/renderer/index.html', 'dist/index.html'),
  cp('src/renderer/styles.css', 'dist/styles.css'),
  cp('assets/icon.png', 'dist/icon.png'),
])
