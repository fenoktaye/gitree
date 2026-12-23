// node scripts/package.mjs [platform/arch ...], for example: win32/x64 darwin/arm64
import { packageApp } from './packageApp.mjs'

const targets = process.argv.slice(2)
if (targets.length === 0) targets.push(`${process.platform}/${process.arch}`)
for (const target of targets) {
  const [platform, arch] = target.split('/')
  console.log(await packageApp(platform, arch))
}
