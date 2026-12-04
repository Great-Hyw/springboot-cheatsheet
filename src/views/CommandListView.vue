<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  COMMAND_TOOLS,
  commandModuleCounts,
  getCommandTool,
  getToolCommands,
  getToolModules,
} from '../data/commands'

const route = useRoute()
const router = useRouter()

const toolId = computed(() => String(route.params.tool || ''))
const tool = computed(() => getCommandTool(toolId.value))
const modules = computed(() => getToolModules(toolId.value))
const commands = computed(() => getToolCommands(toolId.value))

const keyword = ref('')
const level = ref('全部')
const LEVELS = ['全部', '入门', '进阶']
const activeModule = computed(() => String(route.query.module || ''))

watch(toolId, () => {
  keyword.value = ''
  level.value = '全部'
})

const visibleModuleSections = computed(() => {
  const kw = keyword.value.trim().toLowerCase()
  const filtered = commands.value.filter((c) => {
    if (activeModule.value && c.module !== activeModule.value) return false
    if (level.value !== '全部' && c.level !== level.value) return false
    if (!kw) return true
    return [c.name, c.tagline, c.plain, c.syntax, ...(c.tags || []), ...(c.options || []).map((o) => o.flag)]
      .join(' ')
      .toLowerCase()
      .includes(kw)
  })
  return modules.value
    .filter((m) => !activeModule.value || m.id === activeModule.value)
    .map((m) => ({ ...m, items: filtered.filter((c) => c.module === m.id) }))
    .filter((m) => m.items.length)
})

const totalVisible = computed(() => visibleModuleSections.value.reduce((n, s) => n + s.items.length, 0))
const hasFilter = computed(
  () => !!activeModule.value || level.value !== '全部' || keyword.value.trim() !== '',
)

function setModule(id) {
  router.replace({
    path: `/commands/${toolId.value}`,
    query: id ? { module: id } : {},
  })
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
      <template v-if="tool">
        <header class="page-head">
          <p class="eyebrow">Reference · Commands / {{ tool.short }}</p>
          <h1 class="page-title">{{ tool.label }}</h1>
          <p class="lede">{{ tool.desc }}</p>
          <p class="page-meta">
            <span class="mono">{{ commands.length }} 条</span>
            <span aria-hidden="true">/</span>
            <span class="mono">{{ modules.length }} 个模块</span>
          </p>
        </header>

        <div class="ref-toolswitch">
          <span class="ref-toolswitch__label">切换工具</span>
          <RouterLink to="/commands" class="chip">总览</RouterLink>
          <RouterLink
            v-for="t in COMMAND_TOOLS"
            :key="t.id"
            class="chip"
            :class="{ 'is-active': t.id === tool.id }"
            :aria-current="t.id === tool.id ? 'page' : undefined"
            :to="`/commands/${t.id}`"
          >
            {{ t.label }}
          </RouterLink>
        </div>

        <div class="ref-toolbar">
          <label class="ref-search">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
            <input
              v-model="keyword"
              type="search"
              placeholder="搜索命令、选项或说明…"
              aria-label="搜索命令"
            />
          </label>
          <div class="ref-toolbar__aside">
            <span class="ref-count">{{ totalVisible }} / {{ commands.length }}</span>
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
            全部<span class="badge">{{ commands.length }}</span>
          </button>
          <button
            v-for="m in modules"
            :key="m.id"
            class="chip"
            type="button"
            :class="{ 'is-active': activeModule === m.id }"
            :aria-pressed="activeModule === m.id"
            @click="setModule(m.id)"
          >
            {{ m.short }}<span class="badge">{{ commandModuleCounts.get(m.id) || 0 }}</span>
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
              ，模块「{{ modules.find((m) => m.id === activeModule)?.label }}」
            </template>
          </span>
          <button class="ref-reset" type="button" @click="reset">清除筛选</button>
        </div>

        <template v-if="visibleModuleSections.length">
          <section
            v-for="s in visibleModuleSections"
            :key="s.id"
            class="ref-group"
            :aria-labelledby="`cmd-group-${s.id}`"
          >
            <header class="ref-group__head">
              <span class="ref-group__dot" aria-hidden="true"></span>
              <h2 :id="`cmd-group-${s.id}`" class="ref-group__title">{{ s.label }}</h2>
              <span class="ref-group__desc">{{ s.desc }}</span>
              <span class="ref-group__count">{{ pad(s.items.length) }} 条</span>
            </header>
            <ol class="list list--cols">
              <li v-for="(item, i) in s.items" :key="item.id" class="list__item cmd-card">
                <RouterLink class="list__link" :to="`/commands/${tool.id}/${item.id}`">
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
          <strong>没有匹配的命令</strong>
          <p>换个关键词，或清除模块 / 级别筛选后重试。</p>
          <button class="btn btn--sm" type="button" @click="reset">清除筛选</button>
        </div>
      </template>

      <div v-else class="empty">
        <strong>没有这个工具</strong>
        <p>命令速查目前只收录 Linux 与 Git 两类。</p>
        <RouterLink class="btn btn--sm" to="/commands">返回命令速查</RouterLink>
      </div>
    </div>
  </div>
</template>