<script setup>
/**
 * 侧边栏（v4）：四段式导航。
 * 顺序固定为 Spring 知识体系（置顶、默认展开、浅绿底高亮）→ 工程实战 → 求职面试 → 速查工具（默认折叠），
 * 每组标题带动态篇数徽标；底部保留「首页 / 我的收藏 / 关于」与内容核查说明。
 * ≤1099px 时本组件作为抽屉使用（由 App.vue 控制 open），顶部额外提供搜索入口。
 */
import { useRoute } from 'vue-router'
import { isLinkActive, useNavGroups } from '../composables/useNavGroups'
import { useSearch } from '../composables/useSearch'

defineProps({ open: { type: Boolean, default: false } })
const emit = defineEmits(['close'])

const route = useRoute()
const { openSearch } = useSearch()
const { sidebarSections, sidebarFooter } = useNavGroups()

/** 当前路由是否落在该段里（决定抽屉/窄屏下默认展开哪段）。 */
function sectionHasActive(section) {
  return section.links.some((link) => isLinkActive(link, route.path))
}

/** 只默认展开 Spring 段；其余段在当前路由命中时展开，速查工具默认折叠。 */
function isSectionOpen(section) {
  if (section.alwaysOpen) return true
  return sectionHasActive(section)
}

/** 抽屉里点搜索：先关抽屉，再打开全局搜索弹窗。 */
function openSearchFromDrawer() {
  emit('close')
  openSearch()
}
</script>

<template>
  <aside id="site-sidebar" class="sidebar nav-sidebar" :class="{ open }" aria-label="侧边导航">
    <div class="sidebar-head">
      <span class="sidebar-title">导航</span>
      <button class="icon-btn sidebar-close" type="button" aria-label="关闭导航菜单" @click="$emit('close')">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
          <path d="M6 6l12 12M18 6L6 18" stroke-linecap="round" />
        </svg>
      </button>
    </div>

    <div class="sidebar-inner">
      <button class="sidebar-search" type="button" aria-label="打开搜索" @click="openSearchFromDrawer">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
        <span class="sidebar-search__text">搜索注解 / 专题 / 知识库</span>
        <kbd>⌘K</kbd>
      </button>

      <details
        v-for="section in sidebarSections"
        :key="section.id"
        class="side-group nav-section"
        :class="`nav-section--${section.type}`"
        :open="isSectionOpen(section)"
      >
        <summary class="side-label">
          <span class="side-label__dot" aria-hidden="true"></span>
          <span class="side-label__text">{{ section.label }}</span>
          <span v-if="section.count" class="side-label__count">{{ section.count }}</span>
        </summary>
        <RouterLink
          v-for="link in section.links"
          :key="link.id"
          class="side-link"
          :class="[{ active: isLinkActive(link, route.path) }, { 'side-link--meta': link.meta }]"
          :to="link.to"
          :aria-current="isLinkActive(link, route.path) ? 'page' : null"
        >
          <span v-if="link.color" class="side-dot" :style="{ background: link.color }" aria-hidden="true"></span>
          <span class="side-link__text">{{ link.label }}</span>
          <span v-if="link.note" class="side-link__note">{{ link.note }}</span>
          <span class="side-count">{{ link.count }}</span>
        </RouterLink>
      </details>

      <div class="side-group side-group--plain nav-side-footer">
        <RouterLink
          v-for="link in sidebarFooter"
          :key="link.id"
          class="side-link"
          :class="{ active: isLinkActive(link, route.path) }"
          :to="link.to"
          :aria-current="isLinkActive(link, route.path) ? 'page' : null"
        >
          <span class="side-link__text">{{ link.label }}</span>
          <span v-if="link.count" class="side-count">{{ link.count }}</span>
        </RouterLink>
      </div>

      <div class="side-note">
        <strong>本站怎么保证不瞎写</strong>
        <p>注解的包名与属性对照 Boot 3.5.16 真实依赖索引；常用类与方法用 <code>javap</code> 对照 class 文件；命令对照官方 man / git 文档；SQL 在真实 MySQL 8.0 上执行过；专题规划内容对照官方文档，链接逐条核实。全部附出处，并有独立核查。</p>
        <RouterLink to="/about" style="font-size: 12px; font-weight: 600">查看核查方法 →</RouterLink>
      </div>
    </div>
  </aside>
</template>