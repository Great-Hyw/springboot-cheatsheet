/**
 * SQL / MySQL 语句速查数据层
 * 数据在 sql-*.json，按七个模块聚合；模块顺序固定，不跨模块合并。
 * 内容契约见 docs/SQL-SPEC.md。
 */
const files = import.meta.glob('./sql-*.json', { eager: true })

export const SQL_MODULES = [
  {
    id: 'sql-query',
    label: '查询基础',
    short: '查询',
    icon: 'Q',
    color: '#2b6cb0',
    desc: 'SELECT、WHERE、排序分页、分组、JOIN、子查询、CTE——把数据查出来的基本功。',
  },
  {
    id: 'sql-dml',
    label: '增删改',
    short: '增删改',
    icon: 'D',
    color: '#c05621',
    desc: 'INSERT、UPDATE、DELETE、REPLACE、UPSERT——改数据前先看清影响范围。',
  },
  {
    id: 'sql-ddl',
    label: '建表改表',
    short: '建表',
    icon: 'T',
    color: '#2f855a',
    desc: '库表、数据类型、主键约束、外键、ALTER、视图、字符集——表结构怎么定。',
  },
  {
    id: 'sql-index',
    label: '索引与执行计划',
    short: '索引',
    icon: 'I',
    color: '#805ad5',
    desc: '建索引、联合索引最左前缀、覆盖索引、EXPLAIN、索引失效——慢查询先看这里。',
  },
  {
    id: 'sql-transaction',
    label: '事务与锁',
    short: '事务',
    icon: 'X',
    color: '#b7791f',
    desc: '开启提交回滚、保存点、隔离级别、行锁、死锁排查——多步操作要么全成要么全败。',
  },
  {
    id: 'sql-function',
    label: '函数与窗口',
    short: '函数',
    icon: 'F',
    color: '#0987a0',
    desc: '聚合、字符串、日期、NULL 处理、CASE、JSON、ROW_NUMBER 等窗口函数。',
  },
  {
    id: 'sql-mysql',
    label: 'MySQL 运维',
    short: '运维',
    icon: 'M',
    color: '#4a5568',
    desc: 'SHOW、DESCRIBE、权限、存储引擎、慢查询、OPTIMIZE——排查和日常维护。',
  },
]

const MODULE_IDS = SQL_MODULES.map((m) => m.id)
const MODULE_MAP = new Map(SQL_MODULES.map((m, i) => [m.id, { ...m, order: i }]))

const FEATURED_IDS = [
  'sql-select',
  'sql-where',
  'sql-left-join',
  'sql-insert',
  'sql-update',
  'sql-create-table',
  'sql-explain',
  'sql-select-for-update',
]

function normalizeSql(raw) {
  const mod = MODULE_MAP.get(raw.module)
  return {
    id: String(raw.id || ''),
    module: raw.module || '',
    moduleLabel: mod?.label || raw.module || '',
    moduleShort: mod?.short || raw.module || '',
    moduleColor: mod?.color || '#4a5568',
    name: String(raw.name || ''),
    level: raw.level === '进阶' ? '进阶' : '入门',
    tagline: raw.tagline || '',
    plain: raw.plain || '',
    syntax: raw.syntax || '',
    keyPoints: Array.isArray(raw.keyPoints) ? raw.keyPoints : [],
    examples: Array.isArray(raw.examples) ? raw.examples : [],
    pitfalls: Array.isArray(raw.pitfalls) ? raw.pitfalls : [],
    related: Array.isArray(raw.related) ? raw.related : [],
    docs: Array.isArray(raw.docs) ? raw.docs : [],
    tags: Array.isArray(raw.tags) ? raw.tags : [],
    versionNote: raw.versionNote ?? null,
  }
}

const collected = []
for (const mod of Object.values(files)) {
  const data = mod?.default ?? mod
  for (const item of Array.isArray(data?.items) ? data.items : []) {
    if (!item?.id || !MODULE_MAP.has(item.module)) continue
    collected.push(normalizeSql(item))
  }
}

const seen = new Set()
const statements = collected
  .filter((s) => (seen.has(s.id) ? false : (seen.add(s.id), true)))
  .sort((a, b) => {
    const ma = MODULE_MAP.get(a.module)?.order ?? 99
    const mb = MODULE_MAP.get(b.module)?.order ?? 99
    if (ma !== mb) return ma - mb
    return 0
  })

export const sqlStatements = statements

export const sqlModuleCounts = new Map(
  MODULE_IDS.map((id) => [id, statements.filter((s) => s.module === id).length]),
)

export const sqlStats = {
  total: statements.length,
  modules: sqlModuleCounts.size,
  levels: {
    入门: statements.filter((s) => s.level === '入门').length,
    进阶: statements.filter((s) => s.level === '进阶').length,
  },
}

export function getSqlModule(moduleId) {
  return MODULE_MAP.get(moduleId) || null
}

export function getSqlStatement(id) {
  return statements.find((s) => s.id === id) || null
}

export function statementsOfModule(moduleId) {
  return statements.filter((s) => s.module === moduleId)
}

export const featuredSql = FEATURED_IDS.map((id) => getSqlStatement(id)).filter(Boolean)