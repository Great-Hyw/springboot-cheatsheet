#!/usr/bin/env node
/**
 * 校验 Spring 全家桶 Markdown 文章（src/content/spring-*\/*.md）——v5 契约。
 *
 * 用法：
 *   node scripts/check-spring-md.mjs                          # 校验 src/content 下全部
 *   node scripts/check-spring-md.mjs --dir src/content/spring-core
 *   node scripts/check-spring-md.mjs --strict                 # 篇数不足也算错误
 *
 * 契约见 docs/SPRING-MD-SPEC.md：
 *   - frontmatter 字段齐全、取值合法
 *   - 固定 6 个二级小节且顺序正确：一句话答案 / 配置清单 / 用法与示例 / 底层它是干嘛的 / 追问与加分点 / 别踩的坑
 *   - 「配置清单」是有真实属性名/注解的表格（≥8 行；Actuator ≥24 行且覆盖全部 25 个端点）
 *   - 「用法与示例」≥4 个 ### 知识点，每个都有带中文注释的示例；Java 示例必须是 Spring 写法
 *   - 「底层它是干嘛的」只写职责（60–400 汉字，不放代码）
 *   - 正文汉字 700–2800；sources 1–3 条 https 白名单具体页
 */
import fs from 'node:fs'
import path from 'node:path'

const ROOT = process.cwd()
const CONTENT_DIR = path.join(ROOT, 'src', 'content')
const TMP_DIR = path.join(ROOT, 'tmp')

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
    'spring-security-cors-csrf', 'spring-security-cryptography',
  ],
  'spring-data': [
    'spring-data-jpa-basics', 'spring-data-mybatis', 'spring-data-transaction-propagation',
    'spring-data-redis', 'spring-data-cache', 'spring-data-jdbc-template',
  ],
}

const HEADINGS = ['一句话答案', '配置清单', '用法与示例', '底层它是干嘛的', '追问与加分点', '别踩的坑']

// Boot 3.5 内置端点（技术无关 22 个 + web 应用 3 个）；Actuator 篇必须逐个覆盖。
const ENDPOINT_IDS = [
  'auditevents', 'beans', 'caches', 'conditions', 'configprops', 'env', 'flyway', 'health', 'httpexchanges',
  'info', 'integrationgraph', 'loggers', 'liquibase', 'metrics', 'mappings', 'quartz', 'sbom', 'scheduledtasks',
  'sessions', 'shutdown', 'startup', 'threaddump', 'heapdump', 'logfile', 'prometheus',
]

const SOURCE_DOMAINS = [
  'docs.spring.io', 'spring.io', 'github.com', 'mybatis.org', 'hibernate.org', 'jakarta.ee', 'redis.io',
  'martinfowler.com', 'docs.oracle.com', 'openjdk.org',
]

const DATA_DIR = path.join(ROOT, 'src', 'data')

const FORBIDDEN = /大厂原题|大厂真题|内部面经|必考题|全网最全|某公司真题/
const PURE_JAVA = /纯\s*(?:JDK|Java)|用\s*JDK\s*(?:模拟|实现|手写)|手写(?:一个)?(?:简化版)?(?:的)?(?:JDK|Demo)/

const ALLOWED_LANGS = new Set(['java', 'yaml', 'properties', 'xml', 'sql', 'bash', 'kotlin', 'groovy'])

/** 读取属性白名单（来自 Boot 3.5 附录，tmp/ 下由构建脚本生成；缺失时跳过属性核对）。 */
function loadPropertyWhitelist() {
  const read = (name) => {
    const file = path.join(TMP_DIR, name)
    if (!fs.existsSync(file)) return []
    return fs
      .readFileSync(file, 'utf8')
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean)
  }
  const compile = (props) =>
    props.map((p) => ({
      raw: p,
      re: new RegExp('^' + p.split('*').map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$'),
    }))
  const all = read('all-props35.txt')
  const mgmt = read('management-props35.txt')
  return { all: compile(all), mgmt: compile(mgmt), ready: all.length > 0 && mgmt.length > 0 }
}

const whitelist = loadPropertyWhitelist()

const knownRefs = loadKnownRefs()

const args = process.argv.slice(2)
const dirArgIdx = args.indexOf('--dir')
const dirArg = dirArgIdx >= 0 ? args[dirArgIdx + 1] : ''
const strict = args.includes('--strict')

const cjkCount = (s) => (s.match(/[\u3400-\u4dbf\u4e00-\u9fff]/g) || []).length
const hasCjk = (s) => /[\u4e00-\u9fff]/.test(s)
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

function loadKnownRefs() {
  const refs = new Set()
  for (const [topic, ids] of Object.entries(EXPECTED)) ids.forEach((id) => refs.add(`${topic}/${id}`))
  const dataFiles = fs.existsSync(DATA_DIR) ? fs.readdirSync(DATA_DIR) : []
  for (const f of dataFiles) {
    if (!/^topics-.*\.json$/.test(f)) continue
    try {
      const doc = JSON.parse(fs.readFileSync(path.join(DATA_DIR, f), 'utf8'))
      for (const it of doc.items || []) {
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

function fencesOf(content) {
  const out = []
  const re = /```([^\n`]*)\n([\s\S]*?)```/g
  let m
  while ((m = re.exec(content))) out.push({ lang: m[1].trim(), code: m[2] })
  return out
}

const stripFences = (s) => s.replace(/```[\s\S]*?```/g, '')
const stripInlineCode = (s) => s.replace(/`[^`]*`/g, '')

/** 解析 markdown 表格，返回 header + rows。 */
function parseTables(content) {
  const lines = content.split('\n')
  const tables = []
  let i = 0
  while (i < lines.length) {
    if (!/^\s*\|.*\|\s*$/.test(lines[i])) {
      i++
      continue
    }
    const block = []
    while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) block.push(lines[i++])
    if (block.length < 2) continue
    const splitRow = (line) => {
      const cells = line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|')
      return cells.map((c) => c.trim())
    }
    const header = splitRow(block[0])
    const sep = splitRow(block[1])
    if (!sep.every((c) => /^:?-{2,}:?$/.test(c.replace(/\s/g, '')))) continue
    const rows = block.slice(2).map(splitRow)
    tables.push({ header, rows })
  }
  return tables
}

function cleanCell(s) {
  return String(s).replace(/`/g, '').replace(/\*\*/g, '').trim()
}

function backtickTokens(s) {
  return [...String(s).matchAll(/`([^`]+)`/g)].map((m) => m[1].trim())
}

const propMatch = (list, prop) => list.some((x) => x.re.test(prop))

/** 核对一个配置项：返回 'ok' | 'unknown' | 'skip'。 */
function checkProp(propRaw) {
  if (!whitelist.ready) return 'skip'
  // 第三方/前端库/自定义前缀不在 Boot 附录里，不核对
  if (/^(spring\.cloud\.|mybatis\.|mybatis-plus\.|pagehelper\.|resilience4j\.|seata\.|jjwt\.|jwt\.|feign\.|knife4j\.|springdoc\.)/.test(propRaw)) return 'skip'
  // 表格里允许写占位符：<id>/<name> 代表任意端点名，* 代表通配后缀
  const prop = propRaw.replace(/<(?:id|name|endpoint)>/g, 'x').replace(/\*/g, 'x')
  if (prop === propRaw && propRaw.includes('*')) return 'ok'
  if (prop.startsWith('management.')) {
    if (propMatch(whitelist.mgmt, prop) || propMatch(whitelist.all, prop)) return 'ok'
    // 每个端点都支持的通用开关（附录只逐个列 cache/access，缺 enabled 等通用项）
    const generic = prop.match(/^management\.endpoint\.([a-z0-9-]+)\.(enabled|access|roles|show-values|cache\.time-to-live)$/)
    if (generic) {
      const id = generic[1]
      return id === 'x' || ENDPOINT_IDS.includes(id) ? 'ok' : 'unknown'
    }
    const info = prop.match(/^management\.info\.([a-z0-9-]+)\.enabled$/)
    if (info) return info[1] === 'x' || ['build', 'env', 'git', 'java', 'os', 'process', 'ssl'].includes(info[1]) ? 'ok' : 'unknown'
    if (/^management\.endpoints\.(web|jmx|jackson)\./.test(prop)) return 'unknown'
    return 'unknown'
  }
  if (prop.startsWith('spring.') || prop.startsWith('server.')) {
    return propMatch(whitelist.all, prop) ? 'ok' : 'unknown'
  }
  return 'skip'
}

/** 检查配置清单小节。 */
function checkConfigSection(content, at, isActuator) {
  const tables = parseTables(content)
  if (!tables.length) {
    fail(`${at}: 「配置清单」里没有表格（要求 4 列表格：配置项/默认值/作用/备注）`)
    return { rows: 0 }
  }
  const primary = tables.find((t) => t.header.some((h) => h.includes('配置项')))
  if (!primary) fail(`${at}: 「配置清单」缺少表头含「配置项」的表格`)
  else if (!primary.header.some((h) => h.includes('作用'))) fail(`${at}: 「配置清单」表头缺少「作用」列`)

  const allRows = tables.flatMap((t) => t.rows)
  const configRows = primary ? primary.rows : []
  if (configRows.length < 8) fail(`${at}: 「配置清单」数据行 ${configRows.length} 行，要求 ≥8 行`)
  if (isActuator && allRows.length < 24) fail(`${at}: Actuator「配置清单」数据行 ${allRows.length} 行，要求 ≥24 行（端点表 + 全局配置表）`)

  let props = 0
  for (const row of configRows) {
    const first = cleanCell(row[0] || '')
    const tokens = backtickTokens(row[0] || '')
    const candidates = tokens.length ? tokens : first ? [first] : []
    for (const token of candidates) {
      if (/^@[A-Za-z][\w.]*/.test(token)) {
        props++
        continue
      }
      if (/^[a-z][a-z0-9-]*(\.[a-z0-9*<>_-]+)+$/.test(token)) {
        props++
        const verdict = checkProp(token)
        if (verdict === 'unknown') {
          const msg = `${at}: 配置项 \`${token}\` 未在 Boot 3.5 属性附录中找到（拼写/版本核对）`
          if (token.startsWith('management.')) fail(msg)
          else warn(msg)
        }
        continue
      }
      if (ENDPOINT_IDS.includes(token)) props++
    }
    const second = cleanCell(row[1] || '')
    if (!second) warn(`${at}: 配置清单有一行缺少默认值：${first || '(空)'}`)
  }
  if (props < 6 && !isActuator) {
    fail(`${at}: 配置清单里只有 ${props} 个真实属性/注解项，要求 ≥6（用反引号包住真实配置名）`)
  }

  if (isActuator) {
    const bodyTokens = new Set(backtickTokens(content))
    for (const t of tables) for (const r of t.rows) bodyTokens.add(cleanCell(r[0]))
    const missing = ENDPOINT_IDS.filter((id) => !bodyTokens.has(id))
    if (missing.length) fail(`${at}: Actuator 端点表缺 ${missing.length} 个端点：${missing.join(', ')}`)
    for (const must of ['management.endpoints.web.exposure.include', 'management.endpoints.access.default', 'management.endpoint.health.show-details']) {
      if (!content.includes(must)) fail(`${at}: Actuator 配置清单缺少关键配置 \`${must}\``)
    }
  }
  return { rows: configRows.length }
}

/** 统计某个语言围栏里的中文注释行数。 */
function cjkCommentLines(lang, code) {
  const lines = code.split('\n')
  return lines.filter((line) => {
    const t = line.trim()
    if (!hasCjk(t)) return false
    if (lang === 'java' || lang === 'kotlin' || lang === 'groovy') {
      return t.startsWith('//') || t.startsWith('/*') || t.startsWith('*') || /\/\/.*[\u4e00-\u9fff]/.test(t)
    }
    if (lang === 'yaml' || lang === 'properties' || lang === 'bash') {
      // 允许整行注释，也允许配置行尾的 # 注释（yaml/bash 常见写法）
      return t.startsWith('#') || /#.*[\u4e00-\u9fff]/.test(t)
    }
    if (lang === 'sql') return t.startsWith('--') || /--.*[\u4e00-\u9fff]/.test(t)
    if (lang === 'xml') return t.startsWith('<!--') || /<!--.*[\u4e00-\u9fff]/.test(t)
    return false
  }).length
}

function checkExampleSection(content, at, isActuator) {
  const parts = []
  const re = /^###\s+(.+)$/gm
  const indices = []
  let m
  while ((m = re.exec(content))) indices.push({ title: m[1].trim(), start: m.index, bodyStart: m.index + m[0].length })
  if (!indices.length) {
    fail(`${at}: 「用法与示例」没有 ### 知识点小节（每个知识点：一句说明 + 一段带注释示例）`)
    return { points: 0, fences: 0 }
  }
  for (let i = 0; i < indices.length; i++) {
    const start = indices[i].bodyStart
    const end = i + 1 < indices.length ? indices[i + 1].start : content.length
    parts.push({ title: indices[i].title, body: content.slice(start, end) })
  }
  const need = isActuator ? 6 : 4
  if (parts.length < need) fail(`${at}: 「用法与示例」只有 ${parts.length} 个知识点，要求 ≥${need}（每个知识点配一个示例）`)

  let fencesTotal = 0
  let javaFences = 0
  let configFences = 0
  parts.forEach((p, i) => {
    const no = `第 ${i + 1} 个知识点「${p.title}」`
    const proseCjk = cjkCount(stripInlineCode(stripFences(p.body)))
    if (proseCjk < 15) fail(`${at}: ${no} 说明文字只有 ${proseCjk} 汉字，要求 ≥15（先说清这段示例在干嘛）`)
    const fences = fencesOf(p.body)
    if (!fences.length) fail(`${at}: ${no} 没有示例代码围栏`)
    for (const f of fences) {
      fencesTotal++
      if (!ALLOWED_LANGS.has(f.lang)) {
        fail(`${at}: ${no} 的代码围栏语言「${f.lang || '(空)'}」不在允许范围（java/yaml/properties/xml/sql/bash）`)
        continue
      }
      if (f.lang === 'java') {
        javaFences++
        if (!/org\.springframework/.test(f.code)) {
          fail(`${at}: ${no} 的 java 示例没有出现 org.springframework（必须是 Spring 真实写法，不能是纯 JDK 演示）`)
        }
        if (/System\.out\.println/.test(f.code)) fail(`${at}: ${no} 的 java 示例用了 System.out.println（改用日志/返回值）`)
        if (/(?:class|interface|enum|record)\s+\w*Demo\b/.test(f.code)) fail(`${at}: ${no} 的 java 示例出现 XxxDemo 类名（写真实业务/配置类）`)
        if (/static\s+void\s+main\s*\(/.test(f.code) && !/@SpringBootApplication/.test(f.code)) {
          fail(`${at}: ${no} 的 java 示例带 main 方法但不是 @SpringBootApplication 启动类`)
        }
      }
      if (f.lang === 'yaml' || f.lang === 'properties') configFences++
      const comments = cjkCommentLines(f.lang, f.code)
      if (comments < 2) fail(`${at}: ${no} 的 ${f.lang} 示例只有 ${comments} 行中文注释，要求 ≥2（注释解释这行在干嘛）`)
    }
  })
  if (!javaFences) fail(`${at}: 全文至少需要 1 段 java 示例（Spring 真实写法）`)
  if (!configFences) fail(`${at}: 全文至少需要 1 段 yaml 或 properties 配置示例`)
  return { points: parts.length, fences: fencesTotal, javaFences }
}

function bulletsOf(content) {
  return content.split('\n').filter((l) => /^\s*[-*]\s+/.test(l))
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
  const isActuator = id === 'spring-boot-actuator'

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
  if (!Number.isInteger(Number(fm.readingMinutes)) || Number(fm.readingMinutes) < 4 || Number(fm.readingMinutes) > 12) {
    fail(`${at}: readingMinutes 必须是 4–12 的整数`)
  }
  const summaryCjk = fm.summary ? cjkCount(String(fm.summary)) : 0
  if (summaryCjk < 8 || summaryCjk > 60) fail(`${at}: summary 汉字数 ${summaryCjk}，要求 8–60`)
  if (!Array.isArray(fm.tags) || fm.tags.length < 2 || fm.tags.length > 5) fail(`${at}: tags 必须是 2–5 个`)

  const related = Array.isArray(fm.related) ? fm.related : []
  if (!related.length) warn(`${at}: 缺少 related 关联链接（要求每篇串 1–4 条）`)
  if (related.length > 6) fail(`${at}: related 超过 6 条（${related.length}）`)
  const seenRelated = new Set()
  for (const ref of related) {
    if (!/^(knowledge|[a-z0-9-]+)\/[a-z0-9-]+$/.test(ref)) {
      fail(`${at}: related 格式错误「${ref}」，应为 topic/articleId 或 knowledge/id`)
      continue
    }
    if (seenRelated.has(ref)) fail(`${at}: related 重复「${ref}」`)
    seenRelated.add(ref)
    if (ref === `${topic}/${id}`) fail(`${at}: related 不能引用自己（${ref}）`)
    else if (!knownRefs.has(ref)) warn(`${at}: related 目标暂不存在「${ref}」（可能尚未写入）`)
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

  // 二级小节结构：固定 6 个、顺序不可变
  const sections = [...body.matchAll(/^##\s+(.+)$/gm)].map((m) => m[1].trim())
  if (sections.length !== HEADINGS.length || sections.some((h, i) => h !== HEADINGS[i])) {
    fail(`${at}: 二级小节必须是且顺序为 ${HEADINGS.map((h) => '## ' + h).join(' / ')}，实际：${sections.join(' | ') || '无'}`)
  }
  const sectionMap = new Map()
  const secMatches = [...body.matchAll(/^##\s+(.+)$/gm)]
  secMatches.forEach((m, i) => {
    const start = m.index + m[0].length
    const end = i + 1 < secMatches.length ? secMatches[i + 1].index : body.length
    sectionMap.set(m[1].trim(), body.slice(start, end))
  })

  const bodyNoCode = stripFences(body)
  const cjk = cjkCount(stripInlineCode(bodyNoCode))
  if (cjk < 700 || cjk > 2800) fail(`${at}: 正文汉字数 ${cjk}，要求 700–2800`)

  // 代码围栏只允许出现在「用法与示例」
  for (const [heading, secContent] of sectionMap) {
    if (heading !== '用法与示例' && /```/.test(secContent)) fail(`${at}: 「${heading}」里出现了代码围栏，代码只允许放在「用法与示例」`)
  }

  const answer = sectionMap.get('一句话答案') || ''
  const answerCjk = cjkCount(stripInlineCode(stripFences(answer)))
  if (answerCjk < 40 || answerCjk > 200) fail(`${at}: 「一句话答案」汉字数 ${answerCjk}，要求 40–200`)

  const configInfo = checkConfigSection(sectionMap.get('配置清单') || '', at, isActuator)
  const exampleInfo = checkExampleSection(sectionMap.get('用法与示例') || '', at, isActuator)

  const low = sectionMap.get('底层它是干嘛的') || ''
  if (/```/.test(low)) fail(`${at}: 「底层它是干嘛的」不允许放代码，只写职责`)
  const lowCjk = cjkCount(stripInlineCode(low))
  if (lowCjk < 60 || lowCjk > 400) fail(`${at}: 「底层它是干嘛的」汉字数 ${lowCjk}，要求 60–400（只讲它是干嘛的）`)

  const follow = sectionMap.get('追问与加分点') || ''
  const followBullets = bulletsOf(follow)
  if (followBullets.length < 4) fail(`${at}: 「追问与加分点」只有 ${followBullets.length} 条，要求 ≥4 条`)
  for (const b of followBullets) {
    if (cjkCount(stripInlineCode(b)) < 15) warn(`${at}: 「追问与加分点」有一条过短：${b.slice(0, 30)}`)
  }

  const pits = sectionMap.get('别踩的坑') || ''
  const pitBullets = bulletsOf(pits)
  if (pitBullets.length < 3) fail(`${at}: 「别踩的坑」只有 ${pitBullets.length} 条，要求 ≥3 条`)
  for (const b of pitBullets) {
    const missing = ['现象', '原因', '修'].filter((k) => !b.includes(k))
    if (missing.length) fail(`${at}: 「别踩的坑」有一条缺少 ${missing.join('/')}：${stripInlineCode(b).slice(0, 40)}`)
  }

  if (FORBIDDEN.test(raw)) fail(`${at}: 出现被禁止的话术（大厂原题/必考题/全网最全等）`)
  if (PURE_JAVA.test(bodyNoCode)) fail(`${at}: 出现「纯 JDK/纯 Java/用 JDK 模拟」这类写法（v5 改用 Spring 真实写法）`)

  return {
    rel,
    id,
    topic,
    title: fm.title,
    level: fm.level,
    cjk,
    configRows: configInfo.rows,
    points: exampleInfo.points,
    fences: exampleInfo.fences,
    javaFences: exampleInfo.javaFences,
    sources: sources.length,
  }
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

if (!whitelist.ready) console.log('SKIP：tmp/all-props35.txt 或 tmp/management-props35.txt 缺失，跳过配置项白名单核对')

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

console.log('')
for (const r of rows.sort((a, b) => a.rel.localeCompare(b.rel))) {
  console.log(`- ${r.rel}  [${r.level}] CJK=${r.cjk} 配置=${r.configRows}行 示例=${r.points}点/${r.fences}段(java ${r.javaFences}) sources=${r.sources}`)
}

const totalCjk = rows.reduce((s, r) => s + r.cjk, 0)
console.log(`\n==== Spring 全家桶 Markdown 校验（v5）====`)
console.log(`文章 ${rows.length} 篇，正文合计 ${totalCjk} 汉字，示例围栏 ${rows.reduce((s, r) => s + r.fences, 0)} 段`)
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