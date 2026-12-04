#!/usr/bin/env node
/**
 * 校验 Docker 知识线 Markdown 文章（src/content/docker/*.md）——v1 契约。
 *
 * 用法：
 *   node scripts/check-docker-md.mjs                    # 校验 src/content/docker 下全部
 *   node scripts/check-docker-md.mjs --dir src/content/docker
 *   node scripts/check-docker-md.mjs --strict           # 篇数不足也算错误
 *
 * 契约见 docs/DOCKER-MD-SPEC.md：
 *   - frontmatter 字段齐全、取值合法
 *   - 固定 6 个二级小节且顺序正确：一句话答案 / 配置清单 / 用法与示例 / 底层它是干嘛的 / 追问与加分点 / 别踩的坑
 *   - 「配置清单」是 4 列表格（≥8 行），配置项必须是真实 Dockerfile 指令 / docker 子命令 / CLI 参数 / Compose 键 / daemon 配置 / 环境变量
 *   - 「用法与示例」≥4 个 ### 知识点，每个都有带中文注释的示例；bash 里的 docker 子命令、Dockerfile 指令、Compose 键都要能被识别
 *   - 「底层它是干嘛的」只写职责（60–400 汉字，不放代码）
 *   - 正文汉字 700–2800；sources 1–3 条 https 白名单具体页
 */
import fs from 'node:fs'
import path from 'node:path'

const ROOT = process.cwd()
const CONTENT_DIR = path.join(ROOT, 'src', 'content', 'docker')
const DATA_DIR = path.join(ROOT, 'src', 'data')

const EXPECTED = {
  docker: [
    'docker-image-container',
    'dockerfile-instructions',
    'docker-build-multistage',
    'docker-network',
    'docker-storage',
    'docker-compose',
    'docker-runtime-limits',
    'docker-security',
    'docker-registry-ci',
    'docker-springboot',
    'docker-troubleshoot',
  ],
}

const HEADINGS = ['一句话答案', '配置清单', '用法与示例', '底层它是干嘛的', '追问与加分点', '别踩的坑']

const SOURCE_DOMAINS = ['docs.docker.com', 'docs.spring.io', 'spring.io', 'hub.docker.com', 'opencontainers.org']

const ALLOWED_LANGS = new Set(['bash', 'dockerfile', 'yaml', 'properties', 'xml', 'java', 'json'])

const FORBIDDEN = /大厂原题|大厂真题|内部面经|必考题|全网最全|某公司真题/

const DOCKERFILE_INSTRUCTIONS = new Set([
  'FROM', 'RUN', 'COPY', 'ADD', 'CMD', 'ENTRYPOINT', 'ENV', 'ARG', 'EXPOSE', 'VOLUME', 'USER',
  'WORKDIR', 'LABEL', 'HEALTHCHECK', 'STOPSIGNAL', 'SHELL', 'ONBUILD', 'MAINTAINER',
])

// docker 顶层子命令（含 27+ 版本仍有效的常用命令；compose/buildx 为插件）
const DOCKER_SUBCOMMANDS = new Set([
  'attach', 'build', 'commit', 'config', 'cp', 'create', 'diff', 'events', 'exec', 'export', 'history',
  'images', 'import', 'info', 'inspect', 'kill', 'load', 'login', 'logout', 'logs', 'pause', 'port', 'ps',
  'pull', 'push', 'rename', 'restart', 'rm', 'rmi', 'run', 'save', 'search', 'start', 'stats', 'stop',
  'tag', 'top', 'unpause', 'update', 'version', 'wait',
  // 管理组（第二段子命令不在这里逐项校验）
  'image', 'container', 'network', 'volume', 'system', 'compose', 'buildx', 'builder', 'context',
  'manifest', 'plugin', 'scout', 'secret', 'trust', 'stack', 'service', 'node', 'swarm', 'checkpoint',
])

const COMPOSE_TOP_KEYS = new Set(['name', 'services', 'networks', 'volumes', 'configs', 'secrets', 'include'])

const COMPOSE_SERVICE_KEYS = new Set([
  'image', 'build', 'command', 'entrypoint', 'ports', 'expose', 'environment', 'env_file', 'volumes',
  'networks', 'depends_on', 'healthcheck', 'restart', 'deploy', 'resources', 'limits', 'reservations',
  'labels', 'user', 'working_dir', 'hostname', 'container_name', 'profiles', 'secrets', 'configs',
  'logging', 'ulimits', 'extra_hosts', 'dns', 'dns_search', 'cap_add', 'cap_drop', 'security_opt',
  'read_only', 'tmpfs', 'init', 'stop_grace_period', 'stop_signal', 'pull_policy', 'platform', 'scale',
  'mem_limit', 'memswap_limit', 'mem_reservation', 'cpus', 'cpu_shares', 'pids_limit', 'shm_size',
  'stdin_open', 'tty', 'privileged', 'pid', 'ipc', 'network_mode', 'links', 'extends', 'devices',
  'group_add', 'sysctls', 'cgroup_parent', 'isolation', 'mac_address', 'runtime', 'storage_opt',
  'oom_kill_disable', 'oom_score_adj', 'credential_spec', 'configs', 'develop', 'gpus',
])

const DAEMON_KEYS = new Set([
  'data-root', 'log-driver', 'log-opts', 'registry-mirrors', 'insecure-registries', 'bip',
  'default-address-pools', 'live-restore', 'userland-proxy', 'iptables', 'storage-driver', 'features',
  'builder', 'dns', 'hosts', 'max-concurrent-downloads', 'max-concurrent-uploads', 'default-ulimits',
  'exec-opts', 'experimental', 'metrics-addr', 'containerd', 'runtimes', 'exec-root', 'default-runtime',
])

const ENV_VAR_RE = /^[A-Z][A-Z0-9_]{2,}$/
const DOCKERFILE_TOKEN_RE = /^(FROM|RUN|COPY|ADD|CMD|ENTRYPOINT|ENV|ARG|EXPOSE|VOLUME|USER|WORKDIR|LABEL|HEALTHCHECK|STOPSIGNAL|SHELL|ONBUILD)\b/i
const FLAG_RE = /^--?[A-Za-z][\w-]*$/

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
  if (fs.existsSync(DATA_DIR)) {
    const dataFiles = fs.readdirSync(DATA_DIR)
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
  }
  return refs
}

const knownRefs = loadKnownRefs()

function fencesOf(content) {
  const out = []
  const re = /```([^\n`]*)\n([\s\S]*?)```/g
  let m
  while ((m = re.exec(content))) out.push({ lang: m[1].trim(), code: m[2] })
  return out
}

const stripFences = (s) => s.replace(/```[\s\S]*?```/g, '')
const stripInlineCode = (s) => s.replace(/`[^`]*`/g, '')

function parseTables(content) {
  const tables = []
  const lines = content.split('\n')
  let i = 0
  while (i < lines.length) {
    const line = lines[i].trim()
    const next = (lines[i + 1] || '').trim()
    if (/^\|.*\|$/.test(line) && /^\|[\s:|-]+\|$/.test(next)) {
      const header = line.split('|').slice(1, -1).map((c) => c.trim())
      const rows = []
      i += 2
      while (i < lines.length && /^\|.*\|\s*$/.test(lines[i].trim())) {
        const cells = lines[i].trim().split('|').slice(1, -1).map((c) => c.trim())
        if (cells.length === header.length) rows.push(cells)
        i++
      }
      tables.push({ header, rows })
      continue
    }
    i++
  }
  return tables
}

function cleanCell(s) {
  return String(s).replace(/`/g, '').replace(/\*\*/g, '').trim()
}

function backtickTokens(s) {
  return [...String(s).matchAll(/`([^`]+)`/g)].map((m) => m[1].trim())
}

/** 判断一个「配置项」是否为真实 Docker 配置/命令。返回 ok / unknown。 */
function classifyConfigToken(rawToken) {
  const t = String(rawToken).trim()
  if (!t) return 'unknown'
  // Dockerfile 指令（可带参数，如 FROM --platform）
  if (DOCKERFILE_TOKEN_RE.test(t) && (t === t.toUpperCase() || /^[A-Z]+(\s|$)/.test(t))) return 'ok'
  if (/^[A-Z][A-Z]+(\s|$)/.test(t) && DOCKERFILE_TOKEN_RE.test(t)) return 'ok'
  // docker 子命令，如 `docker run`、`docker compose`、`docker system df`
  const sub = t.match(/^docker\s+([a-z][\w-]*)/)
  if (sub) return DOCKER_SUBCOMMANDS.has(sub[1]) ? 'ok' : 'unknown'
  // CLI 参数（-p / --restart / --health-cmd）
  if (FLAG_RE.test(t)) return 'ok'
  // compose 键、services.<name>.<key>、daemon 键、环境变量
  if (/^services\.[\w.-]+$/.test(t)) return 'ok'
  if (COMPOSE_SERVICE_KEYS.has(t) || COMPOSE_TOP_KEYS.has(t) || DAEMON_KEYS.has(t)) return 'ok'
  if (ENV_VAR_RE.test(t)) return 'ok'
  return 'unknown'
}

/** 检查配置清单小节。 */
function checkConfigSection(content, at) {
  const tables = parseTables(content)
  if (!tables.length) {
    fail(`${at}: 「配置清单」里没有表格（要求 4 列表格：配置项/默认值/作用/备注）`)
    return { rows: 0 }
  }
  const primary = tables.find((t) => t.header.some((h) => h.includes('配置项')))
  if (!primary) {
    fail(`${at}: 「配置清单」缺少表头含「配置项」的表格`)
    return { rows: 0 }
  }
  if (!primary.header.some((h) => h.includes('默认值'))) fail(`${at}: 「配置清单」表头缺少「默认值」列`)
  if (!primary.header.some((h) => h.includes('作用'))) fail(`${at}: 「配置清单」表头缺少「作用」列`)
  if (primary.rows.length < 8) fail(`${at}: 「配置清单」数据行 ${primary.rows.length} 行，要求 ≥8 行`)

  let props = 0
  for (const row of primary.rows) {
    const first = cleanCell(row[0] || '')
    const tokens = backtickTokens(row[0] || '')
    const candidates = tokens.length ? tokens : first ? [first] : []
    for (const token of candidates) {
      const verdict = classifyConfigToken(token)
      if (verdict === 'ok') {
        props++
      } else if (token && !/^\d/.test(token) && token.length <= 40) {
        fail(`${at}: 配置项 \`${token}\` 不是已识别的 Dockerfile 指令 / docker 子命令 / 参数 / Compose 键 / 环境变量（拼写核对）`)
      }
    }
    const second = cleanCell(row[1] || '')
    if (!second) warn(`${at}: 配置清单有一行缺少默认值：${first || '(空)'}`)
  }
  if (props < 6) fail(`${at}: 配置清单里只有 ${props} 个真实配置项，要求 ≥6（用反引号包住真实配置名）`)
  return { rows: primary.rows.length }
}

/** 统计某个语言围栏里的中文注释行数。 */
function cjkCommentLines(lang, code) {
  return code.split('\n').filter((line) => {
    const t = line.trim()
    if (!t || !hasCjk(t)) return false
    if (lang === 'bash' || lang === 'dockerfile' || lang === 'yaml' || lang === 'properties') {
      return t.startsWith('#') || /#.*[\u4e00-\u9fff]/.test(t)
    }
    if (lang === 'java') return t.startsWith('//') || t.startsWith('*') || /\/\/.*[\u4e00-\u9fff]/.test(t)
    if (lang === 'xml') return t.startsWith('<!--') || /<!--.*[\u4e00-\u9fff]/.test(t)
    return false
  }).length
}

/** 校验 Dockerfile 围栏：指令必须真实、必须有 FROM。 */
function checkDockerfile(code, at, no) {
  const instructions = []
  for (const raw of code.split('\n')) {
    if (!raw.trim() || raw.trim().startsWith('#')) continue
    if (/^\s/.test(raw)) continue // 续行
    const m = raw.match(/^([A-Za-z]+)\b/)
    if (!m) continue
    const token = m[1].toUpperCase()
    if (!DOCKERFILE_INSTRUCTIONS.has(token)) {
      fail(`${at}: ${no} 的 Dockerfile 出现未知指令「${m[1]}」`)
      continue
    }
    instructions.push(token)
  }
  if (!instructions.includes('FROM')) fail(`${at}: ${no} 的 Dockerfile 缺 FROM`)
  if (instructions.length && instructions[0] !== 'FROM' && instructions[0] !== 'ARG') {
    warn(`${at}: ${no} 的 Dockerfile 第一条指令是 ${instructions[0]}，通常是 FROM（或先 ARG 再 FROM）`)
  }
}

/** 校验 Compose 围栏：顶层键/服务键必须是 Compose Spec 里的键。 */
function checkComposeYaml(code, at, no) {
  if (!/^services:/m.test(code)) {
    warn(`${at}: ${no} 的 yaml 示例没有 services（本篇应是 Compose 文件；Spring 配置请用 properties 围栏）`)
    return
  }
  let section = ''
  const lines = code.split('\n')
  for (const line of lines) {
    if (!line.trim() || line.trim().startsWith('#')) continue
    const top = line.match(/^([a-z][\w-]*):/)
    if (top) {
      section = top[1]
      if (!COMPOSE_TOP_KEYS.has(section)) {
        warn(`${at}: ${no} 的 Compose 顶层键「${section}」不在 Compose Spec 里`)
      }
      continue
    }
    const attr = line.match(/^ {4}([a-z][\w.-]*):/)
    if (attr && section === 'services' && !COMPOSE_SERVICE_KEYS.has(attr[1])) {
      warn(`${at}: ${no} 的 Compose 服务键「${attr[1]}」不在 Compose Spec 里（拼写核对）`)
    }
  }
  if (/^version:/m.test(code)) warn(`${at}: ${no} 的 Compose 文件写了 version 键（Compose Spec 已废弃，可以删掉）`)
}

/** 从 bash 围栏里提取 docker 子命令并核对。 */
function checkBashDocker(code, at, no) {
  const re = /\bdocker(?:-compose)?\s+([a-z][\w-]*)/g
  let m
  let count = 0
  while ((m = re.exec(code))) {
    const token = m[1]
    count++
    // docker-compose v1 的命令风格与 v2 基本一致，这里只核对顶层命令名
    if (!DOCKER_SUBCOMMANDS.has(token)) {
      fail(`${at}: ${no} 的 bash 示例出现不认识的 docker 子命令「${token}」（拼写核对）`)
    }
  }
  if (!count) fail(`${at}: ${no} 的 bash 示例没有任何 docker 命令`)
}

function checkExampleSection(content, at, id) {
  const indices = []
  let m
  const re = /^###\s+(.+)$/gm
  while ((m = re.exec(content))) indices.push({ title: m[1].trim(), start: m.index, bodyStart: m.index + m[0].length })
  if (!indices.length) {
    fail(`${at}: 「用法与示例」没有 ### 知识点小节（每个知识点：一句说明 + 一段带注释示例）`)
    return { points: 0, fences: 0, bash: 0, configFences: 0 }
  }
  const parts = indices.map((p, i) => ({
    title: p.title,
    body: content.slice(p.bodyStart, i + 1 < indices.length ? indices[i + 1].start : content.length),
  }))
  if (parts.length < 4) fail(`${at}: 「用法与示例」只有 ${parts.length} 个知识点，要求 ≥4（每个知识点配一个示例）`)

  let fencesTotal = 0
  let bashFences = 0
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
        fail(`${at}: ${no} 的代码围栏语言「${f.lang || '(空)'}」不在允许范围（bash/dockerfile/yaml/properties/xml/java/json）`)
        continue
      }
      if (f.lang === 'bash') {
        bashFences++
        checkBashDocker(f.code, at, no)
      }
      if (f.lang === 'dockerfile') checkDockerfile(f.code, at, no)
      if (f.lang === 'yaml') checkComposeYaml(f.code, at, no)
      if (f.lang === 'java') {
        if (id !== 'docker-springboot') fail(`${at}: ${no} 出现了 java 示例（只有 docker-springboot 篇允许）`)
        if (!/org\.springframework/.test(f.code)) fail(`${at}: ${no} 的 java 示例没有出现 org.springframework（必须是 Spring 真实写法）`)
        if (/System\.out\.println/.test(f.code)) fail(`${at}: ${no} 的 java 示例用了 System.out.println（改用日志/返回值）`)
        if (/(?:class|interface|enum|record)\s+\w*Demo\b/.test(f.code)) fail(`${at}: ${no} 的 java 示例出现 XxxDemo 类名`)
      }
      if (f.lang === 'dockerfile' || f.lang === 'yaml' || f.lang === 'properties' || f.lang === 'xml') configFences++
      const comments = cjkCommentLines(f.lang, f.code)
      if (f.lang !== 'json' && comments < 2) {
        fail(`${at}: ${no} 的 ${f.lang} 示例只有 ${comments} 行中文注释，要求 ≥2（注释解释这行在干嘛）`)
      }
    }
  })
  if (bashFences < 2) fail(`${at}: 全文只有 ${bashFences} 段 bash 示例，要求 ≥2（要能照着敲 docker 命令）`)
  if (configFences < 1) fail(`${at}: 全文没有 Dockerfile / Compose / 配置类示例，要求 ≥1`)
  if (!fences.some((f) => f.lang === 'dockerfile')) {
    warn(`${at}: 全文没有 dockerfile 示例（若本篇确实只讲命令可忽略）`)
  }
  return { points: parts.length, fences: fencesTotal, bash: bashFences, configFences }
}

let fences = []
function checkFile(file) {
  const raw = fs.readFileSync(file, 'utf8')
  const rel = path.relative(ROOT, file).replace(/\\/g, '/')
  const { fm, body } = parseFrontmatter(raw)
  if (!fm) {
    fail(`${rel}: 缺少 frontmatter（文件必须以 ---\\n 开头并有结束 ---）`)
    return null
  }
  fences = fencesOf(body)
  const topic = fm.topic
  const id = fm.id
  const at = `${rel} (${id || '无 id'})`

  if (!topic || !EXPECTED[topic]) fail(`${at}: topic 必须是 ${Object.keys(EXPECTED).join(' / ')} 之一`)
  if (!id || !/^[a-z][a-z0-9-]+$/.test(id)) fail(`${at}: id 必须是小写短横线串（EXPECTED 白名单会再校验具体取值）`)
  if (topic && EXPECTED[topic] && id && !EXPECTED[topic].includes(id)) {
    fail(`${at}: id 不在 docker 篇目清单里（见 docs/DOCKER-MD-SPEC.md §6）`)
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
    if (!SOURCE_DOMAINS.some((d) => host === d || host.endsWith('.' + d))) {
      fail(`${at}: sources 域名不在白名单：${host}`)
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

  const configInfo = checkConfigSection(sectionMap.get('配置清单') || '', at)
  const exampleInfo = checkExampleSection(sectionMap.get('用法与示例') || '', at, id)

  const low = sectionMap.get('底层它是干嘛的') || ''
  if (/```/.test(low)) fail(`${at}: 「底层它是干嘛的」不允许放代码，只写职责`)
  const lowCjk = cjkCount(stripInlineCode(low))
  if (lowCjk < 60 || lowCjk > 400) fail(`${at}: 「底层它是干嘛的」汉字数 ${lowCjk}，要求 60–400（只讲它是干嘛的）`)

  const follow = sectionMap.get('追问与加分点') || ''
  const followBullets = follow.split('\n').filter((l) => /^\s*[-*]\s+/.test(l))
  if (followBullets.length < 4) fail(`${at}: 「追问与加分点」只有 ${followBullets.length} 条，要求 ≥4 条`)
  for (const b of followBullets) {
    if (cjkCount(stripInlineCode(b)) < 15) warn(`${at}: 「追问与加分点」有一条过短：${b.slice(0, 30)}`)
  }

  const pits = sectionMap.get('别踩的坑') || ''
  const pitBullets = pits.split('\n').filter((l) => /^\s*[-*]\s+/.test(l))
  if (pitBullets.length < 3) fail(`${at}: 「别踩的坑」只有 ${pitBullets.length} 条，要求 ≥3 条`)
  for (const b of pitBullets) {
    const missing = ['现象', '原因', '修'].filter((k) => !b.includes(k))
    if (missing.length) fail(`${at}: 「别踩的坑」有一条缺少 ${missing.join('/')}：${stripInlineCode(b).slice(0, 40)}`)
  }

  if (FORBIDDEN.test(raw)) fail(`${at}: 出现被禁止的话术（大厂原题/必考题/全网最全等）`)
  if (/纯\s*(?:JDK|Java)\s*(?:模拟|实现|手写)/.test(bodyNoCode)) fail(`${at}: 出现「纯 JDK/纯 Java 模拟」这类写法（示例必须是真实 Docker 写法）`)

  return {
    rel, id, topic, title: fm.title, level: fm.level, cjk,
    configRows: configInfo.rows,
    points: exampleInfo.points,
    fences: exampleInfo.fences,
    bash: exampleInfo.bash,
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
    console.error('src/content/docker 不存在（还没有 Docker 内容）')
    process.exit(0)
  }
  files = fs.readdirSync(CONTENT_DIR).filter((f) => f.endsWith('.md')).map((f) => path.join(CONTENT_DIR, f))
}

console.log(`\n检查 ${files.length} 个 Docker Markdown 文件${dirArg ? `（目录 ${dirArg}）` : ''}`)
const seenIds = new Map()
const rows = []
for (const file of files) {
  const r = checkFile(file)
  if (!r) continue
  if (seenIds.has(r.id)) fail(`id 重复：${r.id}（${seenIds.get(r.id)} 与 ${r.rel}）`)
  seenIds.set(r.id, r.rel)
  rows.push(r)
}

// 篇目完整性（全量模式）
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
  console.log(`- ${r.rel}  [${r.level}] CJK=${r.cjk} 配置=${r.configRows}行 示例=${r.points}点/${r.fences}段(bash ${r.bash}) sources=${r.sources}`)
}

const totalCjk = rows.reduce((s, r) => s + r.cjk, 0)
console.log(`\n==== Docker 知识线 Markdown 校验（v1）====`)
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
console.log('\n✅ 全部通过')