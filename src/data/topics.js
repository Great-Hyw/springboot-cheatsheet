/**
 * 知识体系：按四条线组织，不再把所有分块平铺混排。
 *
 * - 工程实战（practice）：开发规范 / 项目结构 / 企业分层 / Maven 坐标 / 完整项目实例 / Docker 容器化
 * - Spring 全家桶（spring）：Core / Boot / MVC / Cloud / Security / Data，正文用 Markdown 承载
 * - Java 核心（java）：语言、集合、泛型、Stream、IO、并发、反射、JVM 的实战写法，正文用 Markdown 承载
 * - 求职面试（career）：Spring 面经 / Java 面经
 *
 * 约束：每个分块数据文件分开、入口分开、搜索分组分开，任何时候都不做跨块合并展示。
 */
import { mdTopicItems } from './topics-md'

const FILES = import.meta.glob('./topics-*.json', { eager: true })

export const TOPIC_GROUPS = [
  {
    id: 'practice',
    label: '工程实战',
    short: '工程线',
    desc: '规范怎么定、每层怎么写、依赖怎么引、一个完整项目怎么搭起来——从约定到上线的同一条线。',
  },
  {
    id: 'spring',
    label: 'Spring 全家桶',
    short: '全家桶',
    desc: '按框架模块串成体系：Core 讲容器与代理，Boot 讲约定与启动，MVC 讲请求链路，Cloud 讲分布式协作，Security 讲认证授权，Data 讲持久化与缓存。',
  },
  {
    id: 'java',
    label: 'Java 核心',
    short: 'Java',
    desc: '按语言要素串起来：类型与字符串、集合、泛型、Stream、异常、时间与金额、IO/NIO、并发、反射、JVM、新特性——只讲怎么写、怎么选、怎么配、怎么躲坑。',
  },
  {
    id: 'career',
    label: '求职面试',
    short: '面试',
    desc: '两条面试线分开：Spring 面经讲框架机制，Java 面经讲 Java SE 语言与运行时，各自收口，不跟工程内容混排。',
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
    id: 'structure',
    group: 'practice',
    label: 'Spring 项目结构',
    short: '结构',
    icon: '树',
    color: '#0f766e',
    desc: '目录树怎么摆、每个包放什么：根包与扫描范围、controller/service/repository 的分工、DTO 与 Entity 怎么分家、config/exception/util 横切包、按功能还是按层分包、多模块工程的依赖方向。',
    entry: '一个类到底该放哪个包',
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
    id: 'docker',
    group: 'practice',
    label: 'Docker 容器化',
    short: '容器',
    icon: '鲸',
    color: '#1d63ed',
    desc: '镜像、容器、仓库的关系，Dockerfile 与多阶段构建，网络与数据持久化，Compose 编排，资源限制、安全、仓库与 CI，以及 Spring Boot 应用容器化与排障。',
    entry: '从镜像到 compose up',
  },
  {
    id: 'spring-core',
    group: 'spring',
    label: 'Spring Core',
    short: 'Core',
    icon: '核',
    color: '#6b46c1',
    desc: 'IoC/DI、Bean 生命周期、AOP 代理、循环依赖、事务机制——容器到底帮你做了什么，边界又在哪里。',
    entry: '容器与代理',
  },
  {
    id: 'spring-boot',
    group: 'spring',
    label: 'Spring Boot',
    short: 'Boot',
    icon: 'B',
    color: '#2f855a',
    desc: '自动配置、Starter、配置绑定、启动流程、Actuator——约定优于配置背后到底发生了什么。',
    entry: '约定优于配置',
  },
  {
    id: 'spring-mvc',
    group: 'spring',
    label: 'Spring MVC',
    short: 'MVC',
    icon: 'M',
    color: '#2b6cb0',
    desc: 'DispatcherServlet 请求链路、参数绑定、异常处理、Interceptor 与 Filter、参数校验，一次请求的完整旅程。',
    entry: '一次请求的旅程',
  },
  {
    id: 'spring-cloud',
    group: 'spring',
    label: 'Spring Cloud',
    short: 'Cloud',
    icon: '云',
    color: '#0d9488',
    desc: '注册发现、配置中心、OpenFeign、Gateway、熔断限流、分布式事务——多个服务怎么协作。',
    entry: '分布式协作',
  },
  {
    id: 'spring-security',
    group: 'spring',
    label: 'Spring Security',
    short: 'Security',
    icon: '安',
    color: '#b7791f',
    desc: '过滤器链、认证与授权、JWT、OAuth2/OIDC——请求进门之后先经过谁、凭什么放行。',
    entry: '认证授权链路',
  },
  {
    id: 'spring-data',
    group: 'spring',
    label: 'Spring Data',
    short: 'Data',
    icon: '数',
    color: '#c05621',
    desc: 'JPA、MyBatis、事务传播、Redis、Spring Cache——数据从内存到数据库再到缓存怎么走。',
    entry: '持久化与缓存',
  },
  {
    id: 'java-core',
    group: 'java',
    label: 'Java 核心',
    short: 'Java',
    icon: '咖',
    color: '#0e7490',
    desc: '类型与字符串、集合、泛型、Stream、异常、时间与金额、IO/NIO、并发、反射、JVM、Java 8–21 新特性及密码学：每篇按关键点清单 + 带注释示例讲清怎么写、怎么选、怎么躲坑。',
    entry: 'API 怎么选、坑怎么躲',
  },
  {
    id: 'interview',
    group: 'career',
    label: '面试高频题（Spring 面经）',
    short: '面经',
    icon: '面',
    color: '#b7791f',
    desc: '自动配置、循环依赖、事务失效、AOP、优雅停机……Spring 体系常见面试题的一句话答案、展开讲和追问。',
    entry: '先答结论，再讲机制',
  },
  {
    id: 'java',
    group: 'career',
    label: 'Java 面经（Java SE）',
    short: 'Java',
    icon: 'J',
    color: '#2c7a7b',
    desc: '重载重写、equals/hashCode、字符串常量池、泛型擦除、HashMap、线程池、synchronized、ThreadLocal、JVM 内存与 GC——Java SE 核心题的答案与追问。',
    entry: '先讲规范，再讲实现',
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
    // 关联知识（frontmatter / JSON 里的 related），由 resolveRelated 解析成卡片
    related: Array.isArray(item.related) ? item.related : [],
  }
}

const jsonTopics = Object.values(FILES).flatMap((doc) =>
  (Array.isArray(doc?.items) ? doc.items : []).map((it) => normalize(it, TOPIC_MAP.get(doc.topic) || TOPIC_MAP.conventions)),
)

// Markdown 内容（src/content/<topic>/<id>.md）与 JSON 内容合并成同一份列表：
// 详情渲染、搜索、统计、上下篇都走同一条链路，前端不再区分来源。
const mdTopics = mdTopicItems
  .filter((it) => TOPIC_MAP.has(it.topic))
  .map((it) => normalize(it, TOPIC_MAP.get(it.topic)))

export const topics = [...jsonTopics, ...mdTopics]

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

/**
 * 解析 related 引用（`topicId/articleId`，也支持 `knowledge/knowledgeId`）为可渲染的卡片数据。
 * 解析不到的引用直接丢弃；self 用来排除自己。渲染层只消费这个结果。
 */
export function resolveRelated(refs = [], self = null) {
  const list = []
  const seen = new Set()
  for (const raw of Array.isArray(refs) ? refs : []) {
    const ref = String(raw || '').trim()
    if (!ref || seen.has(ref)) continue
    seen.add(ref)
    const slash = ref.indexOf('/')
    if (slash <= 0) continue
    const topicId = ref.slice(0, slash)
    const articleId = ref.slice(slash + 1)
    if (!articleId) continue
    if (self && topicId === self.topic && articleId === self.id) continue
    if (topicId === 'knowledge') {
      list.push({
        key: ref,
        kind: 'knowledge',
        to: `/knowledge/${articleId}`,
        title: `知识库 · ${articleId}`,
        label: '知识库',
        short: '知识',
        group: 'knowledge',
        color: '#2f855a',
        summary: '',
      })
      continue
    }
    const topic = TOPIC_MAP.get(topicId)
    const article = topics.find((t) => t.topic === topicId && t.id === articleId)
    if (!topic || !article) continue
    list.push({
      key: ref,
      kind: 'topic',
      to: `/topics/${topicId}/${articleId}`,
      title: article.title,
      summary: article.summary || '',
      label: topic.label,
      short: topic.short,
      group: topic.group,
      color: topic.color,
      level: article.level,
      readingMinutes: article.readingMinutes,
    })
  }
  return list
}

export function topicGroups() {
  return TOPIC_GROUPS.map((g) => {
    const list = TOPICS.filter((t) => t.group === g.id)
    return { ...g, list, count: list.reduce((n, t) => n + (topicCounts.get(t.id) || 0), 0) }
  })
}