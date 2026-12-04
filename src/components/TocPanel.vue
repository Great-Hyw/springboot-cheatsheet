<script setup>
/**
 * 本页目录（TOC）v5。
 * 桌面端（≥1280px）常驻右栏并随页面 sticky；平板 / 手机折叠成页首的 <details> 卡片，
 * 点击条目后自动收起。知识库详情页复用本组件，props 接口固定为 items / activeId。
 */
import { onMounted, onUnmounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'

defineProps({
  items: { type: Array, default: () => [] },
  activeId: { type: String, default: '' },
})

const route = useRoute()
const router = useRouter()
const compact = ref(false)
const open = ref(true)
const tocRef = ref(null)
let mq = null

function sync(event) {
  compact.value = event.matches
  open.value = !event.matches
}

onMounted(() => {
  mq = window.matchMedia('(width < 1280px)')
  compact.value = mq.matches
  open.value = !mq.matches
  mq.addEventListener('change', sync)
})

onUnmounted(() => {
  if (mq) mq.removeEventListener('change', sync)
})

// 仅折叠态需要把用户手动开合写回 open，避免与 :open 绑定打架
function onToggle(event) {
  if (compact.value) open.value = event.target.open
}

async function go(id) {
  const el = document.getElementById(id)
  if (!el) return
  // hash 路由的真实片段形如 #/topics/…#sec-1；用 router 更新，避免 #sec-1 覆盖路由。
  await router.push({ path: route.path, query: route.query, hash: `#${id}` })
  el.scrollIntoView({ behavior: 'smooth', block: 'start' })
  if (compact.value && tocRef.value) tocRef.value.open = false
}

function pad(n) {
  return String(n).padStart(2, '0')
}
</script>

<template>
  <details ref="tocRef" class="doc-toc" :open="open" aria-label="本页目录" @toggle="onToggle">
    <summary class="doc-toc__summary">
      <span class="doc-toc__label">本页目录</span>
      <span class="doc-toc__count">{{ items.length }} 节</span>
      <svg class="doc-toc__chevron" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
        <path
          d="M3 4.5 6 7.5 9 4.5"
          fill="none"
          stroke="currentColor"
          stroke-width="1.2"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
    </summary>

    <nav class="doc-toc__nav" aria-label="本页目录">
      <ol v-if="items.length" class="doc-toc__list">
        <li
          v-for="(item, i) in items"
          :key="item.id"
          :class="['doc-toc__item', `doc-toc__item--lv${item.level}`]"
        >
          <a
            :href="router.resolve({ path: route.path, query: route.query, hash: `#${item.id}` }).href"
            :class="['doc-toc__link', { 'is-active': item.id === activeId }]"
            @click.prevent="go(item.id)"
          >
            <span class="doc-toc__num" aria-hidden="true">{{ pad(i + 1) }}</span>
            <span class="doc-toc__text">{{ item.text }}</span>
          </a>
        </li>
      </ol>
      <p v-else class="doc-toc__empty">正文暂无小节</p>
    </nav>
  </details>
</template>