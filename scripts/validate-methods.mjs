#!/usr/bin/env node
/**
 * 校验「Spring 常用类与方法」模块数据：src/data/methods.json
 * 用法：node scripts/validate-methods.mjs
 *
 * 校验口径见 docs/METHOD-SPEC.md：24 条固定 id / fqcn / group、
 * methods 3–8 条且覆盖最小方法集、签名含参数、example 为 java 围栏、
 * pitfalls ≥2 条、sources 白名单、id 全站不冲突。
 */
import fs from 'node:fs'
import path from 'node:path'

const ROOT = process.cwd()
const DATA_DIR = path.join(ROOT, 'src', 'data')
const FILE = path.join(DATA_DIR, 'methods.json')

const SOURCE_DOMAINS = [
  'docs.spring.io',
  'spring.io',
  'github.com',
  'jakarta.ee',
  'hibernate.org',
  'maven.apache.org',
  'repo1.maven.org',
  'rfc-editor.org',
]

const GROUPS = {
  web: 'Web 与 HTTP',
  client: 'HTTP 客户端',
  data: '数据访问',
  core: '容器',
  validation: '参数校验',
  test: '测试',
  util: '工具类',
}

// 顺序固定；groupId、fqcn 必须一字不差
const EXPECTED = [
  { id: 'response-entity', group: 'web', fqcn: 'org.springframework.http.ResponseEntity' },
  { id: 'http-headers', group: 'web', fqcn: 'org.springframework.http.HttpHeaders' },
  { id: 'http-status', group: 'web', fqcn: 'org.springframework.http.HttpStatus' },
  { id: 'media-type', group: 'web', fqcn: 'org.springframework.http.MediaType' },
  { id: 'problem-detail', group: 'web', fqcn: 'org.springframework.http.ProblemDetail' },
  {
    id: 'response-entity-exception-handler',
    group: 'web',
    fqcn: 'org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler',
  },
  { id: 'uri-components-builder', group: 'web', fqcn: 'org.springframework.web.util.UriComponentsBuilder' },
  { id: 'rest-client', group: 'client', fqcn: 'org.springframework.web.client.RestClient' },
  { id: 'rest-template', group: 'client', fqcn: 'org.springframework.web.client.RestTemplate' },
  { id: 'web-client', group: 'client', fqcn: 'org.springframework.web.reactive.function.client.WebClient' },
  { id: 'jdbc-template', group: 'data', fqcn: 'org.springframework.jdbc.core.JdbcTemplate' },
  { id: 'jpa-repository', group: 'data', fqcn: 'org.springframework.data.jpa.repository.JpaRepository' },
  { id: 'pageable-page', group: 'data', fqcn: 'org.springframework.data.domain.Pageable' },
  { id: 'jpa-specification', group: 'data', fqcn: 'org.springframework.data.jpa.domain.Specification' },
  { id: 'transaction-template', group: 'data', fqcn: 'org.springframework.transaction.support.TransactionTemplate' },
  {
    id: 'application-event-publisher',
    group: 'core',
    fqcn: 'org.springframework.context.ApplicationEventPublisher',
  },
  { id: 'environment', group: 'core', fqcn: 'org.springframework.core.env.Environment' },
  { id: 'object-provider', group: 'core', fqcn: 'org.springframework.beans.factory.ObjectProvider' },
  { id: 'binding-result', group: 'validation', fqcn: 'org.springframework.validation.BindingResult' },
  { id: 'validator', group: 'validation', fqcn: 'org.springframework.validation.Validator' },
  { id: 'mock-mvc', group: 'test', fqcn: 'org.springframework.test.web.servlet.MockMvc' },
  { id: 'test-rest-template', group: 'test', fqcn: 'org.springframework.boot.test.web.client.TestRestTemplate' },
  { id: 'assert', group: 'util', fqcn: 'org.springframework.util.Assert' },
  { id: 'string-utils', group: 'util', fqcn: 'org.springframework.util.StringUtils' },
]

// 每个条目的 methods.signature 里必须出现的调用片段（最小覆盖集，见 SPEC 第 2 节）
const HINTS = {
  'response-entity': ['ok(', 'status(', 'body(', 'build(', 'headers(', 'created(', 'noContent(', 'badRequest(', 'of('],
  'http-headers': ['setContentType(', 'add(', 'set(', 'setBearerAuth(', 'setETag(', 'setIfNoneMatch('],
  'http-status': [
    'OK',
    'CREATED',
    'NO_CONTENT',
    'BAD_REQUEST',
    'NOT_FOUND',
    'CONFLICT',
    'value(',
    'valueOf(',
    'is2xxSuccessful(',
    'is4xxClientError(',
    'is5xxServerError(',
  ],
  'media-type': [
    'APPLICATION_JSON',
    'APPLICATION_JSON_VALUE',
    'TEXT_PLAIN',
    'MULTIPART_FORM_DATA',
    'parseMediaType(',
    'includes(',
    'isCompatibleWith(',
  ],
  'problem-detail': [
    'forStatus(',
    'forStatusAndDetail(',
    'setTitle(',
    'setDetail(',
    'setProperty(',
    'setInstance(',
    'getDetail(',
  ],
  'response-entity-exception-handler': ['ExceptionHandler', 'handleExceptionInternal', 'createResponseEntity'],
  'uri-components-builder': [
    'fromPath(',
    'fromUriString(',
    'path(',
    'queryParam(',
    'build(',
    'expand(',
    'encode(',
    'toUriString(',
  ],
  'rest-client': ['create(', 'builder(', 'baseUrl(', 'defaultHeader(', 'get(', 'post(', 'retrieve(', 'body(', 'exchange(', 'onStatus('],
  'rest-template': [
    'getForObject(',
    'getForEntity(',
    'postForObject(',
    'postForEntity(',
    'put(',
    'delete(',
    'exchange(',
    'setErrorHandler(',
  ],
  'web-client': [
    'create(',
    'builder(',
    'baseUrl(',
    'get(',
    'post(',
    'retrieve(',
    'bodyToMono(',
    'bodyToFlux(',
    'onStatus(',
    'exchangeToMono(',
  ],
  'jdbc-template': ['queryForObject(', 'query(', 'queryForList(', 'update(', 'batchUpdate(', 'execute('],
  'jpa-repository': ['save(', 'saveAll(', 'findById(', 'findAll(', 'existsById(', 'count(', 'deleteById(', 'deleteAll('],
  'pageable-page': [
    'PageRequest.of(',
    'getContent(',
    'getTotalElements(',
    'getTotalPages(',
    'getNumber(',
    'getSize(',
    'Sort.by(',
    'Sort.unsorted(',
  ],
  'jpa-specification': ['where(', 'allOf(', 'anyOf(', 'and(', 'or(', 'not(', 'findAll('],
  'transaction-template': ['execute(', 'executeWithoutResult(', 'setPropagationBehavior(', 'setTimeout('],
  'application-event-publisher': ['publishEvent(', 'EventListener', 'TransactionalEventListener'],
  environment: [
    'getProperty(',
    'getRequiredProperty(',
    'getActiveProfiles(',
    'matchesProfiles(',
  ],
  'object-provider': ['getIfAvailable(', 'getIfUnique(', 'getObject(', 'orderedStream(', 'stream('],
  'binding-result': [
    'hasErrors(',
    'getErrorCount(',
    'getFieldError(',
    'getFieldErrors(',
    'getGlobalErrors(',
    'getAllErrors(',
    'rejectValue(',
  ],
  validator: ['supports(', 'validate('],
  'mock-mvc': ['perform(', 'get(', 'post(', 'put(', 'patch(', 'delete(', 'andExpect(', 'andDo(', 'andReturn('],
  'test-rest-template': ['getForEntity(', 'postForObject(', 'exchange(', 'getRootUri(', 'getRestTemplate('],
  assert: ['notNull(', 'hasText(', 'hasLength(', 'notEmpty(', 'isTrue(', 'state('],
  'string-utils': ['hasText(', 'hasLength(', 'trimWhitespace(', 'collectionToDelimitedString(', 'tokenizeToStringArray('],
}

const errors = []
const warnings = []
const fail = (msg) => errors.push(msg)
const warn = (msg) => warnings.push(msg)

const cjkCount = (s) => (s.match(/[\u3400-\u4dbf\u4e00-\u9fff]/g) || []).length
const isStr = (v) => typeof v === 'string'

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

function existingIds() {
  const ids = new Map()
  for (const f of fs.readdirSync(DATA_DIR)) {
    if (!f.endsWith('.json')) continue
    if (f === 'methods.json' || f === 'audit-summary.json') continue
    let doc
    try {
      doc = JSON.parse(fs.readFileSync(path.join(DATA_DIR, f), 'utf8'))
    } catch {
      continue
    }
    for (const it of doc.items || []) {
      if (isStr(it.id)) ids.set(it.id, f)
    }
  }
  return ids
}

if (!fs.existsSync(FILE)) {
  console.error(`❌ 缺少数据文件 src/data/methods.json（按 docs/METHOD-SPEC.md 生成）`)
  process.exit(1)
}

let doc
try {
  doc = JSON.parse(fs.readFileSync(FILE, 'utf8'))
} catch (e) {
  console.error(`❌ methods.json JSON 解析失败：${e.message}`)
  process.exit(1)
}

const allIds = existingIds()

if (doc.module !== 'methods') fail(`methods.json: module 应为 "methods"，实际 ${JSON.stringify(doc.module)}`)
if (!isStr(doc.generatedBy) || !doc.generatedBy.trim()) fail('methods.json: 缺少 generatedBy')
if (!Array.isArray(doc.items)) {
  console.error('❌ methods.json: items 必须是数组')
  process.exit(1)
}
if (doc.items.length !== EXPECTED.length) {
  fail(`methods.json: 条目数应为 ${EXPECTED.length}，实际 ${doc.items.length}`)
}

const seen = new Set()

doc.items.forEach((it, i) => {
  const exp = EXPECTED[i]
  const at = `items[${i}]${it && it.id ? ` (${it.id})` : ''}`
  if (!it || typeof it !== 'object') {
    fail(`${at}: 不是对象`)
    return
  }
  if (!isStr(it.id) || !it.id) {
    fail(`${at}: 缺少 id`)
    return
  }
  if (seen.has(it.id)) fail(`${at}: id 重复`)
  seen.add(it.id)
  if (exp && it.id !== exp.id) fail(`${at}: 顺序/ id 不符，应为 ${exp.id}`)
  if (!EXPECTED.some((e) => e.id === it.id)) fail(`${at}: id 不在清单内`)
  if (allIds.has(it.id)) fail(`${at}: id 与已有数据文件冲突（${allIds.get(it.id)}）`)
  if (exp && it.groupId !== exp.group) fail(`${at}: groupId 应为 ${exp.group}，实际 ${JSON.stringify(it.groupId)}`)
  if (!(it.groupId in GROUPS)) fail(`${at}: groupId 不在 ${Object.keys(GROUPS).join('/')} 内`)
  if (exp && it.fqcn !== exp.fqcn) fail(`${at}: fqcn 应为 ${exp.fqcn}，实际 ${JSON.stringify(it.fqcn)}`)
  if (!isStr(it.fqcn) || !/^org\.springframework(\.[A-Za-z_$][\w$]*)+$/.test(it.fqcn)) {
    fail(`${at}: fqcn 必须以 org.springframework. 开头且是合法全限定名`)
  }
  if (!isStr(it.title) || it.title.trim().length < 3 || it.title.trim().length > 24) fail(`${at}: title 应为 3–24 字`)
  if (!isStr(it.since) || !/^\d+\.\d+$/.test(it.since)) fail(`${at}: since 应形如 3.0 / 4.0 / 5.0 / 6.0`)
  if (!['入门', '进阶'].includes(it.level)) fail(`${at}: level 必须是 入门/进阶`)
  if (!Number.isInteger(it.readingMinutes) || it.readingMinutes < 2 || it.readingMinutes > 10) {
    fail(`${at}: readingMinutes 必须是 2–10 的整数`)
  }
  if (!isStr(it.summary) || cjkCount(it.summary) < 8 || cjkCount(it.summary) > 60) {
    fail(`${at}: summary 需 8–60 个汉字（当前 ${isStr(it.summary) ? cjkCount(it.summary) : '缺失'}）`)
  }
  if (!Array.isArray(it.tags) || it.tags.length < 2 || it.tags.length > 5) {
    fail(`${at}: tags 必须 2–5 个`)
  } else {
    it.tags.forEach((t, ti) => {
      if (!isStr(t) || !t.trim()) fail(`${at}: tags[${ti}] 为空`)
      else if (t.replace(/\s/g, '').length > 12) warn(`${at}: tags[${ti}] 超过 12 字（${t}）`)
    })
  }

  // methods
  const methods = it.methods
  if (!Array.isArray(methods) || methods.length < 3 || methods.length > 8) {
    fail(`${at}: methods 必须 3–8 条（当前 ${Array.isArray(methods) ? methods.length : '缺失'}）`)
  } else {
    methods.forEach((m, mi) => {
      const mat = `${at} methods[${mi}]`
      if (!m || !isStr(m.signature) || !m.signature.includes('(') || !m.signature.includes(')')) {
        fail(`${mat}: signature 缺失或不是带参数的方法签名`)
      }
      if (!m || !isStr(m.desc) || cjkCount(m.desc) < 4 || cjkCount(m.desc) > 60) {
        fail(`${mat}: desc 需 4–60 个汉字`)
      }
    })
    const joined = methods.map((m) => (isStr(m.signature) ? m.signature : '')).join('\n')
    const hints = HINTS[it.id] || []
    const missing = hints.filter((h) => !joined.includes(h))
    if (missing.length) fail(`${at}: methods 未覆盖最小方法集，缺少：${missing.join('、')}`)
  }

  // example
  if (!isStr(it.example) || !/```java[\s\S]+?```/.test(it.example)) {
    fail(`${at}: example 必须是 1 段 \`\`\`java 围栏代码`)
  } else if (cjkCount(it.example.replace(/```[\s\S]*?```/g, '')) > 20) {
    warn(`${at}: example 围栏外散文较多，速查示例尽量只有代码`)
  }

  // pitfalls
  if (!isStr(it.pitfalls) || cjkCount(it.pitfalls) < 30) {
    fail(`${at}: pitfalls 需 ≥30 个汉字`)
  } else {
    const items = (it.pitfalls.match(/^\s*\d+\.\s+/gm) || []).length
    if (items < 2) fail(`${at}: pitfalls 至少 2 条编号项（1. 2.）`)
  }

  // sources
  if (!Array.isArray(it.sources) || it.sources.length < 1 || it.sources.length > 3) {
    fail(`${at}: sources 必须 1–3 条`)
  } else {
    it.sources.forEach((s, si) => {
      if (!s || !isStr(s.label) || !s.label.trim()) fail(`${at}: sources[${si}].label 缺失`)
      if (!s || !isStr(s.url)) fail(`${at}: sources[${si}].url 缺失`)
      else checkUrl(s.url, `${at} sources[${si}]`)
    })
  }
})

for (const exp of EXPECTED) {
  if (!seen.has(exp.id)) fail(`methods.json: 缺少条目 ${exp.id}`)
}

// 按分组统计
const countByGroup = {}
doc.items.forEach((it) => {
  if (it && it.groupId) countByGroup[it.groupId] = (countByGroup[it.groupId] || 0) + 1
})
console.log('==== 常用类与方法校验 ====')
console.log(`- 条目：${doc.items.length} / ${EXPECTED.length}`)
for (const [g, label] of Object.entries(GROUPS)) {
  console.log(`- ${label}（${g}）：${countByGroup[g] || 0} 条`)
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
console.log('\n✅ 校验通过：0 个错误')