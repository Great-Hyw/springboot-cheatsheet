<script setup>
import { onMounted, onUnmounted, ref } from 'vue'
import { useRoute } from 'vue-router'

defineProps({
  items: { type: Array, default: () => [] },
  activeId: { type: String, default: '' },
})

// 桌面端常驻展开（右栏 sticky），平板 / 手机折叠成页首的「本页目录」卡片。
const route = useRoute()
const compact = ref(false)
const open = ref(true)
const tocRef = ref(null)
let mq = null

function sync(event) {
  compact.value = event.matches
  open.value = !event.matches
}

onMounted(() => {
  mq = window.matchMedia('(max-width: 1179px)')
  compact.value = mq.matches
  open.value = !mq.matches
  mq.addEventListener('change', sync)
})

onUnmounted(() => {
  if (mq) mq.removeEventListener('change', sync)
})

function go(id) {
  const el = document.getElementById(id)
  if (el) {
    el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    if (compact.value) {
      open.value = false
      if (tocRef.value) tocRef.value.open = false
    }
  }
}

function onToggle(event) {
  open.value = event.target.open
}
</script>

<template>
  <details v-if="items.length" ref="tocRef" class="doc-toc" :open="open" @toggle="onToggle">
    <summary>
      <span class="doc-toc__label">本页目录</span>
      <span class="doc-toc__count">{{ items.length }}</span>
      <svg
        class="doc-toc__chevron"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        aria-hidden="true"
      >
        <path d="m6 9 6 6 6-6" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
    </summary>
    <nav class="doc-toc__list" aria-label="本页目录">
      <a
        v-for="h in items"
        :key="h.id"
        :href="`#${route.path}#${h.id}`"
        :class="{ active: activeId === h.id, lv3: h.level === 3 }"
        @click.prevent="go(h.id)"
      >
        {{ h.text }}
      </a>
    </nav>
  </details>
</template>