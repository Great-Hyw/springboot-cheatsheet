<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  SQL_MODULES,
  getSqlModule,
  sqlModuleCounts,
  sqlStatements,
  statementsOfModule,
} from '../data/sql'

const route = useRoute()
const router = useRouter()

const keyword = ref('')
const level = ref('全部')
const activeModule = computed(() => String(route.query.module || ''))

watch(activeModule, () => {})

const sections = computed(() => {
  const kw = keyword.value.trim().toLowerCase()
  const filtered = sqlStatements.filter((s) => {
    if (activeModule.value && s.module !== activeModule.value) return false
    if (level.value !== '全部' && s.level !== level.value) return false
    if (!kw) return true
    return [s.name, s.tagline, s.plain, s.syntax, ...s.tags].join(' ').toLowerCase().includes(kw)
  })
  return SQL_MODULES.filter((m) => !activeModule.value || m.id === activeModule.value)
    .map((m) => ({ ...m, items: filtered.filter((s) => s.module === m.id) }))
    .filter((m) => m.items.length)
})

const totalVisible = computed(() => sections.value.reduce((n, s) => n + s.items.length, 0))

function setModule(id) {
  router.replace({ path: '/sql/list', query: id ? { module: id } : {} })
}

function reset() {
  keyword.value = ''
  level.value = '全部'
  setModule('')
}
</script>

<template>
  <div class="main-inner main-inner--wide">
    <nav class="crumb" aria-label="面包屑">
      <RouterLink to="/sql">SQL 速查</RouterLink>
      <span>/</span>
      <span>全部语句</span>
    </nav>

    <header class="cmd-list-head">
      <span class="cmd-tool-badge cmd-tool-badge--lg" style="background: #2b6cb0">SQL</span>
      <div>
        <h1>SQL 语句速查</h1>
        <p>七个模块、{{ sqlStatements.length }} 条常用语句；每条都带真实语法、可执行示例和官方 MySQL 手册链接。</p>
        <div class="cmd-list-meta">
          <span>{{ sqlStatements.length }} 条语句</span>
          <span>·</span>
          <span>{{ SQL_MODULES.length }} 个模块</span>
          <span>·</span>
          <span>示例在 MySQL 8.0.46 实测</span>
        </div>
      </div>
    </header>

    <div class="filter-bar cmd-filter-bar">
      <div class="filter-search">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
        <input v-model="keyword" type="search" placeholder="搜语句名、用途或关键字：JOIN、索引、事务…" />
      </div>
      <div class="filter-chips" role="group" aria-label="按难度筛选">
        <button
          v-for="lv in ['全部', '入门', '进阶']"
          :key="lv"
          type="button"
          class="filter-chip"
          :class="{ active: level === lv }"
          @click="level = lv"
        >
          {{ lv }}
        </button>
      </div>
    </div>

    <div class="cmd-mod-chips" role="group" aria-label="按模块筛选">
      <button type="button" class="filter-chip" :class="{ active: !activeModule }" @click="setModule('')">全部模块</button>
      <button
        v-for="m in SQL_MODULES"
        :key="m.id"
        type="button"
        class="filter-chip"
        :class="{ active: activeModule === m.id }"
        @click="setModule(m.id)"
      >
        {{ m.label }} <span class="chip-count">{{ sqlModuleCounts.get(m.id) || 0 }}</span>
      </button>
    </div>

    <template v-if="totalVisible">
      <section v-for="m in sections" :key="m.id" class="cmd-section">
        <div class="cmd-section__head">
          <h2>{{ m.label }}</h2>
          <p>{{ m.desc }}</p>
          <span class="cmd-section__count">{{ m.items.length }} 条</span>
        </div>
        <div class="cmd-grid">
          <RouterLink v-for="s in m.items" :key="s.id" class="cmd-card" :to="`/sql/${s.id}`">
            <div class="cmd-card__top">
              <code class="cmd-card__name">{{ s.name }}</code>
              <span class="tag" :class="{ 'tag--adv': s.level === '进阶' }">{{ s.level }}</span>
            </div>
            <p class="cmd-card__tagline">{{ s.tagline }}</p>
            <code class="cmd-card__syntax">{{ s.syntax }}</code>
            <div class="cmd-card__tags">
              <span v-for="t in s.tags.slice(0, 3)" :key="t" class="tag">{{ t }}</span>
            </div>
          </RouterLink>
        </div>
      </section>
    </template>

    <div v-else class="empty">
      <strong>没有匹配的语句</strong>
      <p>换个关键词，或切回「全部模块 / 全部难度」。</p>
      <div class="empty-actions">
        <button type="button" class="btn" @click="reset">清除筛选</button>
        <RouterLink class="btn" to="/sql">回到 SQL 首页</RouterLink>
      </div>
    </div>
  </div>
</template>