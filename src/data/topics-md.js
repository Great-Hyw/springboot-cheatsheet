/**
 * Markdown 内容源：src/content/<topic>/<id>.md。
 *
 * 约定见 docs/SPRING-MD-SPEC.md：frontmatter（id/topic/title/level/readingMinutes/
 * summary/tags/sources）+ 4 个固定二级小节。这里只负责把 md 读成和 topics-*.json
 * 相同的 item 结构，渲染、搜索、统计全部复用既有专题链路。
 */
const FILES = import.meta.glob('../content/*/*.md', { query: '?raw', import: 'default', eager: true })

function stripQuotes(value) {
  return String(value).trim().replace(/^['"]|['"]$/g, '')
}

/** 极简 frontmatter 解析：标量、内联数组、`- ` 列表。 */
function parseFrontmatter(raw) {
  const matched = String(raw).match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/)
  if (!matched) return { data: {}, body: String(raw) }

  const data = {}
  let key = ''
  for (const line of matched[1].split(/\r?\n/)) {
    if (!line.trim()) continue
    const listItem = line.match(/^\s+-\s+(.*)$/)
    if (listItem && key) {
      if (!Array.isArray(data[key])) data[key] = []
      data[key].push(stripQuotes(listItem[1]))
      continue
    }
    const pair = line.match(/^([A-Za-z][\w-]*):\s*(.*)$/)
    if (!pair) continue
    key = pair[1]
    const value = pair[2].trim()
    if (!value) {
      data[key] = []
    } else if (value.startsWith('[') && value.endsWith(']')) {
      data[key] = value
        .slice(1, -1)
        .split(',')
        .map((x) => stripQuotes(x))
        .filter(Boolean)
    } else {
      data[key] = stripQuotes(value)
    }
  }
  return { data, body: String(raw).slice(matched[0].length) }
}

/** 把 source URL 变成可读的链接文字。 */
export function sourceLabel(url) {
  try {
    const u = new URL(url)
    const last = decodeURIComponent(u.pathname.split('/').filter(Boolean).pop() || '')
    const slug = last.replace(/\.(html?|jsp)$/i, '').replace(/[-_]+/g, ' ').trim()
    if (slug && slug.length <= 48) return `${slug} · ${u.hostname}`
  } catch {
    /* 非法 URL 交给校验脚本处理 */
  }
  return url
}

function toItem(path, raw) {
  const { data, body } = parseFrontmatter(raw)
  const segments = path.split('/').filter(Boolean)
  const file = segments.pop() || ''
  const dir = segments.pop() || ''
  const sources = (Array.isArray(data.sources) ? data.sources : [])
    .filter(Boolean)
    .map((s) => (typeof s === 'string' ? { url: s, label: sourceLabel(s) } : s))

  return {
    id: String(data.id || file.replace(/\.md$/i, '')),
    topic: String(data.topic || dir),
    title: String(data.title || ''),
    level: data.level === '进阶' ? '进阶' : '入门',
    readingMinutes: Number(data.readingMinutes) || 6,
    summary: String(data.summary || ''),
    tags: Array.isArray(data.tags) ? data.tags : [],
    // 关联知识：frontmatter 里写 related: [spring-core/spring-ioc-di, project/project-auth]
    // 由 topics.js 的 resolveRelated 统一解析成可跳转的卡片。
    related: Array.isArray(data.related) ? data.related.map((x) => String(x).trim()).filter(Boolean) : [],
    sources,
    content: body.trim(),
  }
}

export const mdTopicItems = Object.entries(FILES).map(([path, raw]) => toItem(path, raw))

export const mdTopicCounts = mdTopicItems.reduce((map, item) => {
  map.set(item.topic, (map.get(item.topic) || 0) + 1)
  return map
}, new Map())