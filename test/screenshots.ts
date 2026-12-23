// Takes the README screenshots from the real app, on a made-up repository with a readable history.
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { answerFolderDialog, clickMenu, starter, step, watch } from './app.ts'

const OUT = 'docs/images'
mkdirSync(OUT, { recursive: true })

const PEOPLE = {
  maya: ['Maya Lindqvist', 'maya@example.com'],
  deniz: ['Deniz Aksoy', 'deniz@example.com'],
  sam: ['Sam Okafor', 'sam@example.com'],
} as const

function demoRepo(): { path: string; write: (file: string, content: string) => void } {
  // The folder name is what the tab shows, so it cannot carry a random suffix itself.
  const path = join(realpathSync(mkdtempSync(join(tmpdir(), 'gitree-shots-'))), 'trail-notes')
  mkdirSync(path)
  let clock = Date.parse('2026-11-30T09:12:00Z')
  const git = (who: keyof typeof PEOPLE, ...args: string[]) => {
    const [name, email] = PEOPLE[who]
    const date = new Date(clock).toISOString()
    execFileSync('git', args, {
      cwd: path,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: {
        ...process.env,
        GIT_CONFIG_GLOBAL: '/dev/null',
        GIT_CONFIG_NOSYSTEM: '1',
        GIT_AUTHOR_NAME: name,
        GIT_AUTHOR_EMAIL: email,
        GIT_COMMITTER_NAME: name,
        GIT_COMMITTER_EMAIL: email,
        GIT_AUTHOR_DATE: date,
        GIT_COMMITTER_DATE: date,
      },
    })
  }
  const write = (file: string, content: string) => {
    mkdirSync(dirname(join(path, file)), { recursive: true })
    writeFileSync(join(path, file), content)
  }
  const tick = () => (clock += 97 * 60_000)
  const commit = (who: keyof typeof PEOPLE, message: string, files: Record<string, string>) => {
    for (const [file, content] of Object.entries(files)) write(file, content)
    git(who, 'add', '-A')
    git(who, 'commit', '--quiet', '-m', message)
    tick()
  }
  const merge = (who: keyof typeof PEOPLE, branch: string) => {
    git(who, 'merge', '--quiet', '--no-ff', '-m', `Merge branch '${branch}'`, branch)
    tick()
  }

  git('maya', 'init', '--quiet', '--initial-branch=main')
  git('maya', 'config', 'user.name', PEOPLE.maya[0])
  git('maya', 'config', 'user.email', PEOPLE.maya[1])
  git('maya', 'config', 'core.autocrlf', 'false')
  commit('maya', 'Initial commit', { 'README.md': '# Trail notes\n', 'src/route.ts': ROUTE })
  commit('maya', 'Read GPX files', { 'src/gpx.ts': 'export const parse = (xml: string) => xml.split("<trkpt").slice(1)\n' })
  git('maya', 'switch', '--quiet', '-c', 'feature/elevation')
  commit('deniz', 'Add elevation profile', { 'src/elevation.ts': 'export const climb = (heights: number[]) => Math.max(...heights) - Math.min(...heights)\n' })
  commit('deniz', 'Smooth noisy elevation data', { 'src/smooth.ts': 'export const WINDOW = 5\n' })
  git('maya', 'switch', '--quiet', 'main')
  commit('sam', 'Describe how to import a route', { 'README.md': '# Trail notes\n\nDrop a GPX file to import a route.\n' })
  git('maya', 'switch', '--quiet', '-c', 'feature/offline-maps')
  commit('sam', 'Cache map tiles on disk', { 'src/tiles.ts': 'export const LIMIT_MB = 200\n' })
  git('maya', 'switch', '--quiet', 'main')
  merge('maya', 'feature/elevation')
  git('maya', 'tag', '-a', 'v1.0', '-m', 'v1.0')
  commit('maya', 'Show distance in kilometres', { 'src/units.ts': 'export const km = (metres: number) => (metres / 1000).toFixed(1)\n' })
  git('maya', 'switch', '--quiet', 'feature/offline-maps')
  commit('sam', 'Drop the oldest tiles when the cache is full', { 'src/tiles.ts': 'export const LIMIT_MB = 200\nexport const evict = (tiles: string[]) => tiles.slice(1)\n' })
  git('maya', 'switch', '--quiet', 'main')
  git('maya', 'switch', '--quiet', '-c', 'fix/empty-route')
  commit('deniz', 'Do not crash on a route without points', { 'src/route.ts': ROUTE.replace('  let total = 0\n', '  if (points.length < 2) return 0\n  let total = 0\n') })
  git('maya', 'switch', '--quiet', 'main')
  merge('maya', 'feature/offline-maps')
  merge('maya', 'fix/empty-route')
  git('maya', 'tag', '-a', 'v1.1', '-m', 'v1.1')
  git('maya', 'switch', '--quiet', '-c', 'feature/share-link')
  commit('sam', 'Create a link for a route', { 'src/share.ts': 'export const link = (id: string) => `/r/${id}`\n' })
  git('maya', 'switch', '--quiet', 'main')
  commit('maya', 'Remember the last opened route', { 'src/recent.ts': 'export const KEY = "last-route"\n' })
  commit('maya', 'Add keyboard shortcuts to the map', { 'src/keys.ts': 'export const ZOOM_IN = "+"\nexport const ZOOM_OUT = "-"\n' })
  git('maya', 'remote', 'add', 'origin', 'https://example.invalid/trail-notes.git')
  git('maya', 'update-ref', 'refs/remotes/origin/main', 'HEAD~2')
  git('maya', 'update-ref', 'refs/remotes/origin/feature/share-link', 'feature/share-link')
  git('maya', 'branch', '--quiet', '--set-upstream-to=origin/main', 'main')
  write('README.md', '# Trail notes\n\nWork in progress.\n')
  git('maya', 'stash', 'push', '--quiet', '-m', 'rewrite the introduction')
  return { path, write }
}

const ROUTE = `export interface Point { lat: number; lon: number }

const RADIUS = 6371000
const rad = (degrees: number) => (degrees * Math.PI) / 180

export function distance(a: Point, b: Point): number {
  const dLat = rad(b.lat - a.lat)
  const dLon = rad(b.lon - a.lon)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2
  return 2 * RADIUS * Math.asin(Math.sqrt(h))
}

export function length(points: Point[]): number {
  let total = 0
  for (let i = 1; i < points.length; i++) {
    total += distance(points[i - 1]!, points[i]!)
  }
  return total
}
`

const repo = demoRepo()
// English dates and a sharp image, whatever the language and the screen of the computer it runs on.
const app = await starter(['--force-device-scale-factor=2', '--lang=en-US', '-AppleLanguages', '(en-US)', '-AppleLocale', 'en_US']).launch()
try {
  const page = await app.firstWindow()
  const problems = watch(page)
  const both = async (name: string) => {
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme })
      await page.screenshot({ path: join(OUT, `${name}-${colorScheme}.png`) })
    }
    step(`${name}, light and dark`)
  }

  await answerFolderDialog(app, repo.path)
  await page.getByRole('button', { name: 'Open…' }).click()
  await page.getByRole('option').filter({ hasText: 'Do not crash on a route' }).click()
  await page.locator('.diff tr.add').first().waitFor()
  await both('history')

  repo.write('src/route.ts', ROUTE
    .replace('const RADIUS = 6371000', '/** Mean radius of the Earth, in metres. */\nconst RADIUS = 6_371_008')
    .replace('  let total = 0\n', '  if (points.length < 2) return 0\n  let total = 0\n')
    .replace('  return total\n', '  return Math.round(total)\n'))
  repo.write('src/export.ts', 'export const toGpx = () => "<gpx/>"\n')
  repo.write('src/keys.ts', 'export const ZOOM_IN = "+"\nexport const ZOOM_OUT = "-"\nexport const CENTER = "c"\n')
  await clickMenu(app, 'Refresh')
  await clickMenu(app, 'File status')
  const unstaged = page.getByRole('region', { name: 'Unstaged files', exact: true })
  await unstaged.getByRole('checkbox', { name: 'Stage src/keys.ts', exact: true }).click()
  await page.getByRole('region', { name: 'Staged files', exact: true }).getByText('keys.ts').waitFor()
  await unstaged.getByRole('button', { name: 'route.ts' }).click()
  await page.locator('.hunk').nth(1).waitFor()
  await both('file-status')
  if (problems.length) throw new Error(problems.join('\n'))
} finally {
  await app.close()
}
