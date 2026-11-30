/**
 * 「Spring 常用类与方法」速查数据层
 * 数据在 methods.json（唯一文件，24 条），按七个分组聚合。
 * 内容契约见 docs/METHOD-SPEC.md；签名以 Boot 3.5.16 真实 class 文件为准。
 */
const files = import.meta.glob('./methods.json', { eager: true })

export const METHOD_GROUPS = [
  {
    id: 'web',
    label: 'Web 与 HTTP',
    short: 'Web',
    icon: 'W',
    color: '#2b6cb0',
    desc: 'ResponseEntity、ProblemDetail、HttpStatus、MediaType——接口的入参、出参与错误格式。',
  },
  {
    id: 'client',
    label: 'HTTP 客户端',
    short: '客户端',
    icon: 'C',
    color: '#2c7a7b',
    desc: 'RestClient、RestTemplate、WebClient——服务之间怎么发请求、怎么处理错误。',
  },
  {
    id: 'data',
    label: '数据访问',
    short: '数据',
    icon: 'D',
    color: '#2f855a',
    desc: 'JdbcTemplate、JpaRepository、Pageable、Specification、TransactionTemplate——查库、分页、事务。',
  },
  {
    id: 'core',
    label: '容器',
    short: '容器',
    icon: 'K',
    color: '#805ad5',
    desc: 'ApplicationEventPublisher、Environment、ObjectProvider——事件、配置、可选 Bean。',
  },
  {
    id: 'validation',
    label: '参数校验',
    short: '校验',
    icon: 'V',
    color: '#b7791f',
    desc: 'BindingResult、Validator——校验失败怎么拿错误、怎么自定义校验。',
  },
  {
    id: 'test',
    label: '测试',
    short: '测试',
    icon: 'T',
    color: '#c05621',
    desc: 'MockMvc、TestRestTemplate——接口测试怎么发请求、断言状态码与 JSON。',
  },
  {
    id: 'util',
    label: '工具类',
    short: '工具',
    icon: 'U',
    color: '#4a5568',
    desc: 'Assert、StringUtils——参数断言与字符串处理的常用静态方法。',
  },
]

const GROUP_MAP = new Map(METHOD_GROUPS.map((g, i) => [g.id, { ...g, order: i }]))

/** 从 ```java ... ``` 里取出代码与语言 */
function parseExample(raw) {
  const text = String(raw || '')
  const m = text.match(/```(\w*)\n([\s\S]*?)```/)
  if (!m) return { lang: 'java', code: text.trim(), title: '示例' }
  return { lang: m[1] || 'java', code: m[2].replace(/\s+$/, ''), title: '示例' }
}

function normalize(raw) {
  const group = GROUP_MAP.get(raw.groupId)
  return {
    id: String(raw.id || ''),
    groupId: raw.groupId || '',
    groupLabel: group?.label || raw.groupId || '',
    groupShort: group?.short || raw.groupId || '',
    groupColor: group?.color || '#4a5568',
    groupIcon: group?.icon || 'A',
    order: group?.order ?? 99,
    title: String(raw.title || ''),
    fqcn: raw.fqcn || '',
    since: raw.since || '',
    level: raw.level === '进阶' ? '进阶' : '入门',
    readingMinutes: Number(raw.readingMinutes) || 3,
    summary: raw.summary || '',
    tags: Array.isArray(raw.tags) ? raw.tags : [],
    methods: (Array.isArray(raw.methods) ? raw.methods : []).map((m) => ({
      signature: String(m?.signature || ''),
      desc: String(m?.desc || ''),
    })),
    example: parseExample(raw.example),
    pitfalls: raw.pitfalls || '',
    sources: Array.isArray(raw.sources) ? raw.sources : [],
  }
}

const collected = []
for (const mod of Object.values(files)) {
  const data = mod?.default ?? mod
  for (const item of Array.isArray(data?.items) ? data.items : []) {
    if (item?.id && item?.fqcn) collected.push(normalize(item))
  }
}

const seen = new Set()
export const methods = collected.filter((m) => {
  if (seen.has(m.id)) return false
  seen.add(m.id)
  return true
})

const methodById = new Map(methods.map((m) => [m.id, m]))

export function getMethod(id) {
  return methodById.get(id) || null
}

export function methodsOfGroup(groupId) {
  return methods.filter((m) => m.groupId === groupId)
}

export const methodCounts = new Map(METHOD_GROUPS.map((g) => [g.id, methodsOfGroup(g.id).length]))

export const methodsStats = {
  total: methods.length,
  groups: METHOD_GROUPS.length,
  methodsListed: methods.reduce((sum, m) => sum + m.methods.length, 0),
  levels: {
    入门: methods.filter((m) => m.level === '入门').length,
    进阶: methods.filter((m) => m.level === '进阶').length,
  },
}

export function methodNeighbors(id) {
  const idx = methods.findIndex((m) => m.id === id)
  return {
    prev: idx > 0 ? methods[idx - 1] : null,
    next: idx > -1 && idx < methods.length - 1 ? methods[idx + 1] : null,
  }
}

/** 首页/列表推荐：最常被查的几个类 */
export const FEATURED_METHOD_IDS = [
  'response-entity',
  'problem-detail',
  'rest-client',
  'jdbc-template',
  'mock-mvc',
  'pageable-page',
]

export const featuredMethods = FEATURED_METHOD_IDS.map(getMethod).filter(Boolean)