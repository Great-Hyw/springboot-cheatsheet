import { computed, ref } from 'vue'
import Fuse from 'fuse.js'
import { annotations, knowledge, getAnnotation } from '../data'
import { commands, featuredCommands, COMMAND_TOOLS } from '../data/commands'
import { topics } from '../data/topics'
import { featuredSql, sqlStatements } from '../data/sql'
import { featuredMethods, methods } from '../data/methods'

const open = ref(false)
const query = ref('')

const annIndex = annotations.map((a) => ({
  type: 'annotation',
  id: a.id,
  title: a.name,
  subtitle: a.tagline,
  tags: a.tags,
  text: [a.plain, ...a.keyPoints, a.package, a.subcategory].join(' '),
}))

const knIndex = knowledge.map((k) => ({
  type: 'knowledge',
  id: k.id,
  title: k.title,
  subtitle: k.summary,
  tags: k.tags,
  text: k.content,
}))

const toolLabel = Object.fromEntries(COMMAND_TOOLS.map((t) => [t.id, t.short]))
const cmdIndex = commands.map((c) => ({
  type: 'command',
  tool: c.tool,
  toolLabel: toolLabel[c.tool] || c.tool,
  id: c.id,
  title: c.name,
  subtitle: c.tagline,
  tags: c.tags,
  text: [c.plain, ...c.keyPoints, c.syntax, ...c.options.map((o) => o.flag)].join(' '),
}))

const topicIndex = topics.map((t) => ({
  type: 'topic',
  topic: t.topic,
  topicLabel: t.topicShort,
  id: t.id,
  title: t.title,
  subtitle: t.summary,
  tags: t.tags,
  text: [t.summary, ...t.tags, t.content].join(' '),
}))

const sqlIndex = sqlStatements.map((s) => ({
  type: 'sql',
  id: s.id,
  title: s.name,
  subtitle: s.tagline,
  tags: s.tags,
  text: [s.plain, ...s.keyPoints, s.syntax, s.moduleLabel].join(' '),
}))

const methodIndex = methods.map((m) => ({
  type: 'method',
  id: m.id,
  title: m.title,
  subtitle: m.summary,
  tags: m.tags,
  text: [m.fqcn, m.groupLabel, ...m.methods.map((x) => x.signature)].join(' '),
}))

const fuseOptions = {
  includeScore: true,
  ignoreLocation: true,
  threshold: 0.34,
  minMatchCharLength: 1,
  keys: [
    { name: 'title', weight: 3 },
    { name: 'subtitle', weight: 2 },
    { name: 'tags', weight: 2 },
    { name: 'text', weight: 1 },
  ],
}

let annFuse = null
let knFuse = null
let cmdFuse = null
let topicFuse = null
let sqlFuse = null
let methodFuse = null
function ensureFuse() {
  if (!annFuse) annFuse = new Fuse(annIndex, fuseOptions)
  if (!knFuse) knFuse = new Fuse(knIndex, fuseOptions)
  if (!cmdFuse) cmdFuse = new Fuse(cmdIndex, fuseOptions)
  if (!topicFuse) topicFuse = new Fuse(topicIndex, fuseOptions)
  if (!sqlFuse) sqlFuse = new Fuse(sqlIndex, fuseOptions)
  if (!methodFuse) methodFuse = new Fuse(methodIndex, fuseOptions)
}

const DEFAULT_ANN = ['springboot-application', 'rest-controller', 'autowired', 'transactional', 'configuration-properties', 'request-mapping']
  .map(getAnnotation)
  .filter(Boolean)

const findCmd = (id) => cmdIndex.find((d) => d.id === id)

function fallback() {
  return {
    annotations: DEFAULT_ANN.slice(0, 5).map((a) => ({ item: annIndex.find((d) => d.id === a.id) })).filter((r) => r.item),
    knowledge: knowledge.slice(0, 3).map((k) => ({ item: knIndex.find((d) => d.id === k.id) })),
    topics: topics.slice(0, 3).map((t) => ({ item: topicIndex.find((d) => d.id === t.id) })).filter((r) => r.item),
    sql: featuredSql.slice(0, 4).map((s) => ({ item: sqlIndex.find((d) => d.id === s.id) })).filter((r) => r.item),
    methods: featuredMethods.slice(0, 3).map((m) => ({ item: methodIndex.find((d) => d.id === m.id) })).filter((r) => r.item),
    linux: featuredCommands.linux.slice(0, 3).map((c) => ({ item: findCmd(c.id) })).filter((r) => r.item),
    git: featuredCommands.git.slice(0, 3).map((c) => ({ item: findCmd(c.id) })).filter((r) => r.item),
  }
}

// 标题命中优先：Fuse 的分数只看整体相似度，短查询容易让正文里偶发的字母组合排到前面。
// 这里对每组结果做一次稳定重排：标题包含查询词 > 标签命中 > 其余，再按 Fuse 分数升序。
function rankHits(hits, q) {
  const ql = q.toLowerCase()
  const weight = (r) => {
    const title = String(r.item.title || '').toLowerCase()
    const tags = (r.item.tags || []).map((t) => String(t).toLowerCase())
    if (title === ql) return 0
    if (title.includes(ql)) return 1
    if (tags.some((t) => t.includes(ql))) return 2
    return 3
  }
  return [...hits].sort((a, b) => weight(a) - weight(b) || (a.score ?? 0) - (b.score ?? 0))
}

const results = computed(() => {
  const q = query.value.trim()
  if (!q) return fallback()
  ensureFuse()
  const cmdHits = rankHits(cmdFuse.search(q, { limit: 10 }), q)
  return {
    annotations: rankHits(annFuse.search(q, { limit: 8 }), q),
    knowledge: rankHits(knFuse.search(q, { limit: 5 }), q),
    topics: rankHits(topicFuse.search(q, { limit: 6 }), q),
    sql: rankHits(sqlFuse.search(q, { limit: 8 }), q),
    methods: rankHits(methodFuse.search(q, { limit: 8 }), q),
    linux: cmdHits.filter((r) => r.item.tool === 'linux').slice(0, 5),
    git: cmdHits.filter((r) => r.item.tool === 'git').slice(0, 5),
  }
})

const flatResults = computed(() => [
  ...results.value.annotations.map((r) => r.item),
  ...results.value.knowledge.map((r) => r.item),
  ...results.value.topics.map((r) => r.item),
  ...results.value.sql.map((r) => r.item),
  ...results.value.methods.map((r) => r.item),
  ...results.value.linux.map((r) => r.item),
  ...results.value.git.map((r) => r.item),
])

function openSearch() {
  open.value = true
}
function closeSearch() {
  open.value = false
  query.value = ''
}

export function useSearch() {
  return { open, query, results, flatResults, openSearch, closeSearch }
}