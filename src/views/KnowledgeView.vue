<script setup>
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { KNOWLEDGE_CATEGORIES, knowledge } from '../data'

const route = useRoute()
const router = useRouter()
const keyword = ref('')

function clearFilters() {
  keyword.value = ''
  router.push('/knowledge')
}

// 分类来自路由 query（与页头筛选条联动），未知分类直接忽略。
const selected = computed(() => {
  const raw = route.query.category
  const id = Array.isArray(raw) ? raw[0] : raw
  return id ? KNOWLEDGE_CATEGORIES.find((c) => c.id === String(id)) || null : null
})

const matches = (k) => {
  const q = keyword.value.trim().toLowerCase()
  if (!q) return true
  return [k.title, k.summary, ...(k.tags || []), k.content || ''].join(' ').toLowerCase().includes(q)
}

// 按分类分组：每组一个小节标题 + 行式索引，空组不渲染。
const groups = computed(() =>
  KNOWLEDGE_CATEGORIES.map((cat) => ({
    ...cat,
    items: knowledge.filter((k) => k.category === cat.id && (!selected.value || selected.value.id === cat.id) && matches(k)),
  })).filter((g) => g.items.length),
)

const total = computed(() => groups.value.reduce((sum, g) => sum + g.items.length, 0))
const pad = (n) => String(n).padStart(2, '0')
</script>

<template>
  <div class="page">
    <div class="wrap">
      <header class="page-head">
        <p class="eyebrow">Knowledge / 知识库</p>
        <h1 class="page-title">把「点」连成「线」。</h1>
        <p class="deck">
          注解回答「怎么用」，这里回答「为什么」。IoC、AOP、事务、自动配置、Redis 缓存，每一篇只讲清一件事：背景、机制、常见坑。
        </p>
        <p class="page-meta mono">{{ total }} 篇 · 共 {{ knowledge.length }} 篇可读</p>
      </header>

      <div class="misc-tools">
        <label class="misc-search">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
          <input v-model="keyword" type="search" placeholder="搜索标题、摘要或正文…" aria-label="搜索知识文章" />
        </label>
        <nav class="chip-row" aria-label="按分类筛选">
          <RouterLink class="chip" :class="{ 'is-active': !selected }" to="/knowledge">全部</RouterLink>
          <RouterLink
            v-for="c in KNOWLEDGE_CATEGORIES"
            :key="c.id"
            class="chip"
            :class="{ 'is-active': selected?.id === c.id }"
            :to="{ path: '/knowledge', query: { category: c.id } }"
          >{{ c.label }}</RouterLink>
        </nav>
      </div>

      <section v-for="(g, gi) in groups" :key="g.id" class="section">
        <div class="section-head">
          <h2 class="section-head__title"><span class="mono section-head__num">{{ pad(gi + 1) }}</span>{{ g.label }}</h2>
          <span class="section-head__aside mono">{{ g.items.length }} 篇</span>
        </div>
        <ol class="list list--index">
          <li v-for="(k, i) in g.items" :key="k.id" class="list__item">
            <RouterLink class="list__link" :to="`/knowledge/${k.id}`">
              <span class="list__num mono">{{ pad(i + 1) }}</span>
              <span class="list__body">
                <span class="list__title">{{ k.title }}</span>
                <span class="list__desc">{{ k.summary }}</span>
                <span class="list__meta mono">
                  <span v-for="tag in k.tags.slice(0, 2)" :key="tag" class="tag">{{ tag }}</span>
                  <span>{{ k.readingMinutes }} 分钟</span>
                  <span>·</span>
                  <span>{{ k.level }}</span>
                </span>
              </span>
              <span class="list__arrow" aria-hidden="true">→</span>
            </RouterLink>
          </li>
        </ol>
      </section>

      <div v-if="!groups.length" class="empty">
        <p class="mono">NO MATCH</p>
        <h2>没有匹配的文章</h2>
        <p>换个关键词，或者看全部知识文章。</p>
        <button class="btn btn--primary" type="button" @click="clearFilters">清除筛选</button>
      </div>
    </div>
  </div>
</template>