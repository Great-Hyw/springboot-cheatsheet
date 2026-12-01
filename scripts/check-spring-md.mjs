#!/usr/bin/env node
/**
 * 校验 Spring 全家桶 Markdown 文章（src/content/spring-*\/\*.md）。
 *
 * 用法：
 *   node scripts/check-spring-md.mjs                          # 校验 src/content 下全部
 *   node scripts/check-spring-md.mjs --dir src/content/spring-core
 *   node scripts/check-spring-md.mjs --strict                 # 篇数不足也算错误
 *
 * 契约见 docs/SPRING-MD-SPEC.md：
 *   - frontmatter 字段齐全、取值合法
 *   - 固定 4 个二级小节且顺序正确
 *   - 正文 CJK 600–2200（v4 扩写上限放宽）
 *   - 至少 1 段 ```java 且能 javac --release 17 编译（一段最多一个 public 类型）
 *   - sources 1–3 条 https 白名单具体页
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'

const ROOT = process.cwd()
const CONTENT_DIR = path.join(ROOT, 'src', 'content')

const EXPECTED = {
  'spring-core': [
    'spring-ioc-di', 'spring-bean-lifecycle', 'spring-aop', 'spring-circular-dependency', 'spring-transaction',
    'spring-container-refresh',
  ],
  'spring-boot': [
    'spring-boot-auto-config', 'spring-boot-starter', 'spring-boot-config-binding', 'spring-boot-startup',
    'spring-boot-actuator', 'spring-boot-conditional',
  ],
  'spring-mvc': [
    'spring-mvc-request-flow', 'spring-mvc-argument-binding', 'spring-mvc-exception',
    'spring-mvc-interceptor-filter', 'spring-mvc-validation', 'spring-mvc-message-converter',
  ],
  'spring-cloud': [
    'spring-cloud-service-discovery', 'spring-cloud-config', 'spring-cloud-openfeign', 'spring-cloud-gateway',
    'spring-cloud-circuit-breaker', 'spring-cloud-distributed-tx', 'spring-cloud-load-balancer',
  ],
  'spring-security': [
    'spring-security-filter-chain', 'spring-security-authn-authz', 'spring-security-jwt', 'spring-security-oauth2',
    'spring-security-cors-csrf',
  ],
  'spring-data': [
    'spring-data-jpa-basics', 'spring-data-mybatis', 'spring-data-transaction-propagation',
    'spring-data-redis', 'spring-data-cache', 'spring-data-jdbc-template',
  ],
}

const HEADINGS = ['一句话答案', '展开讲', '追问与加分点', '别踩的坑']

const SOURCE_DOMAINS = [
  'docs.spring.io', 'spring.io', 'github.com', 'mybatis.org', 'hibernate.org', 'jakarta.ee', 'redis.io',
  'martinfowler.com', 'docs.oracle.com', 'openjdk.org',
]

const DATA_DIR = path.join(ROOT, 'src', 'data')

const FORBIDDEN = /大厂原题|大厂真题|内部面经|必考题|全网最全|某公司真题/

/** 读取所有合法关联引用（topic/articleId、knowledge/knowledgeId），用于 related 校验。 */
function loadKnownRefs() {
  const refs = new Set()
  for (const [topic, ids] of Object.entries(EXPECTED)) ids.forEach((id) => refs.add(`${topic}/${id}`))
  const dataFiles = fs.existsSync(DATA_DIR) ? fs.readdirSync(DATA_DIR) : []
  for (const f of dataFiles) {
    if (!/^topics-.*\.json$/.test(f)) continue
    try {
      const doc = JSON.parse(fs.readFileSync(path.join(DATA_DIR, f), 'utf8'))
      for (const it of doc.items || []) {
        // topics-*.json 的条目本身不带 topic，主题在文件顶层 doc.topic 上
        const t = (it && it.topic) || doc.topic
        if (it && t && it.id) refs.add(`${t}/${it.id}`)
      }
    } catch {
      /* 数据文件损坏由各自校验器负责 */
    }
  }
  for (const f of dataFiles) {
    if (!/^knowledge-.*\.json$/.test(f)) continue
    try {
      const doc = JSON.parse(fs.readFileSync(path.join(DATA_DIR, f), 'utf8'))
      for (const it of doc.items || []) if (it && it.id) refs.add(`knowledge/${it.id}`)
    } catch {
      /* 同上 */
    }
  }
  return refs
}

const knownRefs = loadKnownRefs()

const args = process.argv.slice(2)
const dirArgIdx = args.indexOf('--dir')
const dirArg = dirArgIdx >= 0 ? args[dirArgIdx + 1] : ''
const strict = args.includes('--strict')

const cjkCount = (s) => (s.match(/[\u3400-\u4dbf\u4e00-\u9fff]/g) || []).length
const errors = []
const warnings = []
const fail = (msg) => errors.push(msg)
const warn = (msg) => warnings.push(msg)

function parseFrontmatter(raw) {
  if (!raw.startsWith('---\n')) return { fm: null, body: raw }
  const end = raw.indexOf('\n---\n', 4)
  if (end < 0) return { fm: null, body: raw }
  const fmRaw = raw.slice(4, end)
  const body = raw.slice(end + 5)
  const fm = {}
  let lastListKey = null
  for (const line of fmRaw.split('\n')) {
    if (!line.trim()) continue
    const li = line.match(/^\s+-\s+(.*)$/)
    if (li && lastListKey) {
      fm[lastListKey].push(li[1].trim().replace(/^["']|["']$/g, ''))
      continue
    }
    const kv = line.match(/^([A-Za-z_][\w-]*):\s*(.*)$/)
    if (!kv) continue
    const [, key, valRaw] = kv
    const val = valRaw.trim()
    if (val === '') {
      fm[key] = []
      lastListKey = key
    } else if (val.startsWith('[') && val.endsWith(']')) {
      fm[key] = val.slice(1, -1).split(',').map((x) => x.trim().replace(/^["']|["']$/g, '')).filter(Boolean)
      lastListKey = null
    } else {
      fm[key] = val.replace(/^["']|["']$/g, '')
      lastListKey = null
    }
  }
  return { fm, body }
}

function fencesOf(content) {
  const out = []
  const re = /```([^\n`]*)\n([\s\S]*?)```/g
  let m
  while ((m = re.exec(content))) out.push({ lang: m[1].trim(), code: m[2] })
  return out
}

const TYPE_RE = /(?:^|\n)\s*(?:@\w+(?:\([^)]*\))?\s*)*(?:public\s+|protected\s+|private\s+)?(?:final\s+|abstract\s+|sealed\s+|non-sealed\s+|static\s+)*(class|interface|enum|record)\s+(\w+)/g
const PUBLIC_TYPE_RE = /public\s+(?:final\s+|abstract\s+|sealed\s+|non-sealed\s+|static\s+)*(?:class|interface|enum|record)\s+(\w+)/g

const javacCheck = spawnSync('javac', ['-version'], { encoding: 'utf8' })
const hasJavac = javacCheck.status === 0
if (!hasJavac) console.log('SKIP：本机没有可用 javac，跳过 Java 代码编译（其余检查照常）')
else console.log(`javac：${(javacCheck.stdout || javacCheck.stderr || '').trim().split('\n')[0]}`)

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'spring-md-'))

function compileJava(code, at) {
  const publicCount = (code.match(PUBLIC_TYPE_RE) || []).length
  if (publicCount > 1) {
    fail(`${at}: 一段 java 围栏里出现 ${publicCount} 个 public 类型（最多一个）`)
    return false
  }
  const anyType = new RegExp(TYPE_RE.source).exec(code)
  if (!anyType) {
    fail(`${at}: java 围栏里没有类型声明（class/interface/enum/record），不是完整编译单元`)
    return false
  }
  const name = anyType[2]
  const dir = fs.mkdtempSync(path.join(tmpRoot, 'snip-'))
  const src = path.join(dir, `${name}.java`)
  fs.writeFileSync(src, code.endsWith('\n') ? code : code + '\n', 'utf8')
  const res = spawnSync('javac', ['--release', '17', '-encoding', 'UTF-8', '-d', dir, src], {
    encoding: 'utf8',
    timeout: 60000,
  })
  if (res.status !== 0) {
    const detail = (res.stderr || res.stdout || '').trim().split('\n').slice(0, 6).join('\n    ')
    fail(`${at}: javac --release 17 编译失败：\n    ${detail}`)
    return false
  }
  return true
}

function checkFile(file) {
  const raw = fs.readFileSync(file, 'utf8')
  const rel = path.relative(ROOT, file).replace(/\\/g, '/')
  const { fm, body } = parseFrontmatter(raw)
  if (!fm) {
    fail(`${rel}: 缺少 frontmatter（文件必须以 ---\\n 开头并有结束 ---）`)
    return null
  }
  const topic = fm.topic
  const id = fm.id
  const at = `${rel} (${id || '无 id'})`

  if (!topic || !EXPECTED[topic]) fail(`${at}: topic 必须是 ${Object.keys(EXPECTED).join(' / ')} 之一`)
  if (!id || !/^spring-[a-z0-9-]+$/.test(id)) fail(`${at}: id 必须是 spring- 开头的小写短横线串`)
  if (topic && EXPECTED[topic] && id && !EXPECTED[topic].includes(id)) {
    fail(`${at}: id 不在 ${topic} 的篇目清单里（见 docs/SPRING-MD-SPEC.md §5）`)
  }
  if (!fm.title) fail(`${at}: 缺少 title`)
  else {
    const len = [...String(fm.title)].length
    if (len < 6 || len > 34) fail(`${at}: title 长度 ${len}，要求 6–34`)
    if (/[!！]/.test(fm.title)) warn(`${at}: title 含感叹号，建议去掉`)
  }
  if (!['入门', '进阶'].includes(fm.level)) fail(`${at}: level 必须是 入门 / 进阶`)
  if (!Number.isInteger(Number(fm.readingMinutes)) || Number(fm.readingMinutes) < 3 || Number(fm.readingMinutes) > 12) {
    fail(`${at}: readingMinutes 必须是 3–12 的整数`)
  }
  const summaryCjk = fm.summary ? cjkCount(String(fm.summary)) : 0
  if (summaryCjk < 8 || summaryCjk > 60) fail(`${at}: summary 汉字数 ${summaryCjk}，要求 8–60`)
  if (!Array.isArray(fm.tags) || fm.tags.length < 2 || fm.tags.length > 5) fail(`${at}: tags 必须是 2–5 个`)

  // 关联知识（v4）：格式 topic/articleId 或 knowledge/id；不能引用自己；最多 6 条
  const related = Array.isArray(fm.related) ? fm.related : []
  if (!related.length) warn(`${at}: 缺少 related 关联链接（v4 要求每篇串 1–4 条）`)
  if (related.length > 6) fail(`${at}: related 超过 6 条（${related.length}）`)
  const seenRelated = new Set()
  for (const ref of related) {
    if (!/^(knowledge|[a-z0-9-]+)\/[a-z0-9-]+$/.test(ref)) {
      fail(`${at}: related 格式错误「${ref}」，应为 topic/articleId 或 knowledge/id`)
      continue
    }
    if (seenRelated.has(ref)) fail(`${at}: related 重复「${ref}」`)
    seenRelated.add(ref)
    if (ref === `${topic}/${id}`) {
      fail(`${at}: related 不能引用自己（${ref}）`)
    } else if (!knownRefs.has(ref)) {
      // 并行写作阶段目标条目可能尚未落盘，先给警告；收口时 Lead 统一核对
      warn(`${at}: related 目标暂不存在「${ref}」（可能尚未写入）`)
    }
  }

  const sources = Array.isArray(fm.sources) ? fm.sources : []
  if (sources.length < 1 || sources.length > 3) fail(`${at}: sources 必须是 1–3 条`)
  for (const s of sources) {
    let u
    try {
      u = new URL(s)
    } catch {
      fail(`${at}: sources 不是合法 URL：${s}`)
      continue
    }
    if (u.protocol !== 'https:') fail(`${at}: sources 必须是 https：${s}`)
    const host = u.hostname
    const okDomain = SOURCE_DOMAINS.some((d) => host === d || host.endsWith('.' + d))
    if (!okDomain) fail(`${at}: sources 域名不在白名单：${host}`)
    if (host === 'github.com' && !u.pathname.startsWith('/spring-projects/')) {
      fail(`${at}: github 只允许 spring-projects 组织：${s}`)
    }
    if (u.pathname === '/' || u.pathname === '') fail(`${at}: sources 不能是站点首页：${s}`)
  }

  // 正文结构
  const sections = [...body.matchAll(/^##\s+(.+)$/gm)].map((m) => m[1].trim())
  if (sections.length !== HEADINGS.length || sections.some((h, i) => h !== HEADINGS[i])) {
    fail(`${at}: 二级小节必须是且顺序为 ${HEADINGS.map((h) => '## ' + h).join(' / ')}，实际：${sections.join(' | ') || '无'}`)
  }
  const bodyNoCode = body.replace(/```[\s\S]*?```/g, '')
  const cjk = cjkCount(bodyNoCode)
  if (cjk < 600 || cjk > 2200) fail(`${at}: 正文汉字数 ${cjk}，要求 600–2200`)
  const javaFences = fencesOf(body).filter((f) => f.lang === 'java')
  if (!javaFences.length) fail(`${at}: 至少需要 1 段 \`\`\`java 代码围栏`)
  for (const f of javaFences) {
    if (!hasJavac) break
    compileJava(f.code, at)
  }
  if (FORBIDDEN.test(raw)) fail(`${at}: 出现被禁止的话术（大厂原题/必考题/全网最全等）`)

  return { rel, id, topic, title: fm.title, level: fm.level, cjk, javaFences: javaFences.length, sources: sources.length }
}

// 收集文件
let files = []
if (dirArg) {
  const abs = path.resolve(ROOT, dirArg)
  if (!fs.existsSync(abs)) {
    console.error(`目录不存在：${dirArg}`)
    process.exit(1)
  }
  files = fs.readdirSync(abs).filter((f) => f.endsWith('.md')).map((f) => path.join(abs, f))
} else {
  if (!fs.existsSync(CONTENT_DIR)) {
    console.error('src/content 不存在（还没有任何 Markdown 内容）')
    process.exit(0)
  }
  for (const topic of Object.keys(EXPECTED)) {
    const dir = path.join(CONTENT_DIR, topic)
    if (!fs.existsSync(dir)) {
      warn(`缺少专题目录：src/content/${topic}`)
      continue
    }
    files.push(...fs.readdirSync(dir).filter((f) => f.endsWith('.md')).map((f) => path.join(dir, f)))
  }
}

console.log(`\n检查 ${files.length} 个 Markdown 文件${dirArg ? `（目录 ${dirArg}）` : ''}`)
const seenIds = new Map()
const rows = []
for (const file of files) {
  const r = checkFile(file)
  if (!r) continue
  if (seenIds.has(r.id)) fail(`id 重复：${r.id}（${seenIds.get(r.id)} 与 ${r.rel}）`)
  seenIds.set(r.id, r.rel)
  rows.push(r)
}

// 篇目完整性
if (!dirArg) {
  for (const [topic, ids] of Object.entries(EXPECTED)) {
    const found = rows.filter((r) => r.topic === topic).map((r) => r.id)
    const missing = ids.filter((id) => !found.includes(id))
    if (missing.length) {
      const msg = `${topic} 缺 ${missing.length} 篇：${missing.join(', ')}`
      if (strict) fail(msg)
      else warn(msg)
    }
  }
}

// 汇总表
console.log('')
for (const r of rows.sort((a, b) => a.rel.localeCompare(b.rel))) {
  console.log(`- ${r.rel}  [${r.level}] CJK=${r.cjk} java=${r.javaFences} sources=${r.sources}`)
}

fs.rmSync(tmpRoot, { recursive: true, force: true })

const totalCjk = rows.reduce((s, r) => s + r.cjk, 0)
console.log(`\n==== Spring 全家桶 Markdown 校验 ====`)
console.log(`文章 ${rows.length} 篇，正文合计 ${totalCjk} 汉字，java 围栏 ${rows.reduce((s, r) => s + r.javaFences, 0)} 段`)
if (warnings.length) {
  console.log(`\n⚠️ ${warnings.length} 条警告`)
  warnings.forEach((w) => console.log('  - ' + w))
}
if (errors.length) {
  console.log(`\n❌ ${errors.length} 个错误`)
  errors.forEach((e) => console.log('  - ' + e))
  process.exit(1)
}
console.log('✅ 全部通过')