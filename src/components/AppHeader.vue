<script setup>
/**
 * 顶部导航（v4）：品牌块 + 四组下拉导航 + 搜索 / 收藏 / 主题。
 *
 * 布局目标（见 docs/DESIGN-V4.md §3）：
 * - ≥1100px 品牌块固定 232px，导航紧贴品牌右缘，四个分组等分吃掉剩余宽度，消除中间死区；
 * - 1100–1279px 搜索收成 40px 图标按钮，给导航让出空间；
 * - ≤1099px 隐藏分组导航，改用汉堡按钮打开侧栏抽屉（抽屉里同样有这 4 组链接）。
 * 交互：hover 展开（离开 120ms 后收起，仅精确指针设备）、点击切换、Escape 关闭、
 * 点击面板外关闭；aria-haspopup / aria-expanded 同步，当前路由所在分组高亮。
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useFavorites } from '../composables/useFavorites'
import { isLinkActive, navGroupForPath, useNavGroups } from '../composables/useNavGroups'
import { useSearch } from '../composables/useSearch'
import { useTheme } from '../composables/useTheme'

defineProps({ sidebarOpen: { type: Boolean, default: false } })
defineEmits(['toggle-sidebar'])

const route = useRoute()
const { total: favoriteTotal } = useFavorites()
const { openSearch } = useSearch()
const { isDark, label: themeLabel, toggleTheme } = useTheme()
const { navGroups } = useNavGroups()

const navRef = ref(null)
const openId = ref('')
// 当前路由落在哪个分组（/topics/spring-core → spring 高亮，/sql → utility 高亮）
const activeGroupId = computed(() => navGroupForPath(route.path))

let closeTimer = null
// 面板当前是不是被 hover 打开的次数：hover 已打开时，第一次点击不再“切换关闭”，
// 否则桌面端“移上去展开→再点一下”会立刻消失，手感很怪。
let openedByHover = false
// 只有精确指针设备才用 hover 展开，触屏设备统一靠点击，避免“点开就立刻被 hover 逻辑关掉”
const canHover = () => !window.matchMedia || window.matchMedia('(hover: hover) and (pointer: fine)').matches

function clearCloseTimer() {
  if (closeTimer) {
    clearTimeout(closeTimer)
    closeTimer = null
  }
}

function openPanel(id) {
  clearCloseTimer()
  openId.value = id
}

function closePanels() {
  clearCloseTimer()
  openedByHover = false
  openId.value = ''
}

function togglePanel(id) {
  clearCloseTimer()
  if (openId.value === id) {
    // 悬停打开后的第一次点击保持展开；再点一次才收起
    if (openedByHover) {
      openedByHover = false
      return
    }
    openId.value = ''
    return
  }
  openedByHover = false
  openId.value = id
}

function scheduleClose() {
  clearCloseTimer()
  closeTimer = setTimeout(() => {
    openId.value = ''
    closeTimer = null
    openedByHover = false
  }, 120)
}

function onItemEnter(id) {
  if (!canHover()) return
  openPanel(id)
  openedByHover = true
}

function onItemLeave() {
  if (canHover()) scheduleClose()
}

function focusTrigger(id) {
  const trigger = navRef.value?.querySelector(`[data-nav-id="${id}"]`)
  if (trigger) trigger.focus()
}

/** Escape 关闭面板并把焦点还给触发按钮；按在按钮上时由按钮自己的 keydown 先处理。 */
function onWindowKeydown(event) {
  if (event.key !== 'Escape' || !openId.value) return
  const id = openId.value
  closePanels()
  nextTick(() => focusTrigger(id))
}

/** 点击导航区域之外关闭面板。 */
function onDocumentPointerDown(event) {
  if (!openId.value) return
  if (navRef.value && navRef.value.contains(event.target)) return
  closePanels()
}

/** 面板内链接跳转后立刻收起，避免路由变了面板还挂着。 */
function onTriggerKeydown(event, id) {
  if (event.key === 'Escape') {
    event.stopPropagation()
    closePanels()
    return
  }
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    openPanel(id)
    nextTick(() => {
      const panel = document.getElementById(`nav-panel-${id}`)
      const first = panel?.querySelector('a[href], button')
      if (first) first.focus()
    })
  }
}

watch(
  () => route.fullPath,
  () => closePanels(),
)

onMounted(() => {
  document.addEventListener('pointerdown', onDocumentPointerDown)
  window.addEventListener('keydown', onWindowKeydown)
})

onBeforeUnmount(() => {
  clearCloseTimer()
  document.removeEventListener('pointerdown', onDocumentPointerDown)
  window.removeEventListener('keydown', onWindowKeydown)
})
</script>

<template>
  <header class="site-header">
    <div class="header-inner">
      <button
        class="icon-btn menu-btn"
        type="button"
        aria-label="打开导航菜单"
        aria-controls="site-sidebar"
        :aria-expanded="sidebarOpen"
        @click="$emit('toggle-sidebar')"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
          <path d="M4 6h16M4 12h16M4 18h16" stroke-linecap="round" />
        </svg>
      </button>

      <RouterLink to="/" class="brand" aria-label="SpringBoot 速查首页">
        <span class="brand-mark">SB</span>
        <span class="brand-text">
          <strong>SpringBoot 速查</strong>
          <small>注解 · 知识 · 专题 · SQL · API · 命令</small>
        </span>
        <span class="brand-badge">3.5</span>
      </RouterLink>

      <nav ref="navRef" class="top-nav" aria-label="主导航">
        <div
          v-for="group in navGroups"
          :key="group.id"
          class="nav-item"
          :class="[`nav-item--${group.type}`, { 'is-open': openId === group.id, 'is-active': activeGroupId === group.id }]"
          @mouseenter="onItemEnter(group.id)"
          @mouseleave="onItemLeave"
        >
          <button
            class="nav-trigger"
            type="button"
            :data-nav-id="group.id"
            :aria-controls="`nav-panel-${group.id}`"
            :aria-expanded="openId === group.id ? 'true' : 'false'"
            aria-haspopup="true"
            @click="togglePanel(group.id)"
            @keydown="onTriggerKeydown($event, group.id)"
          >
            <span class="nav-trigger__label">{{ group.label }}</span>
            <svg class="nav-trigger__chevron" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
              <path d="m3 4.5 3 3 3-3" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </button>

          <!-- Spring 体系：知识地图 / 知识库 + 6 个模块，右侧学习路径 -->
          <div
            v-if="group.panel === 'spring'"
            :id="`nav-panel-${group.id}`"
            v-show="openId === group.id"
            class="nav-panel nav-panel--spring"
            role="region"
            :aria-label="`${group.label}导航`"
          >
            <div class="nav-panel__main">
              <div class="nav-panel__entries">
                <RouterLink
                  v-for="entry in group.entries"
                  :key="entry.id"
                  class="nav-entry"
                  :class="{ active: isLinkActive(entry, route.path) }"
                  :to="entry.to"
                  @click="closePanels"
                >
                  <span class="nav-entry__title">{{ entry.label }}</span>
                  <span class="nav-entry__count">{{ entry.count }}</span>
                  <span class="nav-entry__desc">{{ entry.desc }}</span>
                </RouterLink>
              </div>
              <p class="nav-panel__caption">
                <span>{{ group.modules.length }} 个模块</span>
                <span>{{ group.count }} 篇原理</span>
              </p>
              <div class="nav-modules">
                <RouterLink
                  v-for="item in group.modules"
                  :key="item.id"
                  class="nav-module"
                  :class="{ active: isLinkActive(item, route.path) }"
                  :to="item.to"
                  :title="`${item.label} · ${item.count} 篇`"
                  @click="closePanels"
                >
                  <span class="nav-module__dot" :style="{ background: item.color }" aria-hidden="true"></span>
                  <span class="nav-module__name">{{ item.short }}</span>
                  <span class="nav-module__count">{{ item.count }}</span>
                </RouterLink>
              </div>
            </div>
            <div class="nav-panel__aside">
              <p class="nav-aside__title">学习路径</p>
              <RouterLink
                v-for="step in group.steps"
                :key="step.no"
                class="nav-step"
                :to="step.to"
                @click="closePanels"
              >
                <span class="nav-step__no">{{ step.no }}</span>
                <span class="nav-step__label">{{ step.label }}</span>
              </RouterLink>
              <RouterLink class="nav-aside__more" to="/topics" @click="closePanels">完整知识地图 →</RouterLink>
            </div>
          </div>

          <!-- 工程实战 / 求职面试 / 速查：单列列表 -->
          <div
            v-else
            :id="`nav-panel-${group.id}`"
            v-show="openId === group.id"
            class="nav-panel nav-panel--list"
            role="region"
            :aria-label="`${group.label}导航`"
          >
            <p class="nav-panel__caption">
              <span>{{ group.label }}</span>
              <span v-if="group.count">{{ group.count }} 篇</span>
            </p>
            <div class="nav-panel__list">
              <RouterLink
                v-for="link in group.links"
                :key="link.id"
                class="nav-link"
                :class="{ active: isLinkActive(link, route.path) }"
                :to="link.to"
                @click="closePanels"
              >
                <span class="nav-link__dot" :style="{ background: link.color }" aria-hidden="true"></span>
                <span class="nav-link__text">
                  <span class="nav-link__label">{{ link.label }}</span>
                  <span v-if="link.desc" class="nav-link__desc">{{ link.desc }}</span>
                </span>
                <span v-if="link.note" class="nav-link__note">{{ link.note }}</span>
                <span class="nav-link__count">{{ link.count }}</span>
              </RouterLink>
            </div>
          </div>
        </div>
      </nav>

      <div class="header-actions">
        <button class="search-trigger" type="button" aria-label="打开搜索" title="搜索（⌘K）" @click="openSearch">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <span class="search-trigger__text">搜索注解 / 知识 / 专题 / SQL / API / 命令</span>
          <kbd>⌘K</kbd>
        </button>

        <RouterLink
          to="/favorites"
          class="icon-btn fav-link"
          :aria-label="`我的收藏（${favoriteTotal} 条）`"
          :title="`我的收藏（${favoriteTotal} 条）`"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <path d="M6.5 3h11a1 1 0 0 1 1 1v17l-6.5-4-6.5 4V4a1 1 0 0 1 1-1Z" stroke-linejoin="round" />
          </svg>
          <span v-if="favoriteTotal" class="fav-badge">{{ favoriteTotal }}</span>
        </RouterLink>

        <button class="icon-btn" type="button" :aria-label="themeLabel" :title="themeLabel" @click="toggleTheme">
          <svg v-if="isDark" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <circle cx="12" cy="12" r="4.5" />
            <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" stroke-linecap="round" />
          </svg>
          <svg v-else viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11Z" stroke-linejoin="round" />
          </svg>
        </button>
      </div>
    </div>
  </header>
</template>