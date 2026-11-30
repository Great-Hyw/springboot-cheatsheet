<script setup>
import { useRouter } from 'vue-router'

const props = defineProps({
  fallback: { type: String, default: '/' },
})

const router = useRouter()

function goBack() {
  // 有站内上一页就回退，直接打开详情页时退回列表页兜底。
  if (window.history.state && window.history.state.back) router.back()
  else router.push(props.fallback)
}
</script>

<template>
  <button class="back-btn" type="button" aria-label="返回上一页" @click="goBack">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
      <path d="M19 12H5m6-6-6 6 6 6" stroke-linecap="round" stroke-linejoin="round" />
    </svg>
    返回
  </button>
</template>
