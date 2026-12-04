<script setup>
import { stats } from '../data'
import { commandStats } from '../data/commands'
import { getTopicArticle, TOPICS, topicCounts, topicStats } from '../data/topics'
import { methodsStats } from '../data/methods'
import { sqlStats } from '../data/sql'
import { useSearch } from '../composables/useSearch'

const { openSearch, query } = useSearch()
const examples = ['@Transactional', 'Redis', 'curl POST']
const springTopics = TOPICS.filter((topic) => topic.group === 'spring').map((topic, index) => ({
  ...topic,
  number: String(index + 1).padStart(2, '0'),
  count: topicCounts.get(topic.id) || 0,
}))
const springCount = springTopics.reduce((total, topic) => total + topic.count, 0)
const practiceTopics = TOPICS.filter((topic) => topic.group === 'practice').map((topic, index) => ({
  ...topic,
  number: String(index + 1).padStart(2, '0'),
  count: topicCounts.get(topic.id) || 0,
}))
const careerTopics = TOPICS.filter((topic) => topic.group === 'career').map((topic) => ({
  ...topic,
  count: topicCounts.get(topic.id) || 0,
}))

function searchFor(term) {
  query.value = term
  openSearch()
}

const references = [
  { mark: '@', to: '/annotations', title: '注解速查', summary: '查用途、参数与代码示例', count: stats.annotations, unit: '条', category: 'SPRING', kind: 'annotation' },
  { mark: 'SQL', to: '/sql', title: 'SQL 速查', summary: '从常用语句到查询场景', count: sqlStats.total, unit: '条', category: 'DATABASE', kind: 'sql' },
  { mark: '>_', to: '/commands', title: '命令速查', summary: 'Linux、Git 与 cURL 随手查', count: commandStats.total, unit: '条', category: 'TERMINAL', kind: 'command' },
  { mark: '{}', to: '/methods', title: '常用类与方法', summary: 'Java 与 Spring API 用法', count: methodsStats.total, unit: '组', category: 'JAVA API', kind: 'method' },
]

const picks = [
  ['spring-core', 'spring-bean-lifecycle', 'Spring 容器'],
  ['spring-data', 'spring-data-redis', '缓存'],
  ['project', 'project-lifecycle', '工程实战'],
].flatMap(([topic, id, label]) => {
  const article = getTopicArticle(topic, id)
  return article ? [{ ...article, label, to: `/topics/${topic}/${id}` }] : []
})
</script>

<template>
  <div class="page home-page">
    <div class="wrap">
      <header class="home-hero">
        <div class="home-hero__content">
          <p class="home-hero__edition mono"><span class="home-status-dot" aria-hidden="true"></span> SPRING BOOT 3.5 · 知识与实战速查</p>
          <h1 class="home-hero__title glass-title">先学主线，<br /><span>再按需要查细节。</span></h1>
          <p class="home-hero__description">从 Spring 核心概念走到完整项目；写代码时，再按需查注解、SQL、API 和 Linux / Git / cURL 命令。</p>
          <button type="button" class="home-search" @click="openSearch">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.6-3.6" stroke-linecap="round" /></svg>
            <span>搜索注解、专题、命令…</span>
            <kbd aria-hidden="true">/</kbd>
          </button>
          <div class="home-examples" aria-label="搜索示例">
            <span class="mono">TRY /</span>
            <button v-for="term in examples" :key="term" type="button" :aria-label="`搜索 ${term}`" @click="searchFor(term)">{{ term }} <span aria-hidden="true">↗</span></button>
          </div>
        </div>
        <section class="home-start home-map" aria-labelledby="home-start-title">
          <div class="home-start__bar mono"><span><i aria-hidden="true"></i> SPRING 知识地图</span><span>{{ springTopics.length }} 个模块</span></div>
          <div class="home-start__content">
            <h2 id="home-start-title">沿着一条主线，读懂 Spring</h2>
            <p>从容器与代理出发，逐步连接 Web、微服务、安全与数据。</p>
            <ol class="home-map__steps">
              <li v-for="topic in springTopics" :key="topic.id">
                <RouterLink :to="`/topics/${topic.id}`">
                  <span class="home-map__index mono">{{ topic.number }}</span>
                  <span class="home-map__name">{{ topic.label }}</span>
                  <span class="home-map__count mono">{{ topic.count }} 篇</span>
                  <span aria-hidden="true">↗</span>
                </RouterLink>
              </li>
            </ol>
            <RouterLink class="home-start__link" to="/topics">查看完整知识地图 <span aria-hidden="true">↗</span></RouterLink>
          </div>
          <div class="home-start__foot mono"><span>{{ springCount }} 篇 Spring 文章</span><span>CORE → DATA</span></div>
        </section>
        <div class="home-hero__index mono" aria-label="内容概览">
          <span>从主线学习到随手速查</span>
          <span>{{ stats.annotations }} 条注解 · {{ topicStats.total }} 篇专题 · {{ commandStats.total }} 条命令</span>
          <span>继续向下 ↓</span>
        </div>
      </header>

      <section class="home-section home-spring" aria-labelledby="home-spring-title">
        <header class="home-section__head">
          <div><p class="eyebrow">01 / SPRING 全家桶</p><h2 class="glass-title" id="home-spring-title">Spring 知识主线<span class="home-section__period" aria-hidden="true">.</span></h2><p class="home-section__intro">六个模块，从基础概念走向工程应用；每一块都能单独进入。</p></div>
          <RouterLink class="home-text-link" to="/knowledge">先读概念知识库 <span aria-hidden="true">↗</span></RouterLink>
        </header>
        <div class="home-spring__grid">
          <RouterLink v-for="topic in springTopics" :key="topic.id" :to="`/topics/${topic.id}`" class="home-spring__card">
            <span class="home-spring__top mono"><span>{{ topic.number }} / SPRING</span><span>{{ topic.count }} 篇</span></span>
            <h3>{{ topic.label }}</h3>
            <p>{{ topic.entry }}</p>
            <span class="home-spring__arrow" aria-hidden="true">进入专题 ↗</span>
          </RouterLink>
        </div>
      </section>

      <section class="home-section home-java" aria-labelledby="home-java-title">
        <header class="home-section__head"><div><p class="eyebrow">02 / JAVA CORE</p><h2 class="glass-title" id="home-java-title">Java 核心<span class="home-section__period" aria-hidden="true">.</span></h2><p class="home-section__intro">基础知识不是附录：集合、并发、IO、JVM 分门别类。</p></div></header>
        <RouterLink class="home-java__link" to="/topics/java-core"><span class="home-java__symbol mono" aria-hidden="true">J</span><span><strong>从语言与运行时打好基础</strong><small>{{ topicCounts.get('java-core') || 0 }} 篇知识文章 · 类型 / 集合 / 并发 / JVM</small></span><span aria-hidden="true">↗</span></RouterLink>
      </section>

      <section class="home-section home-practice" aria-labelledby="home-practice-title">
        <header class="home-section__head"><div><p class="eyebrow">03 / BUILD & SHIP</p><h2 class="glass-title" id="home-practice-title">工程实战<span class="home-section__period" aria-hidden="true">.</span></h2><p class="home-section__intro">从团队规范与项目结构，到依赖、容器和完整项目。</p></div><RouterLink class="home-text-link" to="/topics/project">进入项目实例 <span aria-hidden="true">↗</span></RouterLink></header>
        <ol class="home-practice__grid">
          <li v-for="topic in practiceTopics" :key="topic.id"><RouterLink :to="`/topics/${topic.id}`"><span class="home-practice__index mono">{{ topic.number }}</span><span><strong>{{ topic.label }}</strong><small>{{ topic.entry }}</small></span><span class="home-practice__count mono">{{ topic.count }} 篇 ↗</span></RouterLink></li>
        </ol>
      </section>

      <section class="home-section home-career" aria-labelledby="home-career-title">
        <header class="home-section__head"><div><p class="eyebrow">04 / INTERVIEW</p><h2 class="glass-title" id="home-career-title">面试冲刺<span class="home-section__period" aria-hidden="true">.</span></h2><p class="home-section__intro">先说结论，再说明机制与边界。</p></div></header>
        <div class="home-career__grid"><RouterLink v-for="topic in careerTopics" :key="topic.id" :to="`/topics/${topic.id}`"><strong>{{ topic.label }}</strong><span>{{ topic.entry }}</span><small>{{ topic.count }} 篇 · 进入 →</small></RouterLink></div>
      </section>

      <section class="home-section" aria-labelledby="home-ref-title">
        <header class="home-section__head">
          <div><p class="eyebrow">05 / THE TOOLKIT</p><h2 class="glass-title" id="home-ref-title">快速查阅<span class="home-section__period" aria-hidden="true">.</span></h2><p class="home-section__intro">需要答案的时候，直接打开对应的工具。</p></div>
          <RouterLink class="home-text-link" to="/knowledge">浏览知识库 <span aria-hidden="true">↗</span></RouterLink>
        </header>
        <ul class="home-references">
          <li v-for="(item, index) in references" :key="item.to">
            <RouterLink :to="item.to" class="home-reference" :class="`home-reference--${item.kind}`">
              <span class="home-reference__top mono"><span>0{{ index + 1 }} / {{ item.category }}</span><span aria-hidden="true">↗</span></span>
              <span class="home-reference__mark mono" aria-hidden="true">{{ item.mark }}</span>
              <h3>{{ item.title }}</h3>
              <p>{{ item.summary }}</p>
              <span class="home-reference__count mono">{{ item.count }} {{ item.unit }} <span aria-hidden="true">→</span></span>
            </RouterLink>
          </li>
        </ul>
      </section>

      <section v-if="picks.length" class="home-featured home-section" aria-labelledby="home-picks-title">
        <div><p class="eyebrow">06 / READING LIST</p><h2 class="glass-title" id="home-picks-title">继续阅读<span class="home-section__period" aria-hidden="true">.</span></h2><p class="home-featured__intro">从经典文章开始，逐步形成自己的知识脉络。</p></div>
        <ul>
          <li v-for="(pick, index) in picks" :key="pick.to"><RouterLink :to="pick.to"><span class="home-featured__label mono">0{{ index + 1 }} / {{ pick.label }} · {{ pick.readingMinutes }} 分钟</span><span class="home-featured__title">{{ pick.title }} <span aria-hidden="true">↗</span></span></RouterLink></li>
        </ul>
        <RouterLink class="home-featured__all mono" to="/topics">探索全部专题 <span aria-hidden="true">→</span></RouterLink>
      </section>
    </div>
  </div>
</template>
