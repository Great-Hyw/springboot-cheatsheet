<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { getTopic, getTopicArticles, TOPICS, TOPIC_GROUPS } from '../data/topics'

const route = useRoute()
const topic = computed(() => getTopic(String(route.params.topic || '')))
const articles = computed(() => (topic.value ? getTopicArticles(topic.value.id) : []))

// 模块在所属分组里的位置：模块头显示「第 N / 共 M 个模块」，让顺序感不只停留在文章编号上
const group = computed(() => (topic.value ? TOPIC_GROUPS.find((g) => g.id === topic.value.group) || null : null))
const groupTopics = computed(() =>
  group.value ? TOPICS.filter((t) => t.group === group.value.id) : [],
)
const topicIndex = computed(() =>
  groupTopics.value.findIndex((t) => topic.value && t.id === topic.value.id),
)

function pad(n) {
  return String(n).padStart(2, '0')
}
</script>

<template>
  <div v-if="topic" class="main-inner main-inner--wide doc-v4" :style="{ '--tl-accent': topic.color }">
    <nav class="breadcrumb" aria-label="面包屑">
      <RouterLink to="/topics">实战专题</RouterLink>
      <span class="sep">/</span>
      <span class="current">{{ topic.label }}</span>
    </nav>

    <header class="tl-head">
      <div class="tl-head__main">
        <span class="tl-head__icon" :style="{ background: topic.color }">{{ topic.icon }}</span>
        <div class="tl-head__text">
          <p v-if="group" class="tl-head__eyebrow">
            {{ group.label }} · 第 {{ topicIndex + 1 }} / {{ groupTopics.length }} 个模块
          </p>
          <h1>{{ topic.label }}</h1>
          <p class="tl-head__desc">{{ topic.desc }}</p>
        </div>
        <span class="tl-head__count">{{ articles.length }} 篇</span>
      </div>

      <nav v-if="articles.length" class="tl-rail" aria-label="模块内文章顺序">
        <ol class="tl-rail__list">
          <li v-for="(a, i) in articles" :key="a.id" class="tl-rail__item">
            <RouterLink
              class="tl-rail__step"
              :to="`/topics/${topic.id}/${a.id}`"
              :title="`${pad(i + 1)} ${a.title}`"
              :aria-label="`第 ${i + 1} 篇：${a.title}`"
            >
              <span class="tl-rail__num">{{ pad(i + 1) }}</span>
            </RouterLink>
            <span v-if="i < articles.length - 1" class="tl-rail__line" aria-hidden="true"></span>
          </li>
        </ol>
        <p class="tl-rail__hint">按依赖顺序从 01 读到 {{ pad(articles.length) }} · 点编号直达</p>
      </nav>
    </header>

    <div v-if="articles.length" class="topic-list topic-list--v4">
      <RouterLink
        v-for="(a, i) in articles"
        :key="a.id"
        class="topic-row"
        :style="{ '--row-accent': a.color || topic.color }"
        :to="`/topics/${a.topic}/${a.id}`"
      >
        <span class="topic-row__num" aria-hidden="true">{{ pad(i + 1) }}</span>
        <div class="topic-row__body">
          <h2>{{ a.title }}</h2>
          <p>{{ a.summary }}</p>
          <div class="topic-row__meta">
            <span class="topic-row__level" :class="{ 'is-adv': a.level === '进阶' }">{{ a.level }}</span>
            <span class="topic-row__mins">{{ a.readingMinutes }} 分钟</span>
            <span v-for="tag in a.tags.slice(0, 2)" :key="tag" class="tag tag--muted">{{ tag }}</span>
          </div>
        </div>
        <span class="topic-row__arrow" aria-hidden="true">→</span>
      </RouterLink>
    </div>

    <div v-else class="empty-state">
      <span class="empty-icon">📝</span>
      <h3>这一块的内容正在整理</h3>
      <p>数据落盘后会自动出现在这里。</p>
      <RouterLink class="btn btn-sm" to="/topics">返回专题首页</RouterLink>
    </div>
  </div>

  <div v-else class="main-inner">
    <div class="empty-state">
      <span class="empty-icon">🧭</span>
      <h3>没有这个专题分块</h3>
      <p>三条线十二个分块：工程实战线是规范 / 分层 / 坐标 / 实例；Spring 全家桶线是 Core / Boot / MVC / Cloud / Security / Data；求职面试线是 Spring 面经 / Java 面经。</p>
      <RouterLink class="btn btn-sm" to="/topics">返回专题首页</RouterLink>
    </div>
  </div>
</template>