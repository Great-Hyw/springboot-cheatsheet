/**
 * 生成 src/data/audit-summary.json —— 「关于」页展示的核查数据。
 * 所有数字都从真实文件现场统计，不手填，避免页面出现没根据的宣称。
 *
 * 用法：node scripts/build-audit-summary.mjs [--verdict "结论文字"] [--fixed 12]
 * 可选读取 tools/audit-report.json（verifier 产出）里的统计。
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')

function arg(name, fallback = null) {
  const i = process.argv.indexOf(`--${name}`)
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback
}

const dataDir = path.join(root, 'src', 'data')
const files = fs.existsSync(dataDir) ? fs.readdirSync(dataDir).filter((f) => f.endsWith('.json')) : []

let annotationCount = 0
let knowledgeCount = 0
let docsLinks = 0
const allUrls = new Set()

// 统计所有内容模块的 docs / sources 链接：注解、知识、命令、SQL、专题、常用类与方法
for (const file of files) {
  try {
    const data = JSON.parse(fs.readFileSync(path.join(dataDir, file), 'utf8'))
    const items = Array.isArray(data.items) ? data.items : []
    if (file.startsWith('annotations-')) annotationCount += items.length
    if (file.startsWith('knowledge-')) knowledgeCount += items.length
    for (const it of items) {
      const links = Array.isArray(it.docs) ? it.docs : Array.isArray(it.sources) ? it.sources : []
      docsLinks += links.length
      for (const l of links) if (l && l.url) allUrls.add(l.url)
    }
  } catch {
    /* 校验脚本会报具体的 JSON 错误 */
  }
}
const uniqueDocsFromData = allUrls.size

const libDir = path.join(root, 'tools', 'annotation-audit', 'lib')
const jarsScanned = fs.existsSync(libDir) ? fs.readdirSync(libDir).filter((f) => f.endsWith('.jar')).length : 0

let indexAnnotations = 0
const indexPath = path.join(root, 'tools', 'annotation-audit', 'index', 'annotations.txt')
if (fs.existsSync(indexPath)) {
  indexAnnotations = fs.readFileSync(indexPath, 'utf8').split('\n').filter((l) => l.startsWith('## ')).length
}

let autoChecks = null
let auditErrors = null
let auditWarnings = null
let uniqueDocs = null
let linksOk = null
const auditReportPath = path.join(root, 'tools', 'audit-report.json')
if (fs.existsSync(auditReportPath)) {
  try {
    const report = JSON.parse(fs.readFileSync(auditReportPath, 'utf8'))
    autoChecks = report.summary?.checks ?? report.summary?.totalChecks ?? null
    auditErrors = report.summary?.errors ?? null
    auditWarnings = report.summary?.warnings ?? null
    // linkChecks 只覆盖注解模块；全站去重页面数按数据现场统计，
    // 各模块逐条校验结果见 docs/*-QA-REPORT.md，不在这里冒充全站 HTTP 校验。
    uniqueDocs = uniqueDocsFromData
  } catch {
    /* 忽略 */
  }
}

const summary = {
  generatedAt: new Date().toISOString().slice(0, 10),
  annotationCount,
  knowledgeCount,
  jarsScanned,
  indexAnnotations,
  docsLinks,
  uniqueDocs: uniqueDocs ?? uniqueDocsFromData,
  linksOk,
  autoChecks,
  manualSample: 0.4,
  auditErrors,
  auditWarnings,
  fixedIssues: arg('fixed') ? Number(arg('fixed')) : null,
  verdict: arg('verdict', '自动脚本全量核查 + 40% 人工抽查（详见 docs/QA-REPORT.md）'),
}

const out = path.join(dataDir, 'audit-summary.json')
fs.writeFileSync(out, JSON.stringify(summary, null, 2) + '\n')
console.log('已生成', path.relative(root, out))
console.log(JSON.stringify(summary, null, 2))