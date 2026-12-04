<script setup>
/**
 * 关联知识（topic）/ 相关专题（knowledge）。
 *
 * 数据来源两种调用方式，props 与知识库页保持一致：
 * 1) 文章详情页：传 article（内部读 article.related，并排除自身）；
 * 2) 知识库详情页 / 其它页面：传 refs（形如 ['spring-core/spring-ioc-di', ...]）。
 *
 * 解析统一交给 src/data/topics.js 的 resolveRelated（负责丢弃不存在的引用），
 * 组件里不写死任何文章 id；类型色只用于 6px 圆点，不做彩色底。
 */
import { computed } from 'vue'
import { getKnowledge, knowledgeCategory } from '../data'
import { resolveRelated } from '../data/topics'

const props = defineProps({
  // 专题文章对象（含 related / topic / id / color），与 refs 二选一
  article: { type: Object, default: null },
  // 直接给引用数组，优先级高于 article.related
  refs: { type: Array, default: null },
  // 方向：topic = 文章详情页的「关联知识」；knowledge = 知识库的「相关专题」
  direction: { type: String, default: 'topic', validator: (v) => ['topic', 'knowledge'].includes(v) },
  // 最多显示条数（设计约束上限 6）
  limit: { type: Number, default: 6 },
  // 区块强调色，默认取文章所属模块色；知识库页传分类色
  accent: { type: String, default: '' },
})

const rawRefs = computed(() => {
  if (Array.isArray(props.refs)) return props.refs
  return Array.isArray(props.article?.related) ? props.article.related : []
})

const items = computed(() => {
  const self = props.article ? { topic: props.article.topic, id: props.article.id } : null
  const max = Math.max(0, Math.min(Number(props.limit) || 6, 6))
  return resolveRelated(rawRefs.value, self)
    .slice(0, max)
    .map((card) => {
      if (card.kind !== 'knowledge') return card
      // resolveRelated 对知识库引用只给到 id，这里补真实标题 / 摘要 / 分类，避免显示裸 id
      const id = card.key.slice(card.key.indexOf('/') + 1)
      const item = getKnowledge(id)
      if (!item) return card
      const category = knowledgeCategory(item.category)
      return {
        ...card,
        id,
        title: item.title || card.title,
        summary: item.summary || '',
        color: category.color || card.color,
        categoryLabel: category.label,
        level: item.level,
        readingMinutes: item.readingMinutes,
      }
    })
})

const copy = computed(() =>
  props.direction === 'knowledge'
    ? {
        eyebrow: '按机制串联',
        title: '相关专题',
        desc: '这篇知识库文章背后的实现细节，在下列专题长文里按步骤展开；先懂原理，再看代码。',
      }
    : {
        eyebrow: '别孤立地记',
        title: '关联知识',
        desc: '和本文同一套机制的相关模块与专题：原理、落地、面试题串起来看，才不容易忘。',
      },
)

const accentColor = computed(() => props.accent || props.article?.color || 'var(--accent)')

function cardLabel(card) {
  if (card.kind === 'knowledge') {
    return card.categoryLabel ? `知识库 · ${card.categoryLabel}` : '知识库'
  }
  return card.label
}
</script>

<template>
  <section
    v-if="items.length"
    class="related-knowledge"
    :class="`related-knowledge--${direction}`"
    :style="{ '--rk-accent': accentColor }"
    aria-labelledby="rk-title"
  >
    <header class="related-knowledge__head">
      <div class="related-knowledge__head-text">
        <p class="related-knowledge__eyebrow">{{ copy.eyebrow }}</p>
        <h2 id="rk-title" class="related-knowledge__title">{{ copy.title }}</h2>
        <p class="related-knowledge__desc">{{ copy.desc }}</p>
      </div>
      <span class="related-knowledge__count">{{ items.length }} 条</span>
    </header>

    <ol class="related-knowledge__list">
      <li v-for="card in items" :key="card.key" class="related-knowledge__item">
        <RouterLink
          class="related-knowledge__link"
          :to="card.to"
          :style="{ '--rk-dot': card.color || 'var(--rk-accent)' }"
        >
          <span class="related-knowledge__dot" aria-hidden="true"></span>
          <span class="related-knowledge__body">
            <span class="related-knowledge__label">{{ cardLabel(card) }}</span>
            <span class="related-knowledge__name">{{ card.title }}</span>
            <span v-if="card.summary" class="related-knowledge__summary">{{ card.summary }}</span>
          </span>
          <span class="related-knowledge__meta">
            <span v-if="card.level" class="related-knowledge__meta-item">{{ card.level }}</span>
            <span v-if="card.readingMinutes" class="related-knowledge__meta-item">
              {{ card.readingMinutes }} 分钟
            </span>
            <span class="related-knowledge__arrow" aria-hidden="true">→</span>
          </span>
        </RouterLink>
      </li>
    </ol>
  </section>
</template>