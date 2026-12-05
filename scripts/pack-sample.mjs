/**
 * Package a sample game folder into a distributable .zip that can be imported
 * through “我的游戏 → 导入游戏”. Run: npm run pack:sample [folder] [outDir]
 */
import AdmZip from 'adm-zip'
import { promises as fs } from 'node:fs'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..')
const folder = process.argv[2] ?? 'welcome'
const outDir = process.argv[3] ? path.resolve(process.argv[3]) : path.join(root, 'samples')
const srcDir = path.join(root, 'samples', folder)
const outPath = path.join(outDir, `${folder}.zip`)

const manifest = JSON.parse(await fs.readFile(path.join(srcDir, 'manifest.json'), 'utf8'))
if (manifest.apiVersion !== 1) throw new Error('示例游戏 apiVersion 必须为 1')

const entry = path.join(srcDir, manifest.entry)
await fs.access(entry)

const zip = new AdmZip()
zip.addLocalFolder(srcDir)
zip.writeZip(outPath)

const stat = await fs.stat(outPath)
console.log(`打包完成: ${outPath}`)
console.log(`游戏 id: ${manifest.id} · 版本 ${manifest.version} · ${(stat.size / 1024).toFixed(1)} KB`)
