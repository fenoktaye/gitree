import { execFileSync } from 'node:child_process'
import { mkdtempSync, realpathSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

export interface TestRepo {
  path: string
  git: (...args: string[]) => string
  write: (name: string, content: string | Buffer) => void
}

export function emptyRepo(name = 'repo'): TestRepo {
  const path = realpathSync(mkdtempSync(join(tmpdir(), `gitree-${name}-`)))
  // Keeps the developer's own git settings out of the tests.
  const env = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' }
  const git = (...args: string[]) => execFileSync('git', args, { cwd: path, encoding: 'utf8', env, stdio: ['ignore', 'pipe', 'pipe'] })
  git('init', '--quiet', '--initial-branch=main')
  git('config', 'user.name', 'Ayşe Örnek')
  git('config', 'user.email', 'ayse@example.com')
  git('config', 'commit.gpgsign', 'false')
  git('config', 'core.autocrlf', 'false')
  return { path, git, write: (file, content) => writeFileSync(join(path, file), content) }
}

export const numbered = (n: number, change: Record<number, string> = {}) =>
  Array.from({ length: n }, (_, i) => change[i + 1] ?? `satır ${i + 1}`).join('\n') + '\n'

/** main and a feature branch that were merged, one unmerged branch, a tag, a stash and a remote. */
export function sampleRepo(): TestRepo {
  const repo = emptyRepo('sample')
  const { git, write } = repo
  let minute = 0
  const save = (message: string) => {
    git('add', '-A')
    const date = `2026-12-01T10:${String(minute++).padStart(2, '0')}:00+03:00`
    git('-c', `user.name=Ayşe Örnek`, 'commit', '--quiet', '-m', message, `--date=${date}`)
  }
  write('README.md', '# Örnek\n')
  write('uygulama.txt', numbered(40))
  save('İlk commit')
  git('switch', '--quiet', '-c', 'feature/giris')
  write('giris.txt', 'giriş ekranı\n')
  save('Giriş ekranını ekle')
  write('giris.txt', 'giriş ekranı\nparola alanı\n')
  save('Parola alanını ekle')
  git('switch', '--quiet', 'main')
  write('README.md', '# Örnek\n\nAçıklama.\n')
  save('Açıklama yaz')
  git('merge', '--quiet', '--no-ff', '-m', "Merge branch 'feature/giris'", 'feature/giris')
  git('tag', '-a', 'v0.1', '-m', 'v0.1')
  git('switch', '--quiet', '-c', 'deneme')
  write('deneme.txt', 'deneme\n')
  save('Deneme çalışması')
  git('switch', '--quiet', 'main')
  write('README.md', '# Örnek\n\nAçıklama.\n\nKurulum.\n')
  save('Kurulum bölümünü ekle')
  git('remote', 'add', 'origin', 'https://example.invalid/ornek.git')
  git('update-ref', 'refs/remotes/origin/main', 'HEAD~1')
  git('branch', '--quiet', '--set-upstream-to=origin/main', 'main')
  write('README.md', 'saklanan\n')
  git('stash', 'push', '--quiet', '-m', 'yarım kalan')
  return repo
}
