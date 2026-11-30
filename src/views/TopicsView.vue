<script setup>
import { TOPIC_GROUPS, TOPICS, getTopicArticles, topicCounts, topicStats, topics } from '../data/topics'

const groups = topicGroups()
function topicGroups() {
  return TOPIC_GROUPS.map((g) => {
    const list = TOPICS.filter((t) => t.group === g.id)
    return { ...g, list, count: list.reduce((n, t) => n + (topicCounts.get(t.id) || 0), 0) }
  })
}
</script>

<template>
  <div class="main-inner main-inner--wide">
    <section class="topic-hero">
      <span class="eyebrow">知识体系专题 · 三条线分开看</span>
      <h1>三条线，把知识收口</h1>
      <p class="hero-sub">
        注解教你「这个 API 怎么用」，这里按三条线回答更实际的问题：工程实战线（开发规范、企业分层、Maven 坐标、完整项目实例）讲一个项目从约定到上线；Spring 全家桶线（Core / Boot / MVC / Cloud / Security / Data）讲框架机制与配置边界；求职面试线分两块：Spring 面经与 Java 面经，按面试口径作答。每个分块独立收录、独立检索，不跟其它线混排。
      </p>
      <div class="topic-hero__stats">
        <span><strong>{{ TOPIC_GROUPS.length }}</strong> 条线</span>
        <span><strong>{{ TOPICS.length }}</strong> 个分块</span>
        <span><strong>{{ topicStats.total }}</strong> 篇内容</span>
      </div>
    </section>

    <section v-for="g in groups" :key="g.id" class="section">
      <div class="section-head">
        <h2 class="section-title">{{ g.label }} <small>{{ g.list.length }} 块 · {{ g.count }} 篇</small></h2>
      </div>
      <p class="cmd-home-note">{{ g.desc }}</p>
      <div class="topic-grid">
        <RouterLink v-for="t in g.list" :key="t.id" class="topic-card" :to="`/topics/${t.id}`">
          <div class="topic-card__head">
            <span class="topic-card__icon" :style="{ background: t.color }">{{ t.icon }}</span>
            <div>
              <h2>{{ t.label }}</h2>
              <p class="topic-card__count">{{ topicStats.byTopic[t.id] || 0 }} 篇</p>
            </div>
            <span class="topic-card__arrow">→</span>
          </div>
          <p class="topic-card__desc">{{ t.desc }}</p>
          <div class="topic-card__foot">
            <span class="tag">{{ t.entry }}</span>
            <span v-for="a in getTopicArticles(t.id).slice(0, 2)" :key="a.id" class="tag tag--muted">{{ a.title }}</span>
          </div>
        </RouterLink>
      </div>
    </section>

    <section class="section">
      <div class="section-head">
        <h2 class="section-title">三条线怎么分 <small>别把内容搞混</small></h2>
      </div>
      <div v-for="g in groups" :key="g.id" class="topic-boundary-group">
        <p class="side-label">{{ g.label }}</p>
        <div class="topic-boundary">
          <div v-for="t in g.list" :key="t.id" class="topic-boundary__item">
            <strong>{{ t.label }}</strong>
            <p>{{ t.desc }}</p>
          </div>
        </div>
      </div>
      <p class="cmd-home-note">
        工程实战线回答「怎么约定 → 每层怎么写 → 依赖怎么引 → 完整项目怎么搭」；Spring 全家桶线回答「框架内部怎么跑、配置为什么这么写」；求职面试线回答「面试怎么答」：Spring 面经只写框架题，Java 面经只写 Java SE 语言与运行时，两边不互相搬运。同一篇内容只归属一个分块，不重复搬运。
      </p>
    </section>

    <section v-if="topics.length" class="section" style="margin-bottom: 0">
      <div class="section-head">
        <h2 class="section-title">最近更新 <small>按分块顺序</small></h2>
      </div>
      <div class="kn-grid">
        <RouterLink
          v-for="a in topics.slice(-4).reverse()"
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
  </div>
</template>