#!/usr/bin/env node
/**
 * Redis 知识模块校验器
 *
 * 用法：
 *   node scripts/validate-redis.mjs            # 结构/内容/来源白名单校验
 *   node scripts/validate-redis.mjs --check-links   # 额外逐条检查 sources HTTP 状态
 *
 * 规范见 docs/REDIS-SPEC.md。退出码 1 表示有错误。
 */
import fs from 'node:fs'
import path from 'node:path'

const ROOT = process.cwd()
const DATA_DIR = path.join(ROOT, 'src', 'data')
const CHECK_LINKS = process.argv.includes('--check-links')

const FILES = [
  { file: 'knowledge-c.json', author: 'redis-writer-a', ids: ['redis-basics', 'redis-data-types', 'redis-persistence', 'redis-expiration-eviction', 'redis-cache-problems'] },
  { file: 'knowledge-d.json', author: 'redis-writer-b', ids: ['redis-distributed-lock', 'redis-replication-cluster', 'redis-spring-data', 'redis-pubsub-streams', 'redis-ops'] },
]

const SECTIONS = ['## 一句话结论', '## 它怎么工作', '## 怎么用', '## 常见坑与边界']
const ALLOWED_HOSTS = [
  'redis.io',
  'docs.spring.io',
  'github.com',
]
const ALLOWED_PREFIXES = [
  'https://redis.io/docs/latest/',
  'https://redis.io/commands/',
  'https://redis.io/docs/latest/commands/',
  'https://docs.spring.io/spring-data/redis/reference/',
  'https://docs.spring.io/spring-boot/',
  'https://github.com/redis/redis',
]
const FORBIDDEN_TEXT = [
  'CSDN', '掘金', '知乎', '博客园', '大厂必考', '某公司内部', '背下来就行',
  '神器', '碾压', '最强', '据说', '听说', '面试标准答案',
]

let errors = 0
let warnings = 0
const err = (m) => { errors++; console.log(`❌ ${m}`) }
const warn = (m) => { warnings++; console.log(`⚠️  ${m}`) }

const cjkLen = (s) => (String(s || '').match(/[\u4e00-\u9fff]/g) || []).length
const visibleLen = (s) => String(s || '').replace(/\s/g, '').length
const kebab = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

function readJson(file) {
  const abs = path.join(DATA_DIR, file)
  if (!fs.existsSync(abs)) return { missing: true }
  try {
    return { data: JSON.parse(fs.readFileSync(abs, 'utf8')) }
  } catch (e) {
    err(`${file}: JSON 解析失败 — ${e.message}`)
    return {}
  }
}

// 已有 knowledge 数据里的 id，避免重复
const existingKnowledgeIds = new Set()
for (const f of fs.readdirSync(DATA_DIR).filter((f) => /^knowledge-[a-z0-9]+\.json$/.test(f))) {
  if (FILES.some((x) => x.file === f)) continue
  try {
    const d = JSON.parse(fs.readFileSync(path.join(DATA_DIR, f), 'utf8'))
    for (const it of d.items || []) existingKnowledgeIds.add(it.id)
  } catch { /* ignore */ }
}

const seenIds = new Set()
const seenTitles = new Set()
const allItems = []

for (const spec of FILES) {
  const { data, missing } = readJson(spec.file)
  if (missing) { err(`${spec.file}: 文件不存在`); continue }
  if (data.generatedBy !== spec.author) err(`${spec.file}: generatedBy 应为 "${spec.author}"，实际 "${data.generatedBy}"`)
  if (!Array.isArray(data.items)) { err(`${spec.file}: items 不是数组`); continue }
  if (data.items.length !== spec.ids.length) err(`${spec.file}: 篇数应为 ${spec.ids.length}，实际 ${data.items.length}`)

  const gotIds = data.items.map((it) => it.id)
  for (const id of spec.ids) {
    if (!gotIds.includes(id)) err(`${spec.file}: 缺少约定 id "${id}"`)
  }
  for (const id of gotIds) {
    if (!spec.ids.includes(id)) err(`${spec.file}: 多出约定外 id "${id}"（不允许新增）`)
  }

  for (const item of data.items) {
    const at = `${spec.file} › ${item.id || '(无 id)'}`
    allItems.push(item)

    if (!kebab.test(item.id || '')) err(`${at}: id 必须是 kebab-case`)
    if (seenIds.has(item.id)) err(`${at}: id 重复`)
    if (existingKnowledgeIds.has(item.id)) err(`${at}: id 与已有 knowledge 文章重复`)
    seenIds.add(item.id)

    if (!item.title || visibleLen(item.title) < 6) err(`${at}: title 太短`)
    if (seenTitles.has(item.title)) err(`${at}: title 重复`)
    seenTitles.add(item.title)
    if (item.category !== 'redis') err(`${at}: category 必须是 "redis"`)
    if (!['入门', '进阶'].includes(item.level)) err(`${at}: level 必须是 入门/进阶`)
    if (!Number.isInteger(item.readingMinutes) || item.readingMinutes < 2 || item.readingMinutes > 10) err(`${at}: readingMinutes 必须是 2–10 的整数`)
    const sumCjk = cjkLen(item.summary)
    if (sumCjk < 8 || sumCjk > 60) err(`${at}: summary 汉字数 ${sumCjk}，要求 8–60`)
    if (!Array.isArray(item.tags) || item.tags.length < 2 || item.tags.length > 5) err(`${at}: tags 必须 2–5 个`)

    const content = String(item.content || '')
    const cjk = cjkLen(content)
    if (cjk < 580 || cjk > 1250) err(`${at}: 正文汉字数 ${cjk}，要求 600–1200（阈值 580–1250）`)
    for (const s of SECTIONS) {
      if (!content.includes(s)) err(`${at}: 缺少小节 "${s}"`)
    }
    const idxs = SECTIONS.map((s) => content.indexOf(s))
    for (let i = 1; i < idxs.length; i++) {
      if (idxs[i] > -1 && idxs[i - 1] > -1 && idxs[i] < idxs[i - 1]) err(`${at}: 小节顺序错误（${SECTIONS[i]} 在 ${SECTIONS[i - 1]} 之前）`)
    }
    if ((content.match(/^# /gm) || []).length) err(`${at}: 不要使用一级标题 #`)
    if (!/```[\s\S]*?```/.test(content)) err(`${at}: 至少需要 1 个代码/命令围栏`)
    if (!(/^\s*[-*] /m.test(content) || /^\s*\|/m.test(content))) err(`${at}: 至少需要 1 个列表或表格`)
    for (const bad of FORBIDDEN_TEXT) {
      if (content.includes(bad)) err(`${at}: 出现禁止用语 "${bad}"`)
    }

    const srcs = item.sources
    if (!Array.isArray(srcs) || srcs.length < 1 || srcs.length > 3) {
      err(`${at}: sources 必须 1–3 条`)
    } else {
      const urls = new Set()
      for (const s of srcs) {
        if (!s || typeof s.label !== 'string' || !s.label.trim()) { err(`${at}: source.label 不能为空`); continue }
        if (typeof s.url !== 'string' || !s.url.startsWith('https://')) { err(`${at}: source.url 必须是 https 链接`); continue }
        if (urls.has(s.url)) err(`${at}: sources 有重复 URL ${s.url}`)
        urls.add(s.url)
        let host = ''
        try { host = new URL(s.url).hostname.replace(/^www\./, '') } catch { err(`${at}: source.url 不是合法 URL ${s.url}`); continue }
        if (!ALLOWED_HOSTS.includes(host)) err(`${at}: source 域名不在白名单：${host}`)
        if (!ALLOWED_PREFIXES.some((p) => s.url.startsWith(p))) err(`${at}: source 不是约定的具体页面：${s.url}`)
        if (s.url.replace(/\/+$/, '') === 'https://redis.io/docs/latest') err(`${at}: source 不能只写文档首页`)
      }
    }
  }
}

if (allItems.length === 10) {
  if (!allItems.some((x) => x.level === '进阶')) warn('10 篇里没有进阶篇')
  const byC = FILES.map((f) => f.ids.find((id) => allItems.some((x) => x.id === id && x.level === '进阶')))
  if (byC.some((x) => !x)) warn('两个文件至少各应有 1 篇进阶')
}

async function checkLinks() {
  const urls = [...new Set(allItems.flatMap((it) => (it.sources || []).map((s) => s.url)))]
  console.log(`\n检查 ${urls.length} 条来源链接…`)
  for (const url of urls) {
    try {
      const res = await fetch(url, { redirect: 'follow', headers: { 'user-agent': 'Mozilla/5.0 redis-spec-check' } })
      if (res.status >= 400) err(`链接 HTTP ${res.status}: ${url}`)
      else console.log(`  ✔ ${res.status} ${url}`)
    } catch (e) {
      warn(`链接访问失败（网络原因，建议人工确认）：${url} — ${e.message}`)
    }
    await new Promise((r) => setTimeout(r, 150))
  }
}

if (CHECK_LINKS) await checkLinks()

console.log(`\n结果：${errors} 个错误，${warnings} 个警告`)
if (errors) {
  console.log('❌ Redis 知识校验未通过')
  process.exit(1)
}
console.log('✅ Redis 知识校验通过')