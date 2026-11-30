/**
 * 实战专题分块：按两条线组织，不再把所有分块平铺混排。
 *
 * - 工程实战（practice）：开发规范 / 企业分层 / Maven 坐标 / 完整项目实例
 * - 求职面试（career）：面试高频题
 *
 * 约束：每个分块数据文件分开、入口分开、搜索分组分开，任何时候都不做跨块合并展示。
 */
const FILES = import.meta.glob('./topics-*.json', { eager: true })

export const TOPIC_GROUPS = [
  {
    id: 'practice',
    label: '工程实战',
    short: '工程线',
    desc: '规范怎么定、每层怎么写、依赖怎么引、一个完整项目怎么搭起来——从约定到上线的同一条线。',
  },
  {
    id: 'career',
    label: '求职面试',
    short: '面试',
    desc: '面试高频题：一句话结论、展开讲、追问怎么接，单独收口，不跟工程内容混排。',
  },
]

export const TOPICS = [
  {
    id: 'conventions',
    group: 'practice',
    label: 'Spring Boot 开发规范',
    short: '规范',
    icon: '规',
    color: '#2f855a',
    desc: '包结构、注入、配置、接口、异常、事务、日志、测试、依赖，十条团队级约定与落地检查清单。',
    entry: '团队协作先对齐这十条',
  },
  {
    id: 'layers',
    group: 'practice',
    label: '现代企业分层写法',
    short: '分层',
    icon: '层',
    color: '#2b6cb0',
    desc: 'Controller / Service / Repository / DTO 各层职责、代码骨架与边界，讲清依赖方向和事务边界。',
    entry: '每层只做自己该做的事',
  },
  {
    id: 'coordinates',
    group: 'practice',
    label: '常用 Maven 坐标用法',
    short: '坐标',
    icon: '依',
    color: '#805ad5',
    desc: 'Web、数据、安全、测试、监控、工具六组常用依赖：坐标、版本谁来管、配置怎么写、坑在哪。',
    entry: '坐标真实，版本不瞎写',
  },
  {
    id: 'project',
    group: 'practice',
    label: 'Spring Boot Web 项目实例',
    short: '实例',
    icon: '项',
    color: '#c05621',
    desc: '一个能直接跑起来的全栈完整项目：Spring Boot 后端 + Vue 3 前端 + JWT + Flyway + Docker Compose，任务看板含用户、任务、评论、附件。',
    entry: '一条命令跑起来',
  },
  {
    id: 'interview',
    group: 'career',
    label: '面试高频题（面经）',
    short: '面经',
    icon: '面',
    color: '#b7791f',
    desc: '自动配置、循环依赖、事务失效、AOP、优雅停机……常见面试题的一句话答案、展开讲和追问。',
    entry: '先答结论，再讲机制',
  },
]

const TOPIC_MAP = new Map(TOPICS.map((t) => [t.id, t]))

function normalize(item, topic) {
  return {
    ...item,
    topic: topic.id,
    topicLabel: topic.label,
    topicShort: topic.short,
    topicGroup: topic.group,
    color: topic.color,
    tags: item.tags || [],
    sources: item.sources || [],
    coordinates: item.coordinates || [],
  }
}

export const topics = Object.values(FILES)
  .flatMap((doc) => (Array.isArray(doc?.items) ? doc.items : []).map((it) => normalize(it, TOPIC_MAP.get(doc.topic) || TOPIC_MAP.conventions)))

const topicOrder = new Map(TOPICS.map((t, i) => [t.id, i]))
// 按 TOPICS 声明的顺序分块展示；同一块内保留 JSON 里的原始顺序（stable sort）
topics.sort((a, b) => topicOrder.get(a.topic) - topicOrder.get(b.topic))

export const topicCounts = new Map(TOPICS.map((t) => [t.id, topics.filter((x) => x.topic === t.id).length]))

export const topicStats = {
  total: topics.length,
  blocks: TOPICS.length,
  groups: TOPIC_GROUPS.length,
  byTopic: Object.fromEntries(topicCounts),
}

export function getTopic(id) {
  return TOPIC_MAP.get(String(id)) || null
}

export function getTopicArticles(topicId) {
  return topics.filter((t) => t.topic === topicId)
}

export function getTopicArticle(topicId, articleId) {
  return topics.find((t) => t.topic === topicId && t.id === articleId) || null
}

export function topicGroups() {
  return TOPIC_GROUPS.map((g) => {
    const list = TOPICS.filter((t) => t.group === g.id)
    return { ...g, list, count: list.reduce((n, t) => n + (topicCounts.get(t.id) || 0), 0) }
  })
}