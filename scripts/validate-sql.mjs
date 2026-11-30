#!/usr/bin/env node
/**
 * SQL / MySQL 速查内容校验器
 *
 * 用法：
 *   node scripts/validate-sql.mjs                 # 结构与内容规则校验
 *   node scripts/validate-sql.mjs --check-links   # 额外检查 docs URL 是否 200（联网）
 *   node scripts/validate-sql.mjs --check-links --strict
 *
 * 约定见 docs/SQL-SPEC.md。错误 exit 1，警告不影响退出码（除 --strict）。
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const DATA_DIR = path.join(ROOT, 'src', 'data')

const FILES = {
  'sql-query.json': {
    author: 'content-data',
    modules: { 'sql-query': 14, 'sql-dml': 9 },
  },
  'sql-ddl.json': {
    author: 'content-core',
    modules: { 'sql-ddl': 10, 'sql-index': 7, 'sql-transaction': 8 },
  },
  'sql-mysql.json': {
    author: 'content-linux-a',
    modules: { 'sql-function': 11, 'sql-mysql': 11 },
  },
}

const MODULE_ORDER = [
  'sql-query', 'sql-dml', 'sql-ddl', 'sql-index',
  'sql-transaction', 'sql-function', 'sql-mysql',
]

const IDS = {
  'sql-query': [
    'sql-select', 'sql-where', 'sql-order-by', 'sql-limit', 'sql-distinct', 'sql-group-by',
    'sql-having', 'sql-inner-join', 'sql-left-join', 'sql-union', 'sql-subquery', 'sql-exists',
    'sql-cte', 'sql-recursive-cte',
  ],
  'sql-dml': [
    'sql-insert', 'sql-insert-select', 'sql-update', 'sql-delete', 'sql-replace', 'sql-upsert',
    'sql-truncate', 'sql-insert-ignore', 'sql-delete-join',
  ],
  'sql-ddl': [
    'sql-create-database', 'sql-create-table', 'sql-data-types', 'sql-primary-key',
    'sql-constraints', 'sql-foreign-key', 'sql-alter-table', 'sql-drop-table', 'sql-create-view',
    'sql-charset-collation',
  ],
  'sql-index': [
    'sql-create-index', 'sql-composite-index', 'sql-explain', 'sql-covering-index',
    'sql-index-not-used', 'sql-index-hint', 'sql-prefix-index',
  ],
  'sql-transaction': [
    'sql-start-transaction', 'sql-commit-rollback', 'sql-savepoint', 'sql-isolation-level',
    'sql-select-for-update', 'sql-select-for-share', 'sql-deadlock', 'sql-lock-wait-timeout',
  ],
  'sql-function': [
    'sql-count', 'sql-aggregate', 'sql-round', 'sql-string', 'sql-date', 'sql-null', 'sql-case',
    'sql-json', 'sql-row-number', 'sql-rank', 'sql-sum-over',
  ],
  'sql-mysql': [
    'sql-show-databases', 'sql-show-create-table', 'sql-show-index', 'sql-describe',
    'sql-show-variables', 'sql-show-processlist', 'sql-show-engine-innodb', 'sql-grant',
    'sql-show-engines', 'sql-slow-query', 'sql-optimize-table',
  ],
}

const ALL_IDS = MODULE_ORDER.flatMap((m) => IDS[m])
const ID_SET = new Set(ALL_IDS)

const MARKETING = [
  '史上最全', '最强', '必考', '吊打', '秒杀', '绝绝子', 'yyds', '干货满满', '千万不要错过',
  '一文搞定', '彻底掌握', '深入浅出', '面试必问',
]

const LINK_WHITELIST = /^https:\/\/dev\.mysql\.com\/doc\/refman\/(8\.0|8\.4)\/en\/[a-z0-9_-]+\.html$/

const errors = []
const warnings = []
let linkChecked = 0
let linkFailed = 0
const linkUrls = new Map()

const err = (file, where, msg) => errors.push(`[${file}] ${where}：${msg}`)
const warn = (file, where, msg) => warnings.push(`[${file}] ${where}：${msg}`)

function cjkLen(s) {
  return (String(s).match(/[\u4e00-\u9fa5]/g) || []).length
}
function visibleLen(s) {
  return String(s ?? '').replace(/\s+/g, '').length
}
function isNonEmptyString(v) {
  return typeof v === 'string' && v.trim().length > 0
}
function isStringArray(v, min, max) {
  return Array.isArray(v) && v.length >= min && v.length <= max && v.every(isNonEmptyString)
}

function readJson(file) {
  const raw = fs.readFileSync(path.join(DATA_DIR, file), 'utf8')
  try {
    return JSON.parse(raw)
  } catch (e) {
    err(file, 'JSON', `解析失败：${e.message}`)
    return null
  }
}

function validateItem(file, modulesOfFile, item, idx) {
  const where = `items[${idx}]${item && item.id ? ` ${item.id}` : ''}`
  if (!item || typeof item !== 'object' || Array.isArray(item)) {
    err(file, where, '条目必须是对象')
    return
  }
  if (!isNonEmptyString(item.id) || !/^sql-[a-z0-9]+(-[a-z0-9]+)*$/.test(item.id)) {
    err(file, where, 'id 必须是 sql- 前缀的 kebab-case')
  }
  if (!(item.module in modulesOfFile)) {
    err(file, where, `module 必须是本文件模块之一：${Object.keys(modulesOfFile).join('、')}（实际 ${item.module}）`)
  }
  if (!isNonEmptyString(item.name) || !/^[A-Z][A-Z0-9 ]*$/.test(item.name)) {
    err(file, where, 'name 必须是全大写语句名，如 SELECT / CREATE TABLE')
  }
  if (!['入门', '进阶'].includes(item.level)) err(file, where, 'level 必须是 入门 或 进阶')
  if (!isNonEmptyString(item.tagline) || cjkLen(item.tagline) > 22) {
    err(file, where, `tagline 必须非空且 ≤22 汉字（当前 ${cjkLen(item.tagline)}）`)
  }
  if (!isNonEmptyString(item.plain) || visibleLen(item.plain) < 60 || visibleLen(item.plain) > 180) {
    err(file, where, `plain 必须是 60–180 可见字符（当前 ${visibleLen(item.plain)}）`)
  }
  if (!isNonEmptyString(item.syntax)) {
    err(file, where, 'syntax 不能为空')
  } else {
    const first = String(item.name).split(' ')[0]
    const s = item.syntax.trim().toUpperCase()
    if (!s.startsWith(first)) {
      err(file, where, `syntax 应以 ${first} 开头（当前：${item.syntax.trim().slice(0, 30)}）`)
    }
  }
  if (!isStringArray(item.keyPoints, 3, 5)) err(file, where, 'keyPoints 必须是 3–5 条非空字符串')
  if (!isStringArray(item.pitfalls, 1, 3)) err(file, where, 'pitfalls 必须是 1–3 条非空字符串')
  if (!isStringArray(item.related, 2, 4)) {
    err(file, where, 'related 必须是 2–4 个 id')
  } else {
    for (const r of item.related) {
      if (!ID_SET.has(r)) err(file, where, `related 引用了不存在的 id：${r}`)
    }
  }
  if (!isStringArray(item.tags, 2, 5)) err(file, where, 'tags 必须是 2–5 个检索词')
  if (item.versionNote !== null && item.versionNote !== undefined && !isNonEmptyString(item.versionNote)) {
    err(file, where, 'versionNote 必须是 null 或非空字符串')
  }

  // examples
  if (!Array.isArray(item.examples) || item.examples.length < 2 || item.examples.length > 4) {
    err(file, where, 'examples 必须是 2–4 条')
  } else {
    item.examples.forEach((ex, i) => {
      const ew = `${where}.examples[${i}]`
      if (!ex || typeof ex !== 'object') return err(file, ew, 'example 必须是对象')
      if (!isNonEmptyString(ex.desc)) err(file, ew, 'desc 不能为空')
      if (!isNonEmptyString(ex.sql)) return err(file, ew, 'sql 不能为空')
      if (/[<>]/.test(ex.sql) && !/<=|>=|<>/.test(ex.sql)) {
        err(file, ew, 'sql 里不允许出现 <占位符>，示例必须可直接执行')
      }
      if (!/;\s*$/.test(ex.sql.trim())) err(file, ew, '示例建议以分号结尾')
    })
  }

  // docs
  if (!Array.isArray(item.docs) || item.docs.length < 1 || item.docs.length > 2) {
    err(file, where, 'docs 必须是 1–2 条')
  } else {
    item.docs.forEach((d, i) => {
      if (!d || !isNonEmptyString(d.label) || !isNonEmptyString(d.url)) {
        return err(file, where, `docs[${i}] 必须含 label/url`)
      }
      if (!LINK_WHITELIST.test(d.url)) {
        err(file, where, `docs[${i}] 必须匹配 MySQL 8.0/8.4 手册的具体语句页：${d.url}`)
      }
      linkUrls.set(d.url, (linkUrls.get(d.url) || 0) + 1)
    })
  }

  // 破坏性操作安全
  const text = `${item.plain}\n${(item.pitfalls || []).join('\n')}\n${(item.examples || []).map((e) => `${e.desc} ${e.sql}`).join('\n')}`
  if (/^(sql-update|sql-delete|sql-delete-join|sql-truncate)$/.test(item.id)) {
    for (const ex of item.examples || []) {
      const sql = String(ex.sql || '')
      if (/^(UPDATE|DELETE)\b/i.test(sql.trim()) && !/\bWHERE\b/i.test(sql)) {
        if (!/全表|整表|所有行|备份|先 ?SELECT/i.test(text)) {
          err(file, where, '全表 UPDATE/DELETE 示例必须在 desc 或 pitfalls 里写明「全表」和备份/先验证')
        }
      }
    }
    if (/^(sql-truncate|sql-drop-table)$/.test(item.id) && !/不可恢复|备份|无法回滚|清空/.test(text)) {
      warn(file, where, '破坏性语句的 pitfalls 建议写清无法回滚/备份')
    }
  }

  // 营销词
  for (const bad of MARKETING) {
    if (text.includes(bad)) err(file, where, `出现营销/夸张词「${bad}」`)
  }
}

async function checkLinks() {
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36'
  for (const [url] of linkUrls) {
    linkChecked++
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA }, redirect: 'follow', signal: AbortSignal.timeout(25000) })
      if (res.status !== 200) {
        linkFailed++
        warn('docs', url, `HTTP ${res.status}`)
      }
    } catch (e) {
      linkFailed++
      warn('docs', url, `请求失败：${e.message}`)
    }
    await new Promise((r) => setTimeout(r, 120))
  }
}

async function main() {
  const args = process.argv.slice(2)
  const doLinks = args.includes('--check-links')
  const strict = args.includes('--strict')

  const files = fs.readdirSync(DATA_DIR).filter((f) => f.startsWith('sql-') && f.endsWith('.json'))
  for (const f of files) {
    if (!(f in FILES)) warn(f, '文件', '不在 SQL-SPEC 约定的文件清单内')
  }
  for (const f of Object.keys(FILES)) {
    if (!files.includes(f)) err(f, '文件', '文件不存在')
  }

  const seenIds = new Map()
  const seenModules = new Map()

  for (const [file, cfg] of Object.entries(FILES)) {
    if (!files.includes(file)) continue
    const data = readJson(file)
    if (!data) continue
    if (data.generatedBy !== cfg.author) {
      err(file, 'generatedBy', `应为 ${cfg.author}，实际 ${data.generatedBy}`)
    }
    if (!Array.isArray(data.items)) {
      err(file, 'items', '必须是数组')
      continue
    }
    const expectedCount = Object.values(cfg.modules).reduce((a, b) => a + b, 0)
    if (data.items.length !== expectedCount) {
      err(file, 'items.length', `应为 ${expectedCount} 条，实际 ${data.items.length}`)
    }
    data.items.forEach((item, i) => {
      validateItem(file, cfg.modules, item, i)
      if (item && item.id) {
        if (seenIds.has(item.id)) err(file, `${item.id}`, `id 与 ${seenIds.get(item.id)} 重复`)
        else seenIds.set(item.id, file)
        if (item.module) {
          if (!seenModules.has(item.module)) seenModules.set(item.module, new Map())
          const m = seenModules.get(item.module)
          m.set(item.id, (m.get(item.id) || 0) + 1)
        }
      }
    })
    // 模块条数与 id 清单
    for (const [mod, count] of Object.entries(cfg.modules)) {
      const items = data.items.filter((it) => it && it.module === mod)
      if (items.length !== count) err(file, mod, `应有 ${count} 条，实际 ${items.length}`)
      const got = items.map((it) => it.id).sort()
      const want = [...IDS[mod]].sort()
      const missing = want.filter((id) => !got.includes(id))
      const extra = got.filter((id) => !want.includes(id))
      if (missing.length) err(file, mod, `缺少 id：${missing.join('、')}`)
      if (extra.length) err(file, mod, `多余 id：${extra.join('、')}`)
      if (items.length) {
        const levels = new Set(items.map((it) => it.level))
        if (!levels.has('入门') || !levels.has('进阶')) {
          warn(file, mod, '建议该模块同时包含入门和进阶条目')
        }
      }
    }
  }

  // 缺失 id 汇总（跨文件）
  const missing = ALL_IDS.filter((id) => !seenIds.has(id))
  if (missing.length) err('全局', 'id 清单', `缺少：${missing.join('、')}`)

  if (doLinks && linkUrls.size) await checkLinks()

  console.log(`\nSQL 语句校验：${files.length} 个文件，${seenIds.size}/${ALL_IDS.length} 条`)
  if (doLinks) console.log(`链接：${linkChecked} 个，失败 ${linkFailed} 个`)
  if (warnings.length) {
    console.log(`\n⚠️  警告 ${warnings.length} 条：`)
    for (const w of warnings) console.log('  - ' + w)
  }
  if (errors.length) {
    console.log(`\n❌ 错误 ${errors.length} 条：`)
    for (const e of errors) console.log('  - ' + e)
    process.exit(1)
  }
  console.log('\n✅ SQL 校验通过（0 错误）')
  if (strict && warnings.length) process.exit(1)
}

main().catch((e) => {
  console.error('校验器异常：', e)
  process.exit(1)
})