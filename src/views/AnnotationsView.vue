<script setup>
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AnnotationCard from '../components/AnnotationCard.vue'
import { ANNOTATION_CATEGORIES, annotationCounts, annotations, stats } from '../data'

const route = useRoute()
const router = useRouter()

const keyword = ref('')
const level = ref('全部')
const LEVELS = ['全部', '入门', '进阶']

// 分类筛选状态仍走 URL（route.query.category），与旧版行为一致。
const selectedCategory = computed(() => {
  const raw = route.query.category
  const id = Array.isArray(raw) ? raw[0] : raw
  if (!id) return null
  return ANNOTATION_CATEGORIES.find((c) => c.id === String(id)) || null
})

const pageTitle = computed(() => (selectedCategory.value ? selectedCategory.value.label : '注解速查'))
const pageDesc = computed(() =>
  selectedCategory.value
    ? selectedCategory.value.desc + '。'
    : `按场景收好 ${stats.annotations} 条常用注解。每条都写清楚它解决什么问题、有哪些真实属性、以及容易踩的坑。`,
)

const filtered = computed(() => {
  const q = keyword.value.trim().toLowerCase()
  const cat = selectedCategory.value?.id
  return annotations.filter((a) => {
    if (cat && a.category !== cat) return false
    if (level.value !== '全部' && a.level !== level.value) return false
    if (!q) return true
    const haystack = [a.name, a.tagline, a.plain, a.package, a.subcategory, ...(a.tags || [])]
      .join(' ')
      .toLowerCase()
    return haystack.includes(q) || haystack.includes(q.replace(/^@/, ''))
  })
})

// 按分类分组；未知分类兜底成「其它」，避免任何数据行丢失。
const grouped = computed(() => {
  const pool = filtered.value
  const groups = (selectedCategory.value ? [selectedCategory.value] : ANNOTATION_CATEGORIES)
    .map((c) => ({ ...c, items: pool.filter((a) => a.category === c.id) }))
    .filter((g) => g.items.length)
  const known = new Set(ANNOTATION_CATEGORIES.map((c) => c.id))
  const rest = pool.filter((a) => !known.has(a.category))
  if (rest.length) groups.push({ id: 'other', label: '其它', desc: '', items: rest })
  return groups
})

const hasFilter = computed(
  () => !!selectedCategory.value || level.value !== '全部' || keyword.value.trim() !== '',
)

function setCategory(id) {
  router.replace({ path: '/annotations', query: id ? { category: id } : {} })
}

function reset() {
  keyword.value = ''
  level.value = '全部'
  setCategory('')
}

function pad(n) {
  return String(n).padStart(2, '0')
}
</script>

<template>
  <div class="page">
    <div class="wrap">
      <header class="page-head">
        <p class="eyebrow">Reference · Annotations</p>
        <h1 class="page-title">{{ pageTitle }}</h1>
        <p class="lede">{{ pageDesc }}</p>
        <p class="page-meta">
          <span class="mono">{{ stats.annotations }} 条注解</span>
          <span aria-hidden="true">/</span>
          <span class="mono">{{ stats.categories }} 个分类</span>
          <span aria-hidden="true">/</span>
          <span class="mono">Spring Boot 3.5</span>
        </p>
      </header>

      <div class="ref-toolbar">
        <label class="ref-search">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <input
            v-model="keyword"
            type="search"
            placeholder="搜索注解、包名或使用场景…"
            aria-label="搜索注解"
          />
        </label>
        <div class="ref-toolbar__aside">
          <span class="ref-count">{{ filtered.length }} / {{ stats.annotations }}</span>
        </div>
      </div>

      <div class="ref-facets">
        <span class="ref-facets__label">分类</span>
        <button
          class="chip"
          type="button"
          :class="{ 'is-active': !selectedCategory }"
          :aria-pressed="!selectedCategory"
          @click="setCategory('')"
        >
          全部<span class="badge">{{ stats.annotations }}</span>
        </button>
        <button
          v-for="c in ANNOTATION_CATEGORIES"
          :key="c.id"
          class="chip"
          type="button"
          :class="{ 'is-active': selectedCategory?.id === c.id }"
          :aria-pressed="selectedCategory?.id === c.id"
          @click="setCategory(c.id)"
        >
          {{ c.label }}<span class="badge">{{ annotationCounts.get(c.id) || 0 }}</span>
        </button>
      </div>

      <div class="ref-facets ref-facets--tight">
        <span class="ref-facets__label">级别</span>
        <button
          v-for="l in LEVELS"
          :key="l"
          class="chip"
          type="button"
          :class="{ 'is-active': level === l }"
          :aria-pressed="level === l"
          @click="level = l"
        >
          {{ l }}
        </button>
      </div>

      <div v-if="hasFilter" class="ref-resultbar">
        <span>
          筛选结果 <strong class="ref-count">{{ filtered.length }}</strong> 条
          <template v-if="selectedCategory">，分类「{{ selectedCategory.label }}」</template>
        </span>
        <button class="ref-reset" type="button" @click="reset">清除筛选</button>
      </div>

      <template v-if="grouped.length">
        <section
          v-for="g in grouped"
          :key="g.id"
          class="ref-group"
          :aria-labelledby="`ann-group-${g.id}`"
        >
          <header class="ref-group__head">
            <span class="ref-group__dot" aria-hidden="true"></span>
            <h2 :id="`ann-group-${g.id}`" class="ref-group__title">{{ g.label }}</h2>
            <span v-if="g.desc" class="ref-group__desc">{{ g.desc }}</span>
            <span class="ref-group__count">{{ pad(g.items.length) }} 条</span>
          </header>
          <ol class="list">
            <li v-for="(item, i) in g.items" :key="item.id" class="list__item">
              <AnnotationCard :item="item" :num="pad(i + 1)" />
            </li>
          </ol>
        </section>
      </template>

      <div v-else class="empty">
        <strong>没有匹配的注解</strong>
        <p>换个关键词，或清除筛选后重试。</p>
        <button class="btn btn--sm" type="button" @click="reset">清除筛选</button>
      </div>
    </div>
  </div>
</template>