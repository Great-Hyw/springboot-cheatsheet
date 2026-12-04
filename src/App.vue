<script setup>
import { nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import AppHeader from './components/AppHeader.vue'
import AppSidebar from './components/AppSidebar.vue'
import SearchDialog from './components/SearchDialog.vue'
import SiteFooter from './components/SiteFooter.vue'
import { useSearch } from './composables/useSearch'

const route = useRoute()
const sidebarOpen = ref(false)
const showTop = ref(false)
const { openSearch, open: searchOpen } = useSearch()

// 抽屉打开时，让键盘与读屏停留在抽屉内。
watch([sidebarOpen, searchOpen], ([drawer, search]) => {
  document.body.style.overflow = drawer || search ? 'hidden' : ''
})

watch(sidebarOpen, async (open) => {
  if (!open) return
  await nextTick()
  if (!sidebarOpen.value) return
  const close = document.querySelector('.sidebar-close')
  if (close) {
    // 抽屉开场动画中也可以聚焦，避免把页面移到侧面。
    close.focus({ preventScroll: true })
  }
})

async function closeSidebar(navigate = false) {
  if (!sidebarOpen.value) return
  sidebarOpen.value = false
  await nextTick()
  if (!sidebarOpen.value) {
    const target = navigate ? '#main' : '.menu-btn'
    document.querySelector(target)?.focus({ preventScroll: true })
  }
}

let navMq = null
function onNavMq(event) {
  if (event.matches) sidebarOpen.value = false
}

watch(
  () => route.fullPath,
  () => {
    closeSidebar(true)
  },
)

function isTyping(el) {
  if (!el) return false
  const tag = el.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || el.isContentEditable
}

function onKeydown(e) {
  if (sidebarOpen.value) {
    if (e.key === 'Escape') {
      e.preventDefault()
      closeSidebar()
    } else if (e.key === 'Tab') {
      const links = [...document.querySelectorAll('#site-sidebar :is(button, a[href])')]
      const first = links[0]
      const last = links.at(-1)
      if (!first) return
      const active = document.activeElement
      if (!links.includes(active) || active === (e.shiftKey ? first : last)) {
        e.preventDefault()
        ;(e.shiftKey ? last : first)?.focus()
      }
    }
    return
  }
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault()
    openSearch()
    return
  }
  if (e.key === '/' && !isTyping(e.target)) {
    e.preventDefault()
    openSearch()
  }
}

function onScroll() {
  showTop.value = window.scrollY > 640
}

function backToTop() {
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

// 不能用 href="#main"：hash 路由会把 #main 当成路由路径。这里手动聚焦正文。
function skipToMain() {
  const main = document.getElementById('main')
  if (main) {
    main.focus({ preventScroll: true })
    main.scrollIntoView({ block: 'start' })
  }
}

onMounted(() => {
  window.addEventListener('keydown', onKeydown)
  window.addEventListener('scroll', onScroll, { passive: true })
  navMq = window.matchMedia('(min-width: 1100px)')
  navMq.addEventListener('change', onNavMq)
})
onUnmounted(() => {
  window.removeEventListener('keydown', onKeydown)
  window.removeEventListener('scroll', onScroll)
  if (navMq) navMq.removeEventListener('change', onNavMq)
  document.body.style.overflow = ''
})
</script>

<template>
  <a class="skip-link" href="#main" :inert="sidebarOpen || searchOpen" @click.prevent="skipToMain">跳到正文</a>
  <div class="app-shell">
    <AppHeader :inert="sidebarOpen || searchOpen" :sidebar-open="sidebarOpen" @toggle-sidebar="sidebarOpen = true" />
    <div class="app-body">
      <AppSidebar :open="sidebarOpen" @close="closeSidebar" />
      <div v-if="sidebarOpen" class="sidebar-overlay" aria-hidden="true" @click="closeSidebar()"></div>
      <main id="main" class="app-main" tabindex="-1" :inert="sidebarOpen || searchOpen">
        <RouterView />
      </main>
    </div>
    <SiteFooter :inert="sidebarOpen || searchOpen" />
    <SearchDialog />
    <button
      v-show="showTop && !sidebarOpen && !searchOpen"
      class="to-top show"
      type="button"
      aria-label="回到顶部"
      title="回到顶部"
      @click="backToTop"
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
        <path d="M12 19V5M5 12l7-7 7 7" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
    </button>
  </div>
</template>