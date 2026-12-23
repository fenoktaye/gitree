import { packager } from '@electron/packager'

/** Packages the built app and returns the folder it was written to. */
export async function packageApp(platform, arch, options = {}) {
  const [output] = await packager({
    dir: '.',
    out: 'release',
    overwrite: true,
    asar: true,
    platform,
    arch,
    // The extension is chosen by platform: .icns for macOS, .ico for Windows.
    icon: 'assets/icon',
    appBundleId: 'app.gitree.desktop',
    appCategoryType: 'public.app-category.developer-tools',
    // Everything the app runs is bundled into dist/.
    ignore: (path) => path !== '' && path !== '/package.json' && !/^\/dist($|\/)/.test(path),
    prune: false,
    ...options,
  })
  return output
}
