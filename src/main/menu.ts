import { Menu, type MenuItemConstructorOptions } from 'electron'
import { t } from '../shared/strings.ts'
import type { MenuCommand } from '../shared/types.ts'

/** Menu places and shortcuts follow Sourcetree for Mac; Ctrl stands in for Cmd elsewhere. */
export function installMenu(send: (command: MenuCommand) => void): void {
  const item = (label: string, accelerator: string, command: MenuCommand): MenuItemConstructorOptions => ({
    label,
    accelerator,
    click: () => send(command),
  })
  const later = (label: string, accelerator: string): MenuItemConstructorOptions => ({ label, accelerator, enabled: false })
  const separator: MenuItemConstructorOptions = { type: 'separator' }
  const mac = process.platform === 'darwin'

  const globalSettings = item(t.dialog(t.settings), 'CmdOrCtrl+,', 'settings')
  const appMenu: MenuItemConstructorOptions = {
    role: 'appMenu',
    submenu: [
      { role: 'about' },
      separator,
      globalSettings,
      separator,
      { role: 'services' },
      separator,
      { role: 'hide' },
      { role: 'hideOthers' },
      { role: 'unhide' },
      separator,
      { role: 'quit' },
    ],
  }

  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      ...(mac ? [appMenu] : []),
      {
        label: t.file,
        submenu: [
          item(t.newTab, 'CmdOrCtrl+T', 'new-tab'),
          item(t.open, 'CmdOrCtrl+O', 'open'),
          item(t.closeTab, 'CmdOrCtrl+W', 'close-tab'),
          ...(mac ? [] : [separator, globalSettings, separator, { role: 'quit' } as const]),
        ],
      },
      { role: 'editMenu' },
      {
        label: t.view,
        submenu: [
          item(t.fileStatus, 'CmdOrCtrl+1', 'view-status'),
          item(t.history, 'CmdOrCtrl+2', 'view-history'),
          later(t.search, 'CmdOrCtrl+3'),
          separator,
          item(t.toggleSidebar, 'CmdOrCtrl+Shift+K', 'toggle-sidebar'),
          item(t.refresh, 'CmdOrCtrl+R', 'refresh'),
          separator,
          { role: 'togglefullscreen' },
          { role: 'toggleDevTools' },
        ],
      },
      {
        label: t.repository,
        submenu: [
          item(t.dialog(t.commit), 'CmdOrCtrl+Shift+C', 'commit'),
          separator,
          item(t.dialog(t.fetch), 'CmdOrCtrl+Shift+F', 'fetch'),
          item(t.dialog(t.pull), 'CmdOrCtrl+Shift+L', 'pull'),
          item(t.dialog(t.push), 'CmdOrCtrl+Shift+P', 'push'),
          separator,
          item(t.dialog(t.branch), 'CmdOrCtrl+Shift+B', 'branch'),
          item(t.dialog(t.merge), 'CmdOrCtrl+Shift+M', 'merge'),
          later(t.dialog(t.tag), 'CmdOrCtrl+Shift+T'),
          item(t.dialog(t.stash), 'CmdOrCtrl+Shift+S', 'stash'),
          separator,
          item(t.dialog(t.repoSettings), 'CmdOrCtrl+Shift+,', 'repo-settings'),
        ],
      },
      {
        label: t.actions,
        submenu: [
          item(t.stageSelected, 'CmdOrCtrl+Shift+=', 'stage-selected'),
          item(t.unstageSelected, 'CmdOrCtrl+Shift+-', 'unstage-selected'),
          separator,
          // Ctrl+Alt+T opens the system's own terminal on Linux.
          item(t.terminal, mac ? 'Cmd+Ctrl+T' : 'Ctrl+`', 'terminal'),
        ],
      },
      { label: t.window, submenu: [
          item(t.repositoryBrowser, 'CmdOrCtrl+0', 'new-tab'),
          item(t.nextTab, 'Ctrl+Tab', 'next-tab'),
          item(t.previousTab, 'Ctrl+Shift+Tab', 'previous-tab'),
          separator,
          { role: 'minimize' },
          { role: 'zoom' },
        ],
      },
    ]),
  )
}
