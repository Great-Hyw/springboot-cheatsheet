<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { SQL_MODULES, sqlModuleCounts, sqlStatements } from '../data/sql'

const route = useRoute()
const router = useRouter()

const keyword = ref('')
const level = ref('全部')
const LEVELS = ['全部', '入门', '进阶']

const activeModule = computed(() => String(route.query.module || ''))

// 路由 query 变化时同步（保留旧版 watch 行为）。
watch(activeModule, () => {})

const sections = computed(() => {
  const kw = keyword.value.trim().toLowerCase()
  const filtered = sqlStatements.filter((s) => {
    if (activeModule.value && s.module !== activeModule.value) return false
    if (level.value !== '全部' && s.level !== level.value) return false
    if (!kw) return true
    return [s.name, s.tagline, s.plain, s.syntax, ...(s.tags || [])]
      .join(' ')
      .toLowerCase()
      .includes(kw)
  })
  return SQL_MODULES.filter((m) => !activeModule.value || m.id === activeModule.value)
    .map((m) => ({ ...m, items: filtered.filter((s) => s.module === m.id) }))
    .filter((m) => m.items.length)
})

const totalVisible = computed(() => sections.value.reduce((n, s) => n + s.items.length, 0))
const hasFilter = computed(
  () => !!activeModule.value || level.value !== '全部' || keyword.value.trim() !== '',
)

function setModule(id) {
  router.replace({ path: '/sql/list', query: id ? { module: id } : {} })
}

function reset() {
  keyword.value = ''
  level.value = '全部'
  setModule('')
}

function pad(n) {
  return String(n).padStart(2, '0')
}
</script>

<template>
  <div class="page">
    <div class="wrap">
      <header class="page-head">
        <p class="eyebrow">Reference · SQL / MySQL</p>
        <h1 class="page-title">SQL 语句索引</h1>
        <p class="lede">
          {{ sqlStatements.length }} 条语句按模块分组，编号固定，方便在团队里互相指路。
          支持按模块、级别筛选和关键词搜索。
        </p>
        <p class="page-meta">
          <span class="mono">{{ sqlStatements.length }} 条</span>
          <span aria-hidden="true">/</span>
          <span class="mono">{{ SQL_MODULES.length }} 个模块</span>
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
            placeholder="搜索语句名、语法或关键字…"
            aria-label="搜索 SQL 语句"
          />
        </label>
        <div class="ref-toolbar__aside">
          <span class="ref-count">{{ totalVisible }} / {{ sqlStatements.length }}</span>
        </div>
      </div>

      <div class="ref-facets">
        <span class="ref-facets__label">模块</span>
        <button
          class="chip"
          type="button"
          :class="{ 'is-active': !activeModule }"
          :aria-pressed="!activeModule"
          @click="setModule('')"
        >
          全部<span class="badge">{{ sqlStatements.length }}</span>
        </button>
        <button
          v-for="m in SQL_MODULES"
          :key="m.id"
          class="chip"
          type="button"
          :class="{ 'is-active': activeModule === m.id }"
          :aria-pressed="activeModule === m.id"
          @click="setModule(m.id)"
        >
          {{ m.short }}<span class="badge">{{ sqlModuleCounts.get(m.id) || 0 }}</span>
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
          筛选结果 <strong class="ref-count">{{ totalVisible }}</strong> 条
          <template v-if="activeModule">
            ，模块「{{ SQL_MODULES.find((m) => m.id === activeModule)?.label }}」
          </template>
        </span>
        <button class="ref-reset" type="button" @click="reset">清除筛选</button>
      </div>

      <template v-if="sections.length">
        <section
          v-for="s in sections"
          :key="s.id"
          class="ref-group"
          :aria-labelledby="`sql-group-${s.id}`"
        >
          <header class="ref-group__head">
            <span class="ref-group__dot" aria-hidden="true"></span>
            <h2 :id="`sql-group-${s.id}`" class="ref-group__title">{{ s.label }}</h2>
            <span class="ref-group__desc">{{ s.desc }}</span>
            <span class="ref-group__count">{{ pad(s.items.length) }} 条</span>
          </header>
          <ol class="list list--cols">
            <li v-for="(item, i) in s.items" :key="item.id" class="list__item cmd-card">
              <RouterLink class="list__link" :to="`/sql/${item.id}`">
                <span class="list__num">{{ pad(i + 1) }}</span>
                <span class="list__body">
                  <span class="list__title"><span class="cmd-card__name">{{ item.name }}</span></span>
                  <span class="list__desc">{{ item.tagline }}</span>
                  <span class="cmd-card__syntax">{{ item.syntax }}</span>
                </span>
                <span class="list__meta cmd-card__meta">
                  <span class="tag">{{ item.level }}</span>
                </span>
              </RouterLink>
            </li>
          </ol>
        </section>
      </template>

      <div v-else class="empty">
        <strong>没有匹配的语句</strong>
        <p>换个关键词，或清除模块 / 级别筛选后重试。</p>
        <button class="btn btn--sm" type="button" @click="reset">清除筛选</button>
      </div>
    </div>
  </div>
</template>