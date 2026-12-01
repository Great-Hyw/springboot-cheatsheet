<script setup>
/**
 * 专题总览页 v4：四条产品线视觉彻底区分（DESIGN-V4 §6）。
 * Spring 主线置顶浅绿带（pipeline + 六模块大卡）→ Java 核心 3 列小卡 → 工程实战编号步骤 +
 * 项目 spotlight → 面试紧凑两列 → 边界说明脚注。篇数全部从 topics.js 动态计算。
 */
import { computed } from 'vue'
import { TOPIC_GROUPS, TOPICS, getTopicArticles, topicCounts, topicStats } from '../data/topics'

const SPRING_CN = {
  'spring-core': '容器',
  'spring-boot': '启动',
  'spring-mvc': '请求',
  'spring-cloud': '协作',
  'spring-security': '安全',
  'spring-data': '数据',
}

// 四条线各自的边界（只描述职责边界，不写篇数）
const BOUNDARY = {
  java: '回答「这段代码怎么写、API 怎么选、参数怎么配、坑怎么躲」，机制细节一句带过，深挖时链到 Java 面经。',
  practice: '回答「怎么约定 → 每层怎么写 → 依赖怎么引 → 完整项目怎么搭 → 怎么容器化上线」，从团队约定到上线是同一条线。',
  spring: '回答「框架内部怎么跑、配置为什么这么写」，六个模块按依赖顺序排，模块之间只互链不合并。',
  career: '回答「面试怎么答」：Spring 面经只写框架题，Java 面经只写 Java SE 语言与运行时，各自收口。',
}

const countOf = (id) => topicCounts.get(id) || 0

const springModules = computed(() =>
  TOPICS.filter((t) => t.group === 'spring').map((t, i) => ({
    ...t,
    order: String(i + 1).padStart(2, '0'),
    cn: SPRING_CN[t.id] || t.short,
    count: countOf(t.id),
    preview: getTopicArticles(t.id).slice(0, 3),
  })),
)
const springTotal = computed(() => springModules.value.reduce((n, m) => n + m.count, 0))

const javaTopic = computed(() => TOPICS.find((t) => t.id === 'java-core') || null)
const javaArticles = computed(() =>
  getTopicArticles('java-core').map((a, i) => ({ ...a, order: String(i + 1).padStart(2, '0') })),
)
const javaTotal = computed(() => countOf('java-core'))

const practiceTopics = computed(() => TOPICS.filter((t) => t.group === 'practice'))
const practiceSteps = computed(() =>
  practiceTopics.value.map((t, i) => ({ ...t, order: String(i + 1).padStart(2, '0'), count: countOf(t.id) })),
)
const practiceTotal = computed(() => practiceTopics.value.reduce((n, t) => n + countOf(t.id), 0))
const project = computed(() => practiceTopics.value.find((t) => t.id === 'project') || null)
const projectCount = computed(() => countOf('project'))
const lifecycle = computed(
  () => getTopicArticles('project').find((a) => a.id === 'project-lifecycle') || null,
)

const careerRows = computed(() =>
  TOPICS.filter((t) => t.group === 'career').map((t) => ({ ...t, count: countOf(t.id) })),
)
const careerTotal = computed(() => careerRows.value.reduce((n, r) => n + r.count, 0))

const boundaries = computed(() =>
  TOPIC_GROUPS.map((g) => ({ id: g.id, label: g.label, text: BOUNDARY[g.id] || g.desc })),
)
</script>

<template>
  <div class="main-inner main-inner--wide">
    <!-- 页头：紧凑，把主视觉让给下面的 Spring 主线 -->
    <header class="topics-head">
      <div class="topics-head__main">
        <span class="eyebrow">知识体系 · 四条线各有节奏</span>
        <h1 class="topics-head__title">四条线，把知识收口</h1>
        <p class="topics-head__desc">
          先按 Spring 主线把框架机制走通，再用 Java 核心把语言与运行时的用法补齐，然后用工程实战的项目把知识落到代码，最后用面试题检验。四条线各自收录、各自检索，不混排；跨线的关系用「关联知识」互相串起来。
        </p>
      </div>
      <dl class="topics-head__stats">
        <div class="topics-stat">
          <dt class="topics-stat__num">{{ springTotal }}</dt>
          <dd class="topics-stat__label">篇 Spring 主线</dd>
        </div>
        <div class="topics-stat">
          <dt class="topics-stat__num">{{ javaTotal }}</dt>
          <dd class="topics-stat__label">篇 Java 核心</dd>
        </div>
        <div class="topics-stat">
          <dt class="topics-stat__num">{{ practiceTotal }}</dt>
          <dd class="topics-stat__label">篇工程实战</dd>
        </div>
        <div class="topics-stat">
          <dt class="topics-stat__num">{{ careerTotal }}</dt>
          <dd class="topics-stat__label">篇面试</dd>
        </div>
      </dl>
    </header>

    <!-- ============ 第一条线：Spring 知识主线（置顶，浅绿带） ============ -->
    <section class="v4-zone v4-panel v4-panel--spring zone--spring type-spring" aria-labelledby="topics-spring-title">
      <header class="zone-head">
        <span class="zone-eyebrow">01 · 主线 · 有依赖顺序</span>
        <h2 id="topics-spring-title" class="zone-title">Spring 知识主线</h2>
        <p class="zone-desc">
          从容器到数据，六个模块按依赖顺序学：前一个模块的机制是后一个的前提。看板上的顺序就是推荐顺序，不要跳着看。
        </p>
      </header>

      <!-- 模块 pipeline：横向顺序条，可点击 -->
      <nav class="v4-pipeline" aria-label="Spring 模块学习顺序">
        <template v-for="(m, i) in springModules" :key="m.id">
          <RouterLink class="v4-pipeline__node" :to="`/topics/${m.id}`">
            <span class="v4-pipeline__num">{{ m.order }}</span>
            <span class="v4-pipeline__name">{{ m.short }}</span>
            <span class="v4-pipeline__count">{{ m.count }} 篇</span>
          </RouterLink>
          <span v-if="i < springModules.length - 1" class="v4-pipeline__arrow" aria-hidden="true">→</span>
        </template>
      </nav>

      <div class="spring-grid">
        <RouterLink
          v-for="m in springModules"
          :key="m.id"
          class="spring-card spring-card--list"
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
    </section>

    <!-- ============ 第二条线：Java 核心（3 列小卡，青系） ============ -->
    <section class="v4-zone v4-panel v4-panel--java zone--java type-java" aria-labelledby="topics-java-title">
      <header class="zone-head">
        <span class="zone-eyebrow">02 · Java 核心 · 语言与运行时</span>
        <h2 id="topics-java-title" class="zone-title">{{ javaTopic ? javaTopic.label : 'Java 核心' }}</h2>
        <p class="zone-desc">
          从类型、集合、泛型、Stream 到并发、反射、JVM 与新特性：每篇都是配置清单 + 带注释示例，先会写、会选、会配，机制细节链到 Java 面经。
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
    </section>

    <!-- ============ 第三条线：工程实战（编号步骤 + spotlight） ============ -->
    <section class="v4-zone zone--practice type-practice" aria-labelledby="topics-practice-title">
      <header class="zone-head">
        <span class="zone-eyebrow">03 · 工程实战 · 从约定到上线</span>
        <h2 id="topics-practice-title" class="zone-title">工程实战</h2>
        <p class="zone-desc">
          01–06 是一条开发顺序：先对齐团队规范，再把目录树和包分清楚，接着分清每层职责、引对依赖，进完整项目做落地验证，最后用 Docker 把应用容器化上线。
        </p>
        <RouterLink class="zone-more" to="/topics/project">进入项目实例 →</RouterLink>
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
          <span class="spotlight__eyebrow">项目实例 · {{ projectCount }} 篇 · 含 Spring 生命周期</span>
          <h3 class="spotlight__title">{{ project ? project.label : '完整项目实例' }}</h3>
          <p class="spotlight__desc">{{ project ? project.desc : '一个能直接跑起来的全栈完整项目。' }}</p>
          <ul class="spotlight__points">
            <li>启动 → Bean → 请求三层生命周期，落到 task-board 真实文件与调用链</li>
            <li>后端 + Vue 3 + JWT + Flyway + Docker Compose，一条命令跑起来</li>
            <li>每篇带关键代码、验证命令与常见坑，能照着做出来</li>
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

    <!-- ============ 第四条线：面试（紧凑两列，弱化） ============ -->
    <section class="v4-zone v4-zone--tight zone--career type-career" aria-labelledby="topics-career-title">
      <header class="zone-head zone-head--compact">
        <span class="zone-eyebrow">04 · 面试 · 先答结论再讲机制</span>
        <h2 id="topics-career-title" class="zone-title">求职面试</h2>
        <p class="zone-desc">{{ careerTotal }} 篇面试口径答案，两条线分开：框架机制归 Spring 面经，语言与运行时归 Java 面经。</p>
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

    <!-- ============ 边界说明：改成页尾脚注小块 ============ -->
    <footer class="topics-footnote">
      <h2 class="topics-footnote__title">四条线的边界</h2>
      <dl class="topics-footnote__list">
        <div v-for="b in boundaries" :key="b.id" class="topics-footnote__item">
          <dt>{{ b.label }}</dt>
          <dd>{{ b.text }}</dd>
        </div>
      </dl>
      <p class="topics-footnote__note">
        同一篇内容只归属一个分块，不重复搬运；跨块的关联用文章里的「关联知识」互链，不合并模块。当前共 {{ topicStats.total }} 篇专题内容。
      </p>
    </footer>
  </div>
</template>