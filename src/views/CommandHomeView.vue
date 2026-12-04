<script setup>
import { computed } from 'vue'
import {
  COMMAND_TOOLS,
  commandModuleCounts,
  commandStats,
  featuredCommands,
  getToolModules,
} from '../data/commands'

const tools = computed(() =>
  COMMAND_TOOLS.map((t) => ({
    ...t,
    modules: getToolModules(t.id).map((m) => ({
      ...m,
      count: commandModuleCounts.get(m.id) || 0,
    })),
    count: commandStats.byTool[t.id] || 0,
    featured: (featuredCommands[t.id] || []).slice(0, 4),
  })),
)

function pad(n) {
  return String(n).padStart(2, '0')
}
</script>

<template>
  <div class="page">
    <div class="wrap">
      <header class="page-head">
        <p class="eyebrow">Reference · Linux / Git / cURL</p>
        <h1 class="page-title">命令速查</h1>
        <p class="lede">
          Linux、Git 与 cURL 分开收录，共 {{ commandStats.total }} 条高频命令。每条给出语法、常用选项、
          真实示例，以及「看起来能用其实会出事」的坑。
        </p>
        <p class="page-meta">
          <span class="mono">{{ commandStats.total }} 条命令</span>
          <span aria-hidden="true">/</span>
          <span class="mono">{{ commandStats.modules }} 个模块</span>
          <span aria-hidden="true">/</span>
          <span class="mono">{{ COMMAND_TOOLS.length }} 个工具</span>
        </p>
      </header>

      <div class="ref-stats">
        <div class="ref-stat">
          <span class="ref-stat__num">{{ commandStats.total }}</span>
          <span class="ref-stat__label">命令总数</span>
        </div>
        <div class="ref-stat">
          <span class="ref-stat__num">{{ commandStats.byTool.linux || 0 }}</span>
          <span class="ref-stat__label">Linux</span>
        </div>
        <div class="ref-stat">
          <span class="ref-stat__num">{{ commandStats.byTool.git || 0 }}</span>
          <span class="ref-stat__label">Git</span>
        </div>
        <div class="ref-stat">
          <span class="ref-stat__num">{{ commandStats.byTool.curl || 0 }}</span>
          <span class="ref-stat__label">cURL</span>
        </div>
      </div>

      <div class="ref-toolswitch">
        <span class="ref-toolswitch__label">按工具进入</span>
        <RouterLink
          v-for="t in tools"
          :key="t.id"
          class="chip"
          :to="`/commands/${t.id}`"
        >
          {{ t.label }}<span class="badge">{{ t.count }}</span>
        </RouterLink>
      </div>

      <section
        v-for="t in tools"
        :key="t.id"
        class="ref-tool"
        :aria-labelledby="`cmd-tool-${t.id}`"
      >
        <header class="ref-tool__head">
          <h2 :id="`cmd-tool-${t.id}`" class="ref-tool__title">
            {{ t.label }}
            <span class="ref-tool__mark">TOOL / {{ t.short.toUpperCase() }}</span>
          </h2>
          <span class="ref-tool__aside">{{ t.count }} 条 · {{ t.modules.length }} 个模块</span>
        </header>
        <p class="ref-lede">{{ t.desc }}</p>

        <ol class="list list--cols ref-list-gap">
          <li v-for="(m, i) in t.modules" :key="m.id" class="list__item cmd-mod-card">
            <RouterLink class="list__link" :to="{ path: `/commands/${t.id}`, query: { module: m.id } }">
              <span class="list__num">{{ pad(i + 1) }}</span>
              <span class="list__body">
                <span class="list__title">
                  {{ m.label }}<span class="cmd-mod-card__mark"> · {{ m.short }}</span>
                </span>
                <span class="list__desc">{{ m.desc }}</span>
              </span>
              <span class="list__meta">{{ m.count }} 条</span>
            </RouterLink>
          </li>
        </ol>

        <ol v-if="t.featured.length" class="list list--tight ref-list-gap">
          <li v-for="(c, i) in t.featured" :key="c.id" class="list__item">
            <RouterLink class="list__link" :to="`/commands/${t.id}/${c.id}`">
              <span class="list__num">{{ pad(i + 1) }}</span>
              <span class="list__body">
                <span class="list__title"><span class="cmd-card__name">{{ c.name }}</span></span>
                <span class="list__desc">{{ c.tagline }}</span>
              </span>
              <span class="list__meta">{{ c.level }}</span>
            </RouterLink>
          </li>
        </ol>

        <div class="ref-more">
          <RouterLink class="btn" :to="`/commands/${t.id}`">
            全部 {{ t.count }} 条 {{ t.short }} 命令 →
          </RouterLink>
        </div>
      </section>

      <p class="ref-note">
        示例默认在 bash 下执行；涉及权限、磁盘与强制推送的命令会额外标出风险。
        拿不准影响范围时，先用 --dry-run、-n 或 man 翻一眼再加参数。
      </p>
    </div>
  </div>
</template>