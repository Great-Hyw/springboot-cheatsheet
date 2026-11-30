<script setup>
import { computed, ref } from 'vue'
import { copyText } from '../utils/clipboard'
import { useRoute } from 'vue-router'
import CodeBlock from '../components/CodeBlock.vue'
import { getMethod, methodNeighbors, methodsOfGroup } from '../data/methods'
import BackButton from '../components/BackButton.vue'

const route = useRoute()
const methodId = computed(() => String(route.params.id || ''))
const method = computed(() => getMethod(methodId.value))
const neighbors = computed(() => methodNeighbors(methodId.value))

const related = computed(() => {
  if (!method.value) return []
  return methodsOfGroup(method.value.groupId)
    .filter((m) => m.id !== method.value.id)
    .slice(0, 6)
})

const pitfalls = computed(() => {
  if (!method.value) return []
  return String(method.value.pitfalls || '')
    .split(/\n+/)
    .map((s) => s.replace(/^\s*\d+\.\s*/, '').trim())
    .filter(Boolean)
})

const copied = ref(false)
const failed = ref(false)
async function copyFqcn() {
  const ok = await copyText(method.value.fqcn)
  copied.value = ok
  failed.value = !ok
  setTimeout(() => { copied.value = false; failed.value = false }, 1600)
}
</script>

<template>
  <div class="main-inner">
    <template v-if="method">
      <BackButton fallback="/methods" />
      <nav class="crumb" aria-label="面包屑">
        <RouterLink to="/methods">常用类与方法</RouterLink>
        <span>/</span>
        <span>{{ method.groupLabel }}</span>
        <span>/</span>
        <span>{{ method.title }}</span>
      </nav>

      <header class="cmd-detail-head">
        <div class="cmd-detail-head__main">
          <span class="cmd-tool-badge" :style="{ background: method.groupColor }">{{ method.groupIcon }}</span>
          <div>
            <h1 class="cmd-detail-name">{{ method.title }}</h1>
            <p class="cmd-detail-tagline method-fqcn">
              <code>{{ method.fqcn }}</code>
            </p>
            <div class="cmd-detail-meta">
              <span class="tag">{{ method.groupLabel }}</span>
              <span class="tag" :class="{ 'tag--adv': method.level === '进阶' }">{{ method.level }}</span>
              <span class="tag">since {{ method.since }}</span>
              <span class="tag">{{ method.methods.length }} 条方法</span>
            </div>
          </div>
        </div>
        <button class="fav-btn" type="button" @click="copyFqcn">{{ failed ? '复制失败' : copied ? '已复制 ✓' : '复制全限定名' }}</button>
      </header>

      <section class="plain-box">
        <p>{{ method.summary }}</p>
      </section>

      <section class="detail-block">
        <h2 class="block-title">常用方法 <small>签名按 Boot 3.5.16 的 class 文件核对</small></h2>
        <div class="api-methods">
          <div v-for="(m, i) in method.methods" :key="i" class="api-method">
            <code class="api-method__sig">{{ m.signature }}</code>
            <p>{{ m.desc }}</p>
          </div>
        </div>
      </section>

      <section class="detail-block">
        <h2 class="block-title">照着抄 <small>示例在证据工程里编译过</small></h2>
        <p v-if="method.example.title" class="api-example-note">{{ method.example.title }}</p>
        <CodeBlock :code="method.example.code" :lang="method.example.lang" title="示例" />
      </section>

      <section v-if="pitfalls.length" class="detail-block">
        <h2 class="block-title">容易踩的坑</h2>
        <ul class="note-list">
          <li v-for="(p, i) in pitfalls" :key="i">{{ p }}</li>
        </ul>
      </section>

      <section v-if="method.sources.length" class="detail-block">
        <h2 class="block-title">官方文档</h2>
        <ul class="doc-links">
          <li v-for="d in method.sources" :key="d.url">
            <a :href="d.url" target="_blank" rel="noopener noreferrer">{{ d.label }}</a>
            <span>{{ d.url }}</span>
          </li>
        </ul>
      </section>

      <section v-if="related.length" class="detail-block">
        <h2 class="block-title">同组顺带看看</h2>
        <div class="related-chips">
          <RouterLink v-for="r in related" :key="r.id" class="chip chip--cmd" :to="`/methods/${r.id}`">
            <code>{{ r.title }}</code>
            <span>{{ r.summary }}</span>
          </RouterLink>
        </div>
      </section>

      <nav class="detail-pager">
        <RouterLink v-if="neighbors.prev" class="pager-link" :to="`/methods/${neighbors.prev.id}`">
          <span>← 上一个</span>
          <strong>{{ neighbors.prev.title }}</strong>
        </RouterLink>
        <span v-else class="pager-ghost"></span>
        <RouterLink v-if="neighbors.next" class="pager-link pager-link--next" :to="`/methods/${neighbors.next.id}`">
          <span>下一个 →</span>
          <strong>{{ neighbors.next.title }}</strong>
        </RouterLink>
      </nav>
    </template>

    <div v-else class="empty">
      <strong>没有找到这个类</strong>
      <p>可能是链接拼错了，或者数据还没生成。</p>
      <div class="empty-actions">
        <RouterLink class="btn" to="/methods">回到常用类与方法</RouterLink>
        <RouterLink class="btn" to="/">回首页</RouterLink>
      </div>
    </div>
  </div>
</template>

<style scoped>
.method-fqcn {
  margin-top: 4px;
}
.method-fqcn code {
  font-size: 12.5px;
  word-break: break-all;
}
.api-methods {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.api-method {
  padding: 10px 12px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--surface);
}
.api-method__sig {
  display: block;
  font-size: 12.5px;
  line-height: 1.6;
  word-break: break-word;
  color: var(--text);
}
.api-method p {
  margin: 4px 0 0;
  font-size: 12.5px;
  color: var(--text-soft);
}
.api-example-note {
  margin: 0 0 8px;
  font-size: 12.5px;
  color: var(--text-muted);
}
</style>