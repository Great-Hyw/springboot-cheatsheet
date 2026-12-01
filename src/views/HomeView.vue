<script setup>
/**
 * 首页 v4：7 个视觉层级完全不同的区块（DESIGN-V4 §5）。
 * Z1 Hero 分栏 / Z2 Spring 知识主线 / Z3 Java 核心 / Z4 工程实战 / Z5 面试冲刺 /
 * Z6 速查工具 / Z7 信任条。
 * 所有篇数一律从 topics.js 的数据动态计算，禁止在模板里写死数字。
 */
import { computed } from 'vue'
import { stats } from '../data'
import { commandStats } from '../data/commands'
import { TOPICS, getTopicArticles, topicCounts, topicStats } from '../data/topics'
import { methodsStats } from '../data/methods'
import { sqlStats } from '../data/sql'

// 小地图里每个模块的一字中文定位（只做视觉标签，不是计数）
const SPRING_CN = {
  'spring-core': '容器',
  'spring-boot': '启动',
  'spring-mvc': '请求',
  'spring-cloud': '协作',
  'spring-security': '安全',
  'spring-data': '数据',
}

const countOf = (id) => topicCounts.get(id) || 0

/** Z1 右侧 + Z2：Spring 六模块，顺序沿用 TOPICS 里的声明顺序 */
const springModules = computed(() =>
  TOPICS.filter((t) => t.group === 'spring').map((t, i) => ({
    ...t,
    order: String(i + 1).padStart(2, '0'),
    cn: SPRING_CN[t.id] || t.short,
    count: countOf(t.id),
    preview: getTopicArticles(t.id).slice(0, 2),
  })),
)
const springTotal = computed(() => springModules.value.reduce((n, m) => n + m.count, 0))

/** Z3 Java 核心：按阅读顺序排 11 篇文章（md 的 glob 顺序是文件名序，这里显式排阅读序） */
const JAVA_ORDER = [
  'java-basics',
  'java-collections',
  'java-generics',
  'java-stream',
  'java-exception',
  'java-datetime',
  'java-io-nio',
  'java-concurrency',
  'java-reflection',
  'java-jvm',
  'java-new-features',
]
const javaArticles = computed(() => {
  const list = getTopicArticles('java-core')
  const order = new Map(JAVA_ORDER.map((id, i) => [id, i]))
  return list
    .slice()
    .sort((a, b) => (order.get(a.id) ?? 99) - (order.get(b.id) ?? 99))
    .map((a, i) => ({ ...a, order: String(i + 1).padStart(2, '0') }))
})
const javaTopic = computed(() => TOPICS.find((t) => t.id === 'java-core') || null)
const javaTotal = computed(() => countOf('java-core'))

/** Z4 工程实战 01–06：规范 → 项目结构 → 分层 → 依赖 → 项目实例 → Docker 容器化，项目实例同时在下方的 spotlight 里展开 */
const practiceTopics = computed(() => TOPICS.filter((t) => t.group === 'practice'))
const practiceSteps = computed(() =>
  practiceTopics.value.map((t, i) => ({
    ...t,
    order: String(i + 1).padStart(2, '0'),
    count: countOf(t.id),
  })),
)
const projectCount = computed(() => countOf('project'))
// 项目 spotlight 直达生命周期篇（内容同学负责该篇，存在时用真实标题）
const lifecycle = computed(
  () => getTopicArticles('project').find((a) => a.id === 'project-lifecycle') || null,
)

/** Z5 面试：两条线紧凑两列 */
const careerRows = computed(() =>
  TOPICS.filter((t) => t.group === 'career').map((t) => ({
    ...t,
    count: countOf(t.id),
    articles: getTopicArticles(t.id).slice(0, 2),
  })),
)
const careerTotal = computed(() => careerRows.value.reduce((n, r) => n + r.count, 0))

/** Z6 速查工具：条数全部动态 */
const utilities = computed(() => [
  { to: '/annotations', icon: '注', title: '注解速查', count: stats.annotations, unit: '条', desc: '解决什么问题、什么时候用' },
  { to: '/sql', icon: 'SQ', title: 'SQL 速查', count: sqlStats.total, unit: '条', desc: '按场景查增删改查' },
  { to: '/methods', icon: 'API', title: '常用 API', count: methodsStats.total, unit: '组', desc: '天天要 import 的签名' },
  { to: '/commands', icon: '命', title: '命令速查', count: commandStats.total, unit: '条', desc: 'Linux 与 Git 两本小抄' },
])

/** Z1 左侧动态统计 */
const heroStats = computed(() => [
  { num: springTotal.value, label: '篇 Spring 原理' },
  { num: projectCount.value, label: '篇项目实战' },
  { num: topicStats.total, label: '篇专题文章' },
  { num: stats.knowledge, label: '篇知识库' },
])
</script>

<template>
  <div class="main-inner main-inner--wide">
    <!-- ============ Z1 Hero：左侧定位 + 右侧 Spring 六模块小地图 ============ -->
    <section class="home-hero v4-zone" aria-labelledby="home-title">
      <div class="home-hero__left">
        <span class="eyebrow">Spring Boot 3.5 · 有顺序的速查手册</span>
        <h1 id="home-title" class="home-title">
          先学主线，<br />再按需要<em>查细节</em>。
        </h1>
        <p class="home-lead">
          Spring 不是六块互不相干的知识：容器 → 自动配置 → Web → 微服务 → 安全 → 数据，有明确的依赖顺序。先把这条主线走通，再拿工程实战的项目串起来，最后用面试题和速查表补齐边角。
        </p>
        <div class="home-cta">
          <RouterLink class="btn btn-primary" to="/topics">从 Spring 知识主线开始 →</RouterLink>
          <RouterLink class="btn" to="/topics/project">看完整项目实例</RouterLink>
        </div>
        <dl class="home-stats">
          <div v-for="s in heroStats" :key="s.label" class="home-stat">
            <dt class="home-stat__num">{{ s.num }}</dt>
            <dd class="home-stat__label">{{ s.label }}</dd>
          </div>
        </dl>
      </div>

      <div class="home-hero__right">
        <div class="smap">
          <div class="smap__head">
            <span class="smap__title">Spring 六模块 · 学习顺序</span>
            <span class="smap__note">{{ springModules.length }} 个模块 · {{ springTotal }} 篇</span>
          </div>
          <div class="smap__list">
            <template v-for="(m, i) in springModules" :key="m.id">
              <RouterLink class="smap__node" :to="`/topics/${m.id}`">
                <span class="smap__step">{{ m.order }}</span>
                <span class="smap__name">{{ m.short }}<span class="smap__cn">{{ m.cn }}</span></span>
                <span class="smap__count">{{ m.count }} 篇</span>
              </RouterLink>
              <span v-if="i < springModules.length - 1" class="smap__arrow" aria-hidden="true">↓</span>
            </template>
          </div>
        </div>
      </div>
    </section>

    <!-- ============ Z2 Spring 知识主线：第一主区块，整列浅绿面板 ============ -->
    <section class="v4-zone v4-panel v4-panel--spring zone--spring type-spring" aria-labelledby="zone-spring-title">
      <header class="zone-head">
        <span class="zone-eyebrow">主线 · 按依赖顺序</span>
        <h2 id="zone-spring-title" class="zone-title">Spring 知识主线</h2>
        <p class="zone-desc">
          容器 → 自动配置 → Web → 微服务 → 安全 → 数据。每个模块先讲机制，再落配置与边界；模块之间用「关联知识」互链，但不合并。
        </p>
        <RouterLink class="zone-more" to="/topics">查看全部专题 →</RouterLink>
      </header>

      <div class="spring-grid">
        <RouterLink
          v-for="m in springModules"
          :key="m.id"
          class="spring-card"
          :to="`/topics/${m.id}`"
          :aria-label="`${m.label}：${m.count} 篇，进入模块`"
        >
          <div class="spring-card__top">
            <span class="spring-card__icon" aria-hidden="true">{{ m.icon }}</span>
            <div class="spring-card__heading">
              <h3 class="spring-card__title">{{ m.label }}</h3>
              <span class="spring-card__order">第 {{ m.order }} 站 · {{ m.cn }}</span>
            </div>
            <span class="spring-card__count">{{ m.count }} 篇</span>
          </div>
          <p class="spring-card__desc">{{ m.desc }}</p>
          <ul class="spring-card__preview">
            <li v-for="a in m.preview" :key="a.id" class="spring-card__article">{{ a.title }}</li>
          </ul>
          <span class="spring-card__foot">进入模块 →</span>
        </RouterLink>
      </div>

      <div class="spring-start">
        <p><strong>不知道从哪开始？</strong>先看 Core 把容器讲透，再按小地图顺序往后走。</p>
        <div class="spring-start__links">
          <RouterLink class="spring-start__link" to="/topics/spring-core">从 Spring Core 开始 →</RouterLink>
          <RouterLink class="spring-start__link spring-start__link--muted" to="/knowledge">概念串讲看知识库</RouterLink>
        </div>
      </div>
    </section>

    <!-- ============ Z3 Java 核心：11 篇文章 3 列小卡（青系） ============ -->
    <section
      class="v4-zone v4-panel v4-panel--java zone--java type-java"
      aria-labelledby="zone-java-title"
    >
      <header class="zone-head">
        <span class="zone-eyebrow">Java 核心 · 语言与运行时</span>
        <h2 id="zone-java-title" class="zone-title">{{ javaTopic ? javaTopic.label : 'Java 核心' }}</h2>
        <p class="zone-desc">
          从类型与字符串、集合、泛型、Stream 讲起，一路到异常、时间金额、IO/NIO、并发、反射、JVM 与 8–21 新特性。每篇都是配置清单 + 带详细注释的示例，只讲「怎么写、怎么选、怎么配、怎么躲坑」；机制细节一句带过，需要深挖时链到 Java 面经。
        </p>
        <RouterLink class="zone-more" to="/topics/java-core">进入 Java 核心 →</RouterLink>
      </header>

      <div class="java-grid">
        <RouterLink
          v-for="a in javaArticles"
          :key="a.id"
          class="java-card"
          :to="`/topics/java-core/${a.id}`"
        >
          <span class="java-card__top">
            <span class="java-card__no">{{ a.order }}</span>
            <span class="java-card__level">{{ a.level }}</span>
          </span>
          <h3 class="java-card__title">{{ a.title }}</h3>
          <span class="java-card__summary">{{ a.summary }}</span>
        </RouterLink>
      </div>

      <div class="spring-start">
        <p><strong>{{ javaTotal }} 篇 Java 核心文章。</strong>按顺序读一遍，API 选型和参数配置先有谱，再回头看面经里的机制细节。</p>
        <div class="spring-start__links">
          <RouterLink class="spring-start__link" to="/topics/java-core/java-basics">从类型与字符串开始 →</RouterLink>
          <RouterLink class="spring-start__link spring-start__link--muted" to="/topics/java">Java 面经（机制细节）</RouterLink>
        </div>
      </div>
    </section>

    <!-- ============ Z4 工程实战：01–06 编号步骤 + 项目 spotlight 宽卡 ============ -->
    <section class="v4-zone zone--practice type-practice" aria-labelledby="zone-practice-title">
      <header class="zone-head">
        <span class="zone-eyebrow">工程实战 · 从约定到上线</span>
        <h2 id="zone-practice-title" class="zone-title">工程实战</h2>
        <p class="zone-desc">
          先定规范，再把目录与包分清楚，然后分层、引对依赖，落到一个能跑起来的完整项目，最后用 Docker 把应用打包上线。按 01 → 06 的顺序走一遍，比零散看十篇更有用。
        </p>
        <RouterLink class="zone-more" to="/topics/project">项目实例入口 →</RouterLink>
      </header>

      <div class="practice-steps practice-steps--six">
        <RouterLink
          v-for="s in practiceSteps"
          :key="s.id"
          class="practice-step"
          :class="{ 'practice-step--final': s.id === 'docker' }"
          :to="`/topics/${s.id}`"
        >
          <span class="practice-step__no" aria-hidden="true">{{ s.order }}</span>
          <h3 class="practice-step__title">{{ s.label }}</h3>
          <p class="practice-step__desc">{{ s.entry }}</p>
          <span class="practice-step__meta">{{ s.count }} 篇 · 进入 →</span>
        </RouterLink>
      </div>

      <div class="practice-spotlight">
        <div class="spotlight__main">
          <span class="spotlight__eyebrow">05 · 项目实例 · {{ projectCount }} 篇</span>
          <h3 class="spotlight__title">{{ projectTopic ? projectTopic.label : '完整项目实例' }}</h3>
          <p class="spotlight__desc">
            {{ projectTopic ? projectTopic.desc : '一个能直接跑起来的全栈完整项目。' }}
          </p>
          <ul class="spotlight__points">
            <li>启动 → Bean → 请求三层生命周期，全部落到 task-board 真实文件</li>
            <li>后端 + Vue 3 + JWT + Flyway + Docker Compose，一条命令跑起来</li>
            <li>每篇都带关键代码、验证命令与常见坑，不只是贴片段</li>
          </ul>
          <div class="spotlight__actions">
            <RouterLink class="btn btn-primary" to="/topics/project">进入项目实例 →</RouterLink>
            <RouterLink class="spotlight__lifecycle" to="/topics/project/project-lifecycle">
              {{ lifecycle ? lifecycle.title : 'Spring 生命周期全景' }} →
            </RouterLink>
          </div>
        </div>
        <div class="spotlight__aside">
          <span class="spotlight__big">{{ projectCount }}</span>
          <span class="spotlight__big-label">篇文章 · 含 Spring 生命周期专题</span>
          <span class="spotlight__badge">全栈 Task Board</span>
        </div>
      </div>
    </section>

    <!-- ============ Z5 面试冲刺：紧凑两列，紫色系、弱化 ============ -->
    <section class="v4-zone v4-zone--tight zone--career type-career" aria-labelledby="zone-career-title">
      <header class="zone-head zone-head--compact">
        <span class="zone-eyebrow">面试 · 先答结论再讲机制</span>
        <h2 id="zone-career-title" class="zone-title">面试冲刺</h2>
        <p class="zone-desc">{{ careerTotal }} 篇面试口径答案，只在一页里扫，不跟工程内容混排。</p>
        <RouterLink class="zone-more" to="/topics">全部面试题 →</RouterLink>
      </header>
      <div class="career-strip">
        <RouterLink v-for="c in careerRows" :key="c.id" class="career-item" :to="`/topics/${c.id}`">
          <span class="career-item__title">{{ c.label }}</span>
          <span class="career-item__desc">{{ c.entry }}</span>
          <span class="career-item__count">{{ c.count }} 篇</span>
          <span class="career-item__arrow" aria-hidden="true">→</span>
        </RouterLink>
      </div>
    </section>

    <!-- ============ Z6 速查工具：灰底 4 列小卡，蓝色系、小字号 ============ -->
    <section class="v4-zone v4-panel v4-panel--utility zone--utility type-utility" aria-labelledby="zone-utility-title">
      <header class="zone-head zone-head--compact">
        <span class="zone-eyebrow">速查 · 写代码时随手查</span>
        <h2 id="zone-utility-title" class="zone-title">速查工具</h2>
        <p class="zone-desc">不占主视线：知道去哪查就行。</p>
      </header>
      <div class="util-grid">
        <RouterLink v-for="u in utilities" :key="u.to" class="util-card" :to="u.to">
          <span class="util-card__icon" aria-hidden="true">{{ u.icon }}</span>
          <span class="util-card__title">{{ u.title }}</span>
          <span class="util-card__count">{{ u.count }} {{ u.unit }}</span>
          <span class="util-card__desc">{{ u.desc }}</span>
        </RouterLink>
      </div>
    </section>

    <!-- ============ Z7 信任条（数字动态） ============ -->
    <section class="v4-zone home-trust">
      <div class="trust-banner">
        <strong>不瞎写，是本站的第一原则</strong>
        <p>
          包名、属性、默认值用 Spring Boot 3.5.16 真实依赖核对；每条观点附官方文档；成稿后由独立核查员全量审计。当前收录
          {{ springTotal }} 篇 Spring 原理、{{ projectCount }} 篇项目实战、{{ topicStats.total }} 篇专题文章、{{ stats.knowledge }} 篇知识库。
        </p>
        <RouterLink to="/about">看核查方法 →</RouterLink>
      </div>
    </section>
  </div>
</template>