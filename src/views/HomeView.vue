<script setup>
import { computed } from 'vue'
import { stats } from '../data'
import { commandStats } from '../data/commands'
import { TOPIC_GROUPS, TOPICS, topicCounts, topicStats, topics } from '../data/topics'
import { sqlStats } from '../data/sql'
import { methodsStats } from '../data/methods'

const groups = computed(() =>
  TOPIC_GROUPS.map((g) => {
    const list = TOPICS.filter((t) => t.group === g.id)
    return { ...g, list, count: list.reduce((n, t) => n + (topicCounts.get(t.id) || 0), 0) }
  }),
)

const entries = computed(() => [
  {
    to: '/annotations',
    icon: '注',
    color: '#5b9c34',
    title: '注解速查',
    desc: '每条注解解决什么问题、什么时候用、坑在哪。',
    count: `× ${stats.annotations}`,
  },
  {
    to: '/knowledge',
    icon: '知',
    color: '#2b6cb0',
    title: '知识库',
    desc: '把注解背后的原理串成线，IoC、MVC、事务、缓存。',
    count: `× ${stats.knowledge}`,
  },
  {
    to: '/topics',
    icon: '题',
    color: '#6b46c1',
    title: '知识体系专题',
    desc: '工程实战、Spring 全家桶、求职面试三条线。',
    count: `× ${topicStats.total}`,
  },
  {
    to: '/sql',
    icon: 'SQ',
    color: '#d97706',
    title: 'SQL 速查',
    desc: '查询、增删改、建表、索引、事务，按场景查。',
    count: `× ${sqlStats.total}`,
  },
  {
    to: '/commands',
    icon: '命',
    color: '#db2777',
    title: '命令速查',
    desc: 'Linux 与 Git 分成两本小抄，不混在一起。',
    count: `× ${commandStats.total}`,
  },
  {
    to: '/methods',
    icon: '类',
    color: '#0d9488',
    title: '常用类与方法',
    desc: 'ResponseEntity 这类天天要 import 的 API 签名。',
    count: `× ${methodsStats.total}`,
  },
])

const recent = computed(() => topics.slice(-4).reverse())
</script>

<template>
  <div class="main-inner main-inner--wide">
    <section class="hero hero--compact">
      <span class="eyebrow">Spring Boot 3.5 · 说人话的速查手册</span>
      <h1>把 Spring 生态，<br />整理成<em>能查</em>的知识库。</h1>
      <p class="hero-sub">
        注解写清「解决什么问题、什么时候用、坑在哪」；知识文章把散点串成线。工程实战、Spring 全家桶、求职面试三条线各自独立，不混排。
      </p>
      <div class="hero-actions">
        <RouterLink class="btn btn-primary" to="/annotations">开始查注解 →</RouterLink>
        <RouterLink class="btn" to="/topics">看知识体系</RouterLink>
        <RouterLink class="btn" to="/topics/spring-core">Spring 全家桶</RouterLink>
      </div>
      <p class="hero-meta">
        {{ stats.annotations }} 条注解 · {{ stats.knowledge }} 篇知识 · {{ topicStats.total }} 篇专题 ·
        {{ sqlStats.total }} 条 SQL · {{ commandStats.total }} 条命令
      </p>
    </section>

    <section class="section">
      <div class="section-head">
        <h2 class="section-title">速查入口 <small>先选你要查的东西</small></h2>
      </div>
      <div class="cat-grid cat-grid--home">
        <RouterLink v-for="e in entries" :key="e.to" class="cat-card" :to="e.to">
          <div class="cat-card__top">
            <span class="cat-dot" :style="{ background: e.color }"></span>
            {{ e.title }}
            <span class="cat-card__count">{{ e.count }}</span>
          </div>
          <p>{{ e.desc }}</p>
        </RouterLink>
      </div>
    </section>

    <section class="section">
      <div class="section-head">
        <h2 class="section-title">知识体系 <small>三条线，各自收口</small></h2>
        <RouterLink class="section-more" to="/topics">全部专题 →</RouterLink>
      </div>
      <div v-for="g in groups" :key="g.id" class="topic-group">
        <div class="topic-group__head">
          <span class="topic-group__label">{{ g.label }}</span>
          <span class="topic-group__desc">{{ g.desc }}</span>
        </div>
        <div class="topic-grid">
          <RouterLink v-for="t in g.list" :key="t.id" class="topic-card" :to="`/topics/${t.id}`">
            <div class="topic-card__head">
              <span class="topic-card__icon" :style="{ background: t.color }">{{ t.icon }}</span>
              <div>
                <h3>{{ t.label }}</h3>
                <p class="topic-card__count">{{ topicCounts.get(t.id) || 0 }} 篇</p>
              </div>
              <span class="topic-card__arrow">→</span>
            </div>
            <p class="topic-card__desc">{{ t.desc }}</p>
          </RouterLink>
        </div>
      </div>
    </section>

    <section v-if="recent.length" class="section">
      <div class="section-head">
        <h2 class="section-title">最近更新 <small>按三条线顺序</small></h2>
      </div>
      <div class="kn-grid">
        <RouterLink
          v-for="a in recent"
          :key="a.id"
          class="kn-card"
          :to="`/topics/${a.topic}/${a.id}`"
        >
          <div class="kn-card__meta">
            <span class="cat-dot" :style="{ background: a.color }"></span>
            {{ a.topicLabel }}
            <span>·</span>
            <span>{{ a.readingMinutes }} 分钟</span>
          </div>
          <h3>{{ a.title }}</h3>
          <p>{{ a.summary }}</p>
          <div class="kn-card__foot">
            <span class="tag">{{ a.level }}</span>
            <span v-for="tag in a.tags.slice(0, 2)" :key="tag" class="tag">{{ tag }}</span>
          </div>
        </RouterLink>
      </div>
    </section>

    <section class="section" style="margin-bottom: 0">
      <div class="trust-banner">
        <strong>不瞎写，是本站的第一原则</strong>
        <p>
          包名、属性、默认值用 Spring Boot 3.5.16 真实依赖核对；每条观点附官方文档；成稿后由独立核查员全量审计。
        </p>
        <RouterLink to="/about">看核查方法 →</RouterLink>
      </div>
    </section>
  </div>
</template>