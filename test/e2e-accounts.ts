// Drives the real app against a local server that wants a password: saved sign-ins, accounts, listing, clone, fetch.
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { answerFolderDialog, SHOTS, starter, step, watch } from './app.ts'
import { gitServer, TOKEN } from './server.ts'

const server = await gitServer()
const { launch, globalConfig, profile } = starter()
// A saved sign-in the server refuses: gitree's own account has to win over it.
writeFileSync(globalConfig, `[credential "${server.origin}"]\n\tusername = ayse\n\thelper = "!f() { test $1 != get || printf 'username=ayse\\\\npassword=eski\\\\n'; }; f"\n`)
const folder = realpathSync(mkdtempSync(join(tmpdir(), 'gitree-klonlar-')))
let app = await launch()
try {
  let page = await app.firstWindow()
  const problems = watch(page)
  const shot = (name: string) => page.screenshot({ path: join(SHOTS, `${name}.png`) })
  const dialog = page.getByRole('dialog')
  const add = () => dialog.getByRole('button', { name: 'Add Account' }).click()

  // A repository on the list tells gitree which servers to ask git about.
  server.repo.git('remote', 'set-url', 'origin', `${server.origin}/ekip/uygulama.git`)
  await answerFolderDialog(app, server.repo.path)
  await page.getByRole('button', { name: 'Open…' }).click()
  await page.locator('.commits .row').first().waitFor()
  await page.getByRole('button', { name: 'New Tab' }).last().click()
  await page.getByRole('button', { name: 'Remote', exact: true }).click()
  const accounts = page.getByRole('list', { name: 'Accounts' })
  await accounts.getByRole('button', { name: 'ayse' }).filter({ hasText: 'Saved on this computer by git' }).click()
  await page.getByRole('alert').getByText('cannot list').waitFor()
  await shot('20-device-account')
  step('lists a sign-in that git has saved')
  server.repo.git('remote', 'remove', 'origin')

  await page.getByRole('button', { name: 'Add Account…' }).click()
  await dialog.getByLabel('Service').selectOption('gitlab')
  await dialog.getByRole('textbox', { name: 'Server' }).fill(server.origin)
  await dialog.getByLabel('Access token').fill('yanlis')
  await add()
  await dialog.getByRole('alert').getByText('did not accept the token').waitFor()
  await shot('21-add-account')
  step('refuses a token the server does not accept')

  await dialog.getByLabel('Access token').fill(TOKEN)
  await add()
  const noKeyring =
    process.platform === 'linux' && (await app.evaluate(({ safeStorage }) => safeStorage.getSelectedStorageBackend())) === 'basic_text'
  if (noKeyring) {
    await dialog.getByRole('alert').getByText('no keyring').waitFor()
    step('saves no password without a keyring; the rest needs one and was SKIPPED')
  } else {
    await dialog.waitFor({ state: 'detached' })
    const repos = page.getByRole('list', { name: 'Repositories' })
    await repos.getByText('ekip/son').waitFor()
    assert.equal(await repos.getByRole('listitem').count(), 101)
    assert.equal(await accounts.getByRole('listitem').count(), 1)
    const file = readFileSync(join(profile, 'accounts.json'), 'utf8')
    assert.match(file, /"username": "ayse"/)
    assert.ok(!file.includes(TOKEN) && !file.includes(Buffer.from(TOKEN).toString('base64')))
    await shot('22-remote-repositories')
    step('adds an account, encrypts its token and lists its repositories')

    await page.getByRole('searchbox').fill('uygulama')
    assert.equal(await repos.getByRole('listitem').count(), 1)
    await repos.getByRole('button', { name: 'Clone…' }).click()
    await answerFolderDialog(app, folder)
    await dialog.getByRole('button', { name: 'Choose…' }).click()
    await dialog.getByText(folder).waitFor()
    await dialog.getByLabel('New folder name').fill('../kaçak')
    await dialog.getByRole('button', { name: 'Clone', exact: true }).click()
    await dialog.locator('.log .bad', { hasText: 'cannot be used' }).waitFor()
    await dialog.getByLabel('New folder name').fill('uygulama')
    await shot('23-clone')
    await dialog.getByRole('button', { name: 'Clone', exact: true }).click()
    await page.getByRole('tab', { name: 'uygulama' }).waitFor()
    const visible = page.locator('.tab-page:not([hidden])')
    await visible.locator('.commits .row').first().waitFor()
    assert.ok(!readFileSync(join(folder, 'uygulama/.git/config'), 'utf8').includes(TOKEN))
    step('clones a repository and opens it')

    await page.getByRole('button', { name: 'New Tab' }).last().click()
    await page.getByRole('button', { name: 'Clone…' }).click()
    const address = dialog.getByLabel('Address')
    await address.fill('git@example.com:ekip/uygulama.git')
    await dialog.getByText('Your ssh keys').waitFor()
    await address.fill(`${server.origin.replace('//', '//ayse:gizli@')}/ekip/uygulama.git`)
    await dialog.getByRole('button', { name: 'Clone', exact: true }).click()
    await dialog.getByRole('alert').getByText('Leave the password out').waitFor()
    await address.fill(`${server.origin}/ekip/uygulama.git`)
    await dialog.getByText('ayse (Saved in gitree)').waitFor()
    assert.equal(await dialog.getByRole('alert').count(), 0)
    assert.equal(await dialog.getByLabel('New folder name').inputValue(), 'uygulama')
    await dialog.getByLabel('New folder name').fill('elle')
    await dialog.getByRole('button', { name: 'Choose…' }).click()
    await dialog.getByText(folder).waitFor()
    await shot('24-clone-address')
    await dialog.getByRole('button', { name: 'Clone', exact: true }).click()
    await page.getByRole('tab', { name: 'elle' }).waitFor()
    await visible.locator('.commits .row').first().waitFor()
    step('clones from a typed address and finds the account for it')

    await app.close()
    app = await launch()
    page = await app.firstWindow()
    await page.locator('.tab-page:not([hidden])').getByRole('button', { name: 'Fetch' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Fetch', exact: true }).click()
    await page.getByRole('status').getByText('Fetch completed.').waitFor()
    step('signs in with the saved account after a restart')

    await page.getByRole('button', { name: 'New Tab' }).last().click()
    await page.getByRole('button', { name: 'Remote', exact: true }).click()
    await page.getByRole('list', { name: 'Repositories' }).getByRole('button', { name: 'Open', exact: true }).waitFor()
    await page.getByRole('button', { name: 'Remove account ayse' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Remove Account' }).click()
    await page.getByRole('list', { name: 'Accounts' }).getByText('Saved on this computer by git').waitFor()
    assert.equal(readFileSync(join(profile, 'accounts.json'), 'utf8').trim(), '[]')
    step('shows what is on this computer already, and removes the account')
  }
  assert.deepEqual(problems, [])
  step('no errors in the page')
} finally {
  await app.close()
  server.close()
}
