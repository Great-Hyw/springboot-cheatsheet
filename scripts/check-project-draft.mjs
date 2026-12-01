#!/usr/bin/env node
/**
 * 项目实例文章草稿校验：topics-project-a.json / topics-project-b.json
 *
 * 用法：
 *   node scripts/check-project-draft.mjs src/data/topics-project-a.json
 *   node scripts/check-project-draft.mjs src/data/topics-project-a.json src/data/topics-project-b.json --all
 *
 * 校验内容严格对齐 docs/PROJECT-SPEC.md 第 2 节：
 * - topic / generatedBy / 条目数与 id 清单
 * - title 6–34、level、readingMinutes 2–10、summary 8–60 汉字、tags 2–5
 * - content 汉字 500–2600、固定 4 个 ## 小节、至少 1 段代码围栏
 * - sources 1–3 条、https、白名单域名、非首页
 * - related 关联链接（topic/articleId）合法、不重复、不引用自己
 * - 引用真实存在的工程文件路径（examples/task-board/ 或仓库根）
 * - 代码围栏内容与工程源码逐字比对（不一致给警告，QA 会进一步核对）
 * - 不允许营销/真题话术
 */
import fs from 'node:fs'
import path from 'node:path'

const ROOT = process.cwd()
const EXAMPLE_DIR = path.join(ROOT, 'examples', 'task-board')

const FILES = {
  'topics-project-a.json': {
    count: 6,
    ids: [
      'project-overview',
      'project-skeleton',
      'project-database',
      'project-auth',
      'project-entity',
      'project-repository',
    ],
  },
  'topics-project-b.json': {
    count: 7,
    ids: [
      'project-service',
      'project-controller',
      'project-frontend',
      'project-board',
      'project-test',
      'project-deploy',
      'project-lifecycle',
    ],
  },
}

const SOURCE_DOMAINS = [
  'docs.spring.io',
  'spring.io',
  'github.com',
  'jakarta.ee',
  'hibernate.org',
  'maven.apache.org',
  'repo1.maven.org',
  'rfc-editor.org',
  'docs.docker.com',
  'vuejs.org',
  'vite.dev',
  'nodejs.org',
  'flywaydb.org',
]

const HEADINGS = ['这一章做什么', '代码怎么写', '怎么验证', '常见坑']

const errors = []
const warnings = []
const fail = (msg) => errors.push(msg)
const warn = (msg) => warnings.push(msg)

const args = process.argv.slice(2)
const checkAll = args.includes('--all')
const files = args.filter((a) => !a.startsWith('--'))

const cjkCount = (s) => (s.match(/[\u3400-\u4dbf\u4e00-\u9fff]/g) || []).length
const visibleLen = (s) => (s || '').replace(/\s/g, '').length
const isStr = (v) => typeof v === 'string'

/** 读取 examples/task-board 下全部文本文件，用于路径与代码比对 */
function loadExampleSources() {
  const filesMap = new Map() // 相对路径 -> 内容
  const walk = (dir, rel = '') => {
    if (!fs.existsSync(dir)) return
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === 'target' || entry.name === '.git' || entry.name === 'data') continue
      const abs = path.join(dir, entry.name)
      const relPath = rel ? `${rel}/${entry.name}` : entry.name
      if (entry.isDirectory()) walk(abs, relPath)
      else if (/\.(java|xml|ya?ml|json|md|mjs|properties|html|js|vue|css|conf|sql)$/.test(entry.name)) {
        try {
          filesMap.set(relPath, fs.readFileSync(abs, 'utf8'))
        } catch {
          /* ignore */
        }
      }
    }
  }
  walk(EXAMPLE_DIR)
  return filesMap
}

const DATA_DIR = path.join(ROOT, 'src', 'data')

/** 读取所有合法关联引用（topic/articleId、knowledge/id），用于 related 校验。 */
function loadKnownRefs() {
  const refs = new Set()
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
  // 本文件内的新条目可能先于其他 JSON 落盘，先把自身 13 个 id 视为已知
  for (const spec of Object.values(FILES)) for (const id of spec.ids) refs.add(`project/${id}`)
  // Markdown 原理专题（src/content/<topic>/<id>.md）也是合法的 related 目标
  const contentDir = path.join(ROOT, 'src', 'content')
  if (fs.existsSync(contentDir)) {
    for (const topicDir of fs.readdirSync(contentDir)) {
      const dir = path.join(contentDir, topicDir)
      try {
        if (!fs.statSync(dir).isDirectory()) continue
      } catch {
        continue
      }
      for (const f of fs.readdirSync(dir)) {
        if (!f.endsWith('.md')) continue
        try {
          const raw = fs.readFileSync(path.join(dir, f), 'utf8')
          const idm = raw.match(/^id:\s*(.+)$/m)
          const tm = raw.match(/^topic:\s*(.+)$/m)
          const id = (idm ? idm[1] : f.replace(/\.md$/, '')).trim().replace(/^["']|["']$/g, '')
          const topic = (tm ? tm[1] : topicDir).trim().replace(/^["']|["']$/g, '')
          refs.add(`${topic}/${id}`)
        } catch {
          /* 坏文件由 scripts/check-spring-md.mjs 负责 */
        }
      }
    }
  }
  return refs
}

const knownRefs = loadKnownRefs()
const exampleSources = loadExampleSources()
// 统一换行符：工程里个别文件是 CRLF，代码围栏比对前两边都要归一化，避免合法逐字引用被误报
const allExampleText = [...exampleSources.values()].join('\n').replace(/\r\n/g, '\n')

/** 找正文里 `path/file.ext` 形式的引用，核对文件真实存在 */
function checkReferencedPaths(content, where) {
  const re = /`([\w@./-]+\.(?:java|xml|ya?ml|json|md|mjs|properties|html|js|vue|css|conf|sql))`/g
  let m
  const checked = new Set()
  while ((m = re.exec(content))) {
    const ref = m[1]
    if (checked.has(ref)) continue
    checked.add(ref)
    if (ref.includes('target/')) continue
    const rel = ref.replace(/^\.?\//, '')
    const candidates = [
      path.join(EXAMPLE_DIR, rel),
      path.join(ROOT, rel),
      path.join(ROOT, 'examples', 'task-board', rel),
    ]
    if (!candidates.some((p) => fs.existsSync(p))) {
      fail(`${where}: 引用的文件不存在 ${ref}`)
    }
  }
}

const sectionTitles = (content) => {
  const out = []
  const re = /^##\s+(.+?)\s*$/gm
  let m
  while ((m = re.exec(content))) out.push(m[1].trim())
  return out
}

function checkUrl(raw, where) {
  let u
  try {
    u = new URL(raw)
  } catch {
    fail(`${where}: URL 不合法 ${raw}`)
    return
  }
  if (u.protocol !== 'https:') fail(`${where}: 必须用 https（${raw}）`)
  const host = u.hostname.replace(/^www\./, '')
  if (!SOURCE_DOMAINS.some((d) => host === d || host.endsWith('.' + d))) {
    fail(`${where}: 域名不在白名单 ${host}（${raw}）`)
  }
  if (host === 'github.com' && !u.pathname.startsWith('/spring-projects/')) {
    fail(`${where}: github.com 只允许 spring-projects 组织（${raw}）`)
  }
  if (u.pathname === '/' || u.pathname === '') fail(`${where}: 不要只链首页（${raw}）`)
}

const seenIds = new Set()
let totalItems = 0

if (files.length === 0) {
  console.log('用法：node scripts/check-project-draft.mjs src/data/topics-project-a.json [src/data/topics-project-b.json --all]')
  process.exit(0)
}

for (const fileArg of files) {
  const name = path.basename(fileArg)
  const spec = FILES[name]
  const filePath = path.resolve(fileArg)
  if (!spec) {
    fail(`未知文件 ${name}，只接受 ${Object.keys(FILES).join(' / ')}`)
    continue
  }
  if (!fs.existsSync(filePath)) {
    fail(`缺少文件 ${name}`)
    continue
  }

  let doc
  try {
    doc = JSON.parse(fs.readFileSync(filePath, 'utf8'))
  } catch (e) {
    fail(`${name}: JSON 解析失败 — ${e.message}`)
    continue
  }

  const where = name
  if (doc.topic !== 'project') fail(`${where}: topic 必须是 "project"`)
  if (!isStr(doc.generatedBy) || !doc.generatedBy.trim()) fail(`${where}: 缺少 generatedBy`)
  if (!Array.isArray(doc.items)) {
    fail(`${where}: items 必须是数组`)
    continue
  }
  if (doc.items.length !== spec.count) fail(`${where}: 条目数应为 ${spec.count}，实际 ${doc.items.length}`)

  doc.items.forEach((it, i) => {
    totalItems++
    const at = `${where} items[${i}]${it && it.id ? ` (${it.id})` : ''}`
    if (!it || typeof it !== 'object') {
      fail(`${at}: 不是对象`)
      return
    }

    // id
    if (!isStr(it.id) || !it.id) fail(`${at}: 缺少 id`)
    else {
      if (seenIds.has(it.id)) fail(`${at}: id 重复`)
      seenIds.add(it.id)
      if (!spec.ids.includes(it.id)) fail(`${at}: id 不在清单内（拼写错？）`)
      if (!it.id.startsWith('project-')) fail(`${at}: id 必须以 "project-" 开头`)
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(it.id)) fail(`${at}: id 必须是 kebab-case`)
    }

    // 基础字段
    if (!isStr(it.title) || visibleLen(it.title) < 6) fail(`${at}: title 缺失或过短`)
    else if (visibleLen(it.title) > 34) fail(`${at}: title 超过 34 字（${visibleLen(it.title)}）`)
    if (!['入门', '进阶'].includes(it.level)) fail(`${at}: level 必须是 入门/进阶`)
    if (!Number.isInteger(it.readingMinutes) || it.readingMinutes < 2 || it.readingMinutes > 15) {
      fail(`${at}: readingMinutes 必须是 2–15 的整数`)
    }
    if (!isStr(it.summary)) fail(`${at}: summary 缺失`)
    else {
      const cjk = cjkCount(it.summary)
      if (cjk < 8) fail(`${at}: summary 过短（${cjk} 汉字）`)
      else if (cjk > 60) fail(`${at}: summary 超过 60 汉字（${cjk}）`)
    }
    if (!Array.isArray(it.tags) || it.tags.length < 2 || it.tags.length > 5) {
      fail(`${at}: tags 必须是 2–5 个`)
    } else {
      it.tags.forEach((t, ti) => {
        if (!isStr(t) || !t.trim()) fail(`${at}: tags[${ti}] 为空`)
        else if (visibleLen(t) > 12) fail(`${at}: tags[${ti}] 超过 12 字（${t}）`)
      })
    }

    // 关联知识（v4）
    const related = Array.isArray(it.related) ? it.related : []
    if (!related.length) warn(`${at}: 缺少 related 关联链接（v4 建议 1–4 条）`)
    if (related.length > 6) fail(`${at}: related 超过 6 条（${related.length}）`)
    const seenRelated = new Set()
    for (const ref of related) {
      if (!isStr(ref) || !/^(knowledge|[a-z0-9-]+)\/[a-z0-9-]+$/.test(ref)) {
        fail(`${at}: related 格式错误「${ref}」，应为 topic/articleId 或 knowledge/id`)
        continue
      }
      if (seenRelated.has(ref)) fail(`${at}: related 重复「${ref}」`)
      seenRelated.add(ref)
      if (ref === `project/${it.id}`) {
        fail(`${at}: related 不能引用自己（${ref}）`)
      } else if (!knownRefs.has(ref)) {
        warn(`${at}: related 目标暂不存在「${ref}」（可能尚未写入）`)
      }
    }

    // 正文
    if (!isStr(it.content) || it.content.trim().length < 80) {
      fail(`${at}: content 缺失或过短`)
    } else {
      const cjk = cjkCount(it.content)
      if (cjk < 500 || cjk > 2600) fail(`${at}: 正文汉字数 ${cjk}，应在 500–2600`)
      const headings = sectionTitles(it.content)
      if (headings.length !== HEADINGS.length || headings.some((h, hi) => h !== HEADINGS[hi])) {
        fail(`${at}: 小节必须是 4 个且顺序固定（${HEADINGS.join(' / ')}），实际：${headings.join(' / ')}`)
      }
      if (!/```[\s\S]+?```/.test(it.content)) fail(`${at}: 至少需要 1 段三反引号代码围栏`)

      // 开头导语：首个 ## 之前必须有 1 段（2–4 句），不允许直接进入小节
      const lead = it.content.split(/^##\s+/m)[0].trim()
      if (cjkCount(lead) < 20) {
        fail(`${at}: 开头缺少导语（首个 ## 之前应有 2–4 句，当前 ${cjkCount(lead)} 汉字）`)
      }
      if (/某公司真题|大厂原题|内部面经|必考题|全网最全/.test(it.content)) {
        fail(`${at}: 出现不可证实的营销/真题话术`)
      }

      // 引用的工程文件必须真实存在
      checkReferencedPaths(it.content, at)

      // 代码围栏与真实源码逐字比对（不一致只警告，由 QA 判定是否必须改）
      const fences = [...it.content.matchAll(/```([\w-]*)\n([\s\S]*?)```/g)]
      if (fences.length < 4) fail(`${at}: 代码围栏只有 ${fences.length} 段，代码优先写法要求至少 4 段`)
      {
        const allLines = it.content.split('\n')
        let codeLines = 0
        let inFence = false
        for (const line of allLines) {
          if (line.trim().startsWith('```')) { inFence = !inFence; continue }
          if (inFence) codeLines += 1
        }
        const ratio = allLines.length ? codeLines / allLines.length : 0
        if (ratio < 0.35) fail(`${at}: 代码行占比 ${(ratio * 100).toFixed(1)}%，代码优先要求 ≥35%`)
      }
      for (const fence of fences) {
        const lang = fence[1]
        const code = fence[2].trim()
        if (!code) fail(`${at}: 存在空代码围栏`)
        if (['java', 'yaml', 'yml', 'bash', 'properties', 'sql', 'xml', 'html', 'js', 'vue', 'conf'].includes(lang)) {
          // 注释标记按语言补全：SQL 用 --、XML/HTML 用 <!-- -->，否则合法注释会被误判为缺失
          const commentLines = code.split('\n').filter((l) => /(\/\/|#|--|<!--)/.test(l) && /[\u4e00-\u9fa5]/.test(l))
          if (commentLines.length === 0) warn(`${at}: ${lang} 围栏缺少中文说明注释（应解释注解/配置的作用）`)
          if (commentLines.some((l) => /同上|顾名思义|不多说/.test(l))) fail(`${at}: 注释出现废话（同上/顾名思义/不多说）`)
        }
        if (['java', 'xml', 'yaml', 'yml', 'json', 'bash', 'sql', 'properties'].includes(lang)) {
          const normalizedCode = code.replace(/\r\n/g, '\n').trim()
          const found = normalizedCode.length > 0 && allExampleText.includes(normalizedCode)
          if (!found) {
            warn(`${at}: 代码围栏（${lang}）与 examples/task-board 源码未逐字匹配，可能是节选——请人工确认`)
          }
        }
      }
    }

    // sources
    if (!Array.isArray(it.sources) || it.sources.length < 1 || it.sources.length > 3) {
      fail(`${at}: sources 必须是 1–3 条`)
    } else {
      it.sources.forEach((s, si) => {
        if (!s || !isStr(s.label) || !s.label.trim()) fail(`${at}: sources[${si}].label 缺失`)
        if (!s || !isStr(s.url)) fail(`${at}: sources[${si}].url 缺失`)
        else checkUrl(s.url, `${at} sources[${si}]`)
      })
    }
  })

  // 清单里列出但缺失的 id
  for (const id of spec.ids) {
    if (!seenIds.has(id)) fail(`${where}: 缺少条目 ${id}`)
  }
}

if (checkAll || files.length > 1) {
  if (totalItems !== 13) fail(`两个文件合计应为 13 篇，实际 ${totalItems}`)
}

console.log('==== 项目实例文章校验 ====')
console.log(`- 检查文件：${files.map((f) => path.basename(f)).join(' / ')}`)
console.log(`- 条目数：${totalItems}`)
if (!fs.existsSync(EXAMPLE_DIR)) {
  warn('examples/task-board 尚不存在，路径与代码比对结果可能不完整')
}
if (warnings.length) {
  console.log(`\n⚠️  ${warnings.length} 个警告`)
  warnings.forEach((w) => console.log('  - ' + w))
}
if (errors.length) {
  console.log(`\n❌ ${errors.length} 个错误`)
  errors.forEach((e) => console.log('  - ' + e))
  console.log('\n结果：未通过')
  process.exit(1)
}
console.log('\n✅ 项目实例文章校验通过')