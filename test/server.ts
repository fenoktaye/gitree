import { readFileSync } from 'node:fs'
import { createServer, type IncomingMessage } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { sampleRepo } from './helpers.ts'

export const TOKEN = 'gizli-jeton'
/** One a shell would change if it were not quoted. */
export const ODD_TOKEN = `gizli "tırnak' $HOME %s \\n jeton`

/** A GitLab server with one user and 101 projects, of which ekip/uygulama can be cloned with the user's token. */
export async function gitServer() {
  const repo = sampleRepo()
  repo.git('update-server-info')
  const basic = [TOKEN, ODD_TOKEN].map((token) => `Basic ${Buffer.from(`ayse:${token}`).toString('base64')}`)
  const allowed = ({ url, headers }: IncomingMessage) =>
    url!.startsWith('/api/') ? headers.authorization === `Bearer ${TOKEN}` : basic.includes(headers.authorization ?? '')
  const requests: string[] = []
  const http = createServer((req, res) => {
    requests.push(req.url!)
    const url = new URL(req.url!, 'http://x')
    if (!allowed(req)) {
      return void res.writeHead(401, { 'WWW-Authenticate': 'Basic realm="x"' }).end('{}')
    }
    if (url.pathname === '/api/v4/user') return void res.end(JSON.stringify({ username: 'ayse' }))
    if (url.pathname === '/api/v4/projects') {
      const page = Number(url.searchParams.get('page'))
      const project = (path: string) => ({ path_with_namespace: path, description: 'Açıklama', visibility: 'private', http_url_to_repo: `${origin}/${path}.git` })
      if (page === 1) res.setHeader('Link', `<${origin}/api/v4/projects?page=2>; rel="next"`)
      return void res.end(JSON.stringify(page === 1 ? [project('ekip/uygulama'), ...Array.from({ length: 99 }, (_, i) => project(`ekip/depo-${i}`))] : [project('ekip/son')]))
    }
    try {
      res.end(readFileSync(join(repo.path, '.git', url.pathname.replace(/^\/ekip\/uygulama\.git/, ''))))
    } catch {
      res.writeHead(404).end()
    }
  }).listen(0, '127.0.0.1')
  await new Promise((resolve) => http.once('listening', resolve))
  const origin = `http://127.0.0.1:${(http.address() as AddressInfo).port}`
  const close = () => {
    http.closeAllConnections()
    http.close()
  }
  return { origin, repo, requests, close }
}
