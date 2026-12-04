/**
 * 顶部导航 / 侧边栏的五组导航数据（owner：UI-A）。
 *
 * 分组顺序固定为：Spring 体系 → Java 核心 → 工程实战 → 求职面试 → 速查。
 * 链接全部从 data/topics.js 与数据聚合层派生，篇数一律动态计算（内容增删后导航自动跟随），
 * 这里只维护展示用的短文案，不写死任何篇数。
 */
import { computed } from 'vue'
import { stats } from '../data'
import { commandStats } from '../data/commands'
import { methodsStats } from '../data/methods'
import { sqlStats } from '../data/sql'
import { TOPICS, topicCounts, topicStats } from '../data/topics'
import { useFavorites } from './useFavorites'

// 导航 / 侧栏里用的短名：专题的正式标题太长，下拉面板放不下；篇数与链接仍取自数据。
const PRACTICE_LABELS = {
  conventions: '开发规范',
  structure: '项目结构',
  layers: '企业分层',
  coordinates: 'Maven 坐标',
  project: '项目实例',
  docker: 'Docker 容器',
}
const CAREER_LABELS = {
  interview: 'Spring 面经',
  java: 'Java 面经',
}
// Java 核心线目前只有一个专题，短名直接用专题 label 即可；这里留一个映射位方便后续扩分块。
const JAVA_LABELS = {
  'java-core': 'Java 核心',
}

// 顶部「速查」分组与侧栏「速查工具」段覆盖的路由前缀
const UTILITY_PREFIXES = ['/annotations', '/sql', '/methods', '/commands', '/favorites']
// topics 专题所属 group → 顶部导航分组 id（两者一一对应）
const TOPIC_GROUP_TO_NAV = { spring: 'spring', java: 'java', practice: 'practice', career: 'career' }

const countOf = (id) => topicCounts.get(id) || 0
const sumCount = (list) => list.reduce((n, item) => n + (item.count || 0), 0)

/** 把某个 group 下的专题转成导航链接（篇数/配色都来自专题数据）。 */
function topicLinks(groupId, labelMap = {}) {
  return TOPICS.filter((t) => t.group === groupId).map((t) => ({
    id: t.id,
    label: labelMap[t.id] || t.label,
    short: t.short,
    desc: t.entry || '',
    to: `/topics/${t.id}`,
    count: countOf(t.id),
    color: t.color,
    // 项目实例是本次改版新增生命周期的入口，在下拉里额外标注（篇数仍是动态的）
    note: t.id === 'project' ? '含 Spring 生命周期' : '',
    match: 'prefix',
  }))
}

/** 速查工具的链接：条数来自各自的统计数据，收藏数取自本地收藏。 */
function utilityLinks(favoriteTotal) {
  const links = [
    {
      id: 'annotations',
      label: '注解速查',
      desc: '常用注解与属性对照',
      to: '/annotations',
      count: stats.annotations,
      color: 'var(--type-utility)',
      note: '',
    },
    {
      id: 'sql',
      label: 'SQL 速查',
      desc: 'MySQL 8 常用语句',
      to: '/sql',
      count: sqlStats.total,
      color: 'var(--type-utility)',
      note: '',
    },
  ]
  if (methodsStats.total) {
    links.push({
      id: 'methods',
      label: '常用 API',
      desc: 'JDK 常用类与方法',
      to: '/methods',
      count: methodsStats.total,
      color: 'var(--type-utility)',
      note: '',
    })
  }
  links.push(
    {
      id: 'commands',
      label: '命令速查',
      desc: 'Linux、Git 与 cURL 命令',
      to: '/commands',
      count: commandStats.total,
      color: 'var(--type-utility)',
      note: '',
    },
    {
      id: 'curl',
      label: 'cURL 速查',
      desc: 'HTTP 请求与调试命令',
      to: '/commands/curl',
      count: commandStats.byTool?.curl || 0,
      color: 'var(--type-utility)',
      note: '',
    },
    {
      id: 'favorites',
      label: '我的收藏',
      desc: '收藏的注解与知识库文章',
      to: '/favorites',
      count: favoriteTotal,
      color: 'var(--type-utility)',
      note: '',
    },
  )
  return links.map((link) => ({ ...link, match: 'prefix' }))
}

/** 由数据装配出导航模型（顶部 5 组 + 侧栏 5 段 + 侧栏底部入口）。 */
function buildNavModel(favoriteTotal) {
  const spring = topicLinks('spring')
  const java = topicLinks('java', JAVA_LABELS)
  const practice = topicLinks('practice', PRACTICE_LABELS)
  const career = topicLinks('career', CAREER_LABELS)
  const utility = utilityLinks(favoriteTotal)

  const navGroups = [
    {
      id: 'spring',
      label: 'Spring 体系',
      type: 'spring',
      panel: 'spring',
      count: sumCount(spring),
      entries: [
        {
          id: 'map',
          label: '知识地图',
          desc: `${topicStats.blocks} 个模块总览`,
          to: '/topics',
          count: topicStats.total,
          match: 'exact',
        },
        {
          id: 'knowledge',
          label: '知识库',
          desc: '独立长文与原理笔记',
          to: '/knowledge',
          count: stats.knowledge,
          match: 'prefix',
        },
      ],
      modules: spring,
      // 学习路径直接复用 6 个模块的定位语，顺序即 Core → Boot → MVC → Cloud → Security → Data
      steps: spring.map((m, i) => ({ no: String(i + 1).padStart(2, '0'), label: m.desc, to: m.to })),
    },
    {
      id: 'java',
      label: 'Java 核心',
      type: 'java',
      panel: 'list',
      count: sumCount(java),
      links: java,
    },
    {
      id: 'practice',
      label: '工程实战',
      type: 'practice',
      panel: 'list',
      count: sumCount(practice),
      links: practice,
    },
    {
      id: 'career',
      label: '求职面试',
      type: 'career',
      panel: 'list',
      count: sumCount(career),
      links: career,
    },
    {
      id: 'utility',
      label: '速查',
      type: 'utility',
      panel: 'list',
      count: 0,
      links: utility,
    },
  ]

  const sidebarSections = [
    {
      id: 'spring',
      label: 'Spring 知识体系',
      type: 'spring',
      alwaysOpen: true,
      count: sumCount(spring),
      links: [
        { id: 'map', label: '知识地图', to: '/topics', count: topicStats.total, match: 'exact', meta: true },
        { id: 'knowledge', label: '知识库', to: '/knowledge', count: stats.knowledge, match: 'prefix', meta: true },
        ...spring.map((m) => ({ ...m, note: '', meta: false })),
      ],
    },
    {
      id: 'java',
      label: 'Java 核心',
      type: 'java',
      count: sumCount(java),
      links: java.map((l) => ({ ...l, note: '' })),
    },
    {
      id: 'practice',
      label: '工程实战',
      type: 'practice',
      count: sumCount(practice),
      links: practice.map((l) => ({ ...l, note: '' })),
    },
    {
      id: 'career',
      label: '求职面试',
      type: 'career',
      count: sumCount(career),
      links: career,
    },
    {
      id: 'utility',
      label: '速查工具',
      type: 'utility',
      count: 0,
      // 收藏单独放侧栏底部，cURL 保留独立入口便于快速定位。
      links: utility.filter((l) => ['annotations', 'sql', 'methods', 'commands', 'curl'].includes(l.id)),
    },
  ]

  const sidebarFooter = [
    { id: 'home', label: '首页', to: '/', match: 'exact' },
    { id: 'favorites', label: '我的收藏', to: '/favorites', count: favoriteTotal, match: 'prefix' },
    { id: 'about', label: '关于与内容核查', to: '/about', match: 'prefix' },
  ]

  return { navGroups, sidebarSections, sidebarFooter }
}

export function useNavGroups() {
  const { total: favoriteTotal } = useFavorites()
  const model = computed(() => buildNavModel(favoriteTotal.value))
  return {
    navGroups: computed(() => model.value.navGroups),
    sidebarSections: computed(() => model.value.sidebarSections),
    sidebarFooter: computed(() => model.value.sidebarFooter),
  }
}

/** 链接是否对应当前路由：exact 用于「知识地图 / 首页」这类总览入口，其余按前缀命中。 */
export function isLinkActive(link, path) {
  if (!link || !link.to) return false
  const to = String(link.to)
  if (link.match === 'exact') return path === to
  if (link.id === 'commands' && path.startsWith('/commands/curl')) return false
  if (path === to) return true
  return path.startsWith(to.endsWith('/') ? to : `${to}/`)
}

/** 当前路由属于顶部哪个分组（用于分组按钮高亮）；首页/关于页不高亮分组。 */
export function navGroupForPath(path = '') {
  if (!path || path === '/') return ''
  if (path.startsWith('/knowledge')) return 'spring'
  if (path.startsWith('/topics')) {
    const topicId = path.split('/')[2] || ''
    if (!topicId) return 'spring'
    const topic = TOPICS.find((t) => t.id === topicId)
    return topic ? TOPIC_GROUP_TO_NAV[topic.group] || '' : ''
  }
  if (UTILITY_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`))) return 'utility'
  return ''
}