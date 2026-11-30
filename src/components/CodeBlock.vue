<script setup>
import { computed, ref } from 'vue'
import { highlightCode } from '../utils/highlight'
import { copyText } from '../utils/clipboard'

const props = defineProps({
  code: { type: String, required: true },
  lang: { type: String, default: 'java' },
  title: { type: String, default: 'Java' },
})

const toast = ref('')
const html = computed(() => highlightCode(props.code, props.lang))

async function copy() {
  const ok = await copyText(props.code)
  toast.value = ok ? '已复制 ✓' : '复制失败'
  setTimeout(() => (toast.value = ''), 1800)
}
</script>

<template>
  <div class="code-block">
    <div class="code-block__head">
      <span class="code-block__dots" aria-hidden="true"><i></i><i></i><i></i></span>
      <span class="code-block__title">{{ title }}</span>
      <button class="code-block__copy" type="button" @click="copy">{{ toast || '复制代码' }}</button>
    </div>
    <pre><code v-html="html"></code></pre>
  </div>
</template>