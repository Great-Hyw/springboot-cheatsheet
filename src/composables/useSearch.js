import { computed, ref } from 'vue'
import Fuse from 'fuse.js'
import { annotations, knowledge, getAnnotation } from '../data'
import { commands, featuredCommands, COMMAND_TOOLS } from '../data/commands'
import { topics } from '../data/topics'
import { featuredSql, sqlStatements } from '../data/sql'
import { featuredMethods, methods } from '../data/methods'

const open = ref(false)
const query = ref('')
const RECENT_KEY = 'springboot-cheatsheet:recent-searches'

function normalizeQuery(value) {
  return String(value ?? '').trim().replace(/\s+/g, ' ').slice(0, 100)
}

function readRecentQueries() {
  try {
    const stored = JSON.parse(globalThis.localStorage?.getItem(RECENT_KEY) || '[]')
    if (!Array.isArray(stored)) return []
    const unique = new Set()
    return stored.filter((value) => {
      if (typeof value !== 'string') return false
      const normalized = normalizeQuery(value)
      const key = normalized.toLowerCase()
      if (!normalized || unique.has(key)) return false
      unique.add(key)
      return true
    }).map(normalizeQuery).slice(0, 5)
  } catch {
    return [] // SSR, private browsing, disabled storage, or malformed JSON
  }
}

export const recentQueries = ref(readRecentQueries())

function persistRecentQueries() {
  try {
    globalThis.localStorage?.setItem(RECENT_KEY, JSON.stringify(recentQueries.value))
  } catch {
    // Browsers can deny storage even when localStorage exists.
  }
}

export function addRecentQuery(value) {
  const normalized = normalizeQuery(value)
  if (!normalized) return
  recentQueries.value = [normalized, ...recentQueries.value.filter((item) => item.toLowerCase() !== normalized.toLowerCase())].slice(0, 5)
  persistRecentQueries()
}

export function clearRecentQueries() {
  recentQueries.value = []
  persistRecentQueries()
}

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
  text: '', // Long article bodies create incidental matches and huge Fuse indices.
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
  text: t.topicLabel || '',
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
  threshold: 0.3,
  minMatchCharLength: 1,
  keys: [
    { name: 'title', weight: 5 },
    { name: 'tags', weight: 3 },
    { name: 'subtitle', weight: 1.5 },
    { name: 'text', weight: 0.5 },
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
    curl: featuredCommands.curl.slice(0, 3).map((c) => ({ item: findCmd(c.id) })).filter((r) => r.item),
  }
}

// Split on whitespace and between Han/Latin runs, so e.g. "Spring事务" means Spring AND 事务.
// Keep Java names and dotted package names together; prevent punctuation-only input from indexing everything.
function queryTerms(q) {
  return [...new Set((q.match(/[@#]?[\p{Script=Han}]+|[@#]?[A-Za-z][A-Za-z0-9_.-]*|[0-9]+/gu) || [])
    .map((term) => term.toLowerCase()))].slice(0, 8)
}

function rankHits(hits, q, terms) {
  const exact = q.toLowerCase()
  const weight = ({ item }) => {
    const title = String(item.title || '').toLowerCase()
    const tags = (item.tags || []).map((tag) => String(tag).toLowerCase())
    if (title === exact || title.replace(/^@/, '') === exact.replace(/^@/, '')) return 0
    if (title.includes(exact)) return 1
    if (terms.every((term) => title.includes(term))) return 2
    if (tags.some((tag) => tag.includes(exact))) return 3
    if (terms.every((term) => [title, ...tags].some((field) => field.includes(term)))) return 4
    return 5
  }
  return [...hits].sort((a, b) => weight(a) - weight(b) || (a.score ?? 0) - (b.score ?? 0))
}

function searchHits(fuse, items, q, terms, limit) {
  if (!terms.length) return []
  // Fuse treats "foo bar" as one approximate phrase. With multiple terms,
  // require literal AND across fields and let Fuse order the matching candidates.
  const hits = fuse.search(terms[0])
  const matches = hits.filter(({ item }) => {
    const fields = [item.title, item.subtitle, ...(item.tags || []), item.text, item.id]
      .map((field) => String(field || '').toLowerCase())
    return terms.every((term) => fields.some((field) => field.includes(term)))
  })
  // Include literal hits omitted by Fuse's fuzzy threshold (e.g. an exact
  // package name in a lower-weight field), while still enforcing AND.
  const seen = new Set(hits.map((hit) => hit.refIndex))
  for (let index = 0; index < items.length; index++) {
    if (seen.has(index)) continue
    const item = items[index]
    const fields = [item.title, item.subtitle, ...(item.tags || []), item.text, item.id]
      .map((field) => String(field || '').toLowerCase())
    if (terms.every((term) => fields.some((field) => field.includes(term)))) {
      matches.push({ item, refIndex: index, score: 1 })
    }
  }
  return rankHits(matches, q, terms).slice(0, limit)
}

const results = computed(() => {
  const q = normalizeQuery(query.value)
  if (!q) return fallback()
  const terms = queryTerms(q)
  if (!terms.length) return { annotations: [], knowledge: [], topics: [], sql: [], methods: [], linux: [], git: [], curl: [] }
  ensureFuse()
  const cmdHits = searchHits(cmdFuse, cmdIndex, q, terms, cmdIndex.length)
  return {
    annotations: searchHits(annFuse, annIndex, q, terms, 5),
    knowledge: searchHits(knFuse, knIndex, q, terms, 3),
    topics: searchHits(topicFuse, topicIndex, q, terms, 4),
    sql: searchHits(sqlFuse, sqlIndex, q, terms, 5),
    methods: searchHits(methodFuse, methodIndex, q, terms, 5),
    linux: cmdHits.filter((r) => r.item.tool === 'linux').slice(0, 3),
    git: cmdHits.filter((r) => r.item.tool === 'git').slice(0, 3),
    curl: cmdHits.filter((r) => r.item.tool === 'curl').slice(0, 3),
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
  ...results.value.curl.map((r) => r.item),
])

function openSearch() {
  open.value = true
}
function closeSearch() {
  open.value = false
  query.value = ''
}

export function useSearch() {
  return { open, query, results, flatResults, openSearch, closeSearch, recentQueries, addRecentQuery, clearRecentQueries }
}