<script setup>
/**
 * 专题页 v5：页头（专题名 / 定位 / 篇数）+ 文章索引清单。
 * 清单是行式 .list，不复用卡片：编号、标题、一句摘要、阅读时长。
 */
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { getTopic, getTopicArticles, TOPICS, TOPIC_GROUPS } from '../data/topics'

const route = useRoute()
const topic = computed(() => getTopic(String(route.params.topic || '')))
const articles = computed(() => (topic.value ? getTopicArticles(topic.value.id) : []))

// 专题在所属组里的位置：页头显示「第 N / 共 M 个专题」，顺序感不只停留在文章编号上
const group = computed(() =>
  topic.value ? TOPIC_GROUPS.find((g) => g.id === topic.value.group) || null : null,
)
const groupTopics = computed(() => (group.value ? TOPICS.filter((t) => t.group === group.value.id) : []))
const topicIndex = computed(() =>
  groupTopics.value.findIndex((t) => topic.value && t.id === topic.value.id),
)
const prevTopic = computed(() => (topicIndex.value > 0 ? groupTopics.value[topicIndex.value - 1] : null))
const nextTopic = computed(() =>
  topicIndex.value >= 0 && topicIndex.value < groupTopics.value.length - 1
    ? groupTopics.value[topicIndex.value + 1]
    : null,
)

const totalMinutes = computed(() => articles.value.reduce((n, a) => n + (a.readingMinutes || 0), 0))

function pad(n) {
  return String(n).padStart(2, '0')
}
</script>

<template>
  <div v-if="topic" class="page topic-list-page">
    <div class="wrap">
      <nav class="breadcrumb" aria-label="面包屑">
        <RouterLink to="/topics">知识地图</RouterLink>
        <span class="sep">/</span>
        <span v-if="group" class="muted">{{ group.label }}</span>
        <span v-if="group" class="sep">/</span>
        <span class="current" aria-current="page">{{ topic.label }}</span>
      </nav>

      <header class="page-head">
        <p class="eyebrow">
          {{ group ? group.label : '专题' }} · 第 {{ pad(topicIndex + 1) }} / {{ pad(groupTopics.length) }} 个专题
        </p>
        <h1 class="page-title">{{ topic.label }}</h1>
        <p class="lede">{{ topic.desc }}</p>
        <div class="page-meta">
          <span class="page-meta__item">{{ articles.length }} 篇</span>
          <span class="page-meta__item">约 {{ totalMinutes }} 分钟通读</span>
          <span class="page-meta__item">{{ topic.entry || topic.short }}</span>
        </div>
      </header>

      <section v-if="articles.length" class="section topic-articles" aria-labelledby="articles-title">
        <div class="section-head">
          <h2 id="articles-title" class="section-head__title">文章索引</h2>
          <span class="section-head__aside">{{ articles.length }} 篇 · 按顺序读</span>
        </div>
        <ol class="list list--tight topic-list">
          <li v-for="(item, i) in articles" :key="item.id" class="list__item topic-row">
            <RouterLink class="list__link" :to="`/topics/${topic.id}/${item.id}`">
              <span class="list__num" aria-hidden="true">{{ pad(i + 1) }}</span>
              <span class="list__body">
                <span class="list__title">{{ item.title }}</span>
                <span class="list__desc">{{ item.summary }}</span>
              </span>
              <span class="list__meta">
                <span>{{ item.readingMinutes || 0 }} 分钟</span>
                <span v-if="item.level" class="list__level">{{ item.level }}</span>
              </span>
            </RouterLink>
          </li>
        </ol>
      </section>

      <div v-else class="empty">
        <strong>这个专题还在写</strong>
        <p>文章会按编号陆续补齐，先看看同组的其它专题。</p>
        <RouterLink class="btn btn--ghost" to="/topics">返回知识地图</RouterLink>
      </div>

      <nav v-if="prevTopic || nextTopic" class="topic-pager" aria-label="相邻专题">
        <RouterLink v-if="prevTopic" class="topic-pager__link" :to="`/topics/${prevTopic.id}`">
          <span class="topic-pager__label">← 上一个专题</span>
          <span class="topic-pager__title">{{ prevTopic.label }}</span>
        </RouterLink>
        <span v-else class="topic-pager__link is-empty" aria-hidden="true"></span>
        <RouterLink
          v-if="nextTopic"
          class="topic-pager__link is-next"
          :to="`/topics/${nextTopic.id}`"
        >
          <span class="topic-pager__label">下一个专题 →</span>
          <span class="topic-pager__title">{{ nextTopic.label }}</span>
        </RouterLink>
        <span v-else class="topic-pager__link is-empty" aria-hidden="true"></span>
      </nav>

    </div>
  </div>

  <div v-else class="page">
    <div class="wrap">
      <div class="empty">
        <strong>没有找到这个专题</strong>
        <p>链接可能拼错了，或者这一组还在整理。</p>
        <RouterLink class="btn btn--ghost" to="/topics">返回知识地图</RouterLink>
      </div>
    </div>
  </div>
</template>