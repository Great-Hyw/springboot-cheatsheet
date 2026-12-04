<script setup>
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import CodeBlock from '../components/CodeBlock.vue'
import BackButton from '../components/BackButton.vue'
import { copyText } from '../utils/clipboard'
import {
  METHOD_GROUPS,
  getMethod,
  methodNeighbors,
  methodsOfGroup,
} from '../data/methods'

const route = useRoute()
const methodId = computed(() => String(route.params.id || ''))
const item = computed(() => getMethod(methodId.value))
const group = computed(() =>
  item.value ? METHOD_GROUPS.find((g) => g.id === item.value.groupId) : null,
)

const neighbors = computed(() => methodNeighbors(methodId.value))
const siblings = computed(() =>
  item.value ? methodsOfGroup(item.value.groupId).filter((m) => m.id !== item.value.id).slice(0, 6) : [],
)

const pitfalls = computed(() => {
  const raw = item.value?.pitfalls
  if (!raw) return []
  return String(raw)
    .split(/\n+/)
    .map((line) => line.replace(/^\s*\d+[.、)]\s*/, '').trim())
    .filter(Boolean)
})

const copied = ref(false)
const failed = ref(false)

function host(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

function pad(n) {
  return String(n).padStart(2, '0')
}

async function copyFqcn() {
  const ok = await copyText(item.value.fqcn)
  copied.value = ok
  failed.value = !ok
  setTimeout(() => {
    copied.value = false
    failed.value = false
  }, 1600)
}
</script>

<template>
  <div v-if="item" class="page">
    <div class="wrap">
      <article class="ref-detail">
        <BackButton fallback="/methods" />
        <nav class="breadcrumb" aria-label="面包屑">
          <RouterLink to="/methods">常用类与方法</RouterLink>
          <span class="sep" aria-hidden="true">/</span>
          <span>{{ group?.label || item.groupId }}</span>
          <span class="sep" aria-hidden="true">/</span>
          <span aria-current="page">{{ item.title }}</span>
        </nav>

        <header class="detail-head">
          <div class="ref-head__row">
            <h1 class="ref-title">{{ item.title }}</h1>
            <div class="ref-head__actions">
              <button class="btn btn--sm" type="button" @click="copyFqcn">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                  <rect x="9" y="9" width="11" height="11" rx="1.5" />
                  <path d="M5 15V5a1 1 0 0 1 1-1h9" />
                </svg>
                {{ copied ? '已复制' : failed ? '复制失败' : '复制全名' }}
              </button>
              <RouterLink class="btn btn--sm" to="/methods">全部类 →</RouterLink>
            </div>
          </div>

          <p class="ref-fqcn">{{ item.fqcn }}</p>
          <p class="ref-summary">{{ item.summary }}</p>

          <div class="ref-meta">
            <span class="tag">{{ item.level }}</span>
            <span class="ref-meta__item">
              <span class="ref-kicker__dot" aria-hidden="true"></span>
              {{ group?.label || item.groupId }}
            </span>
            <span class="ref-meta__item">since {{ item.since }}</span>
            <span class="ref-meta__item">{{ item.readingMinutes }} 分钟阅读</span>
            <span v-for="tag in item.tags || []" :key="tag" class="ref-meta__item">#{{ tag }}</span>
          </div>
        </header>

        <section class="ref-section" aria-labelledby="method-sigs">
          <div class="ref-section__head">
            <h2 id="method-sigs" class="ref-section__title">方法签名</h2>
            <span class="ref-section__num">{{ item.methods.length }} 个</span>
          </div>
          <ol class="ref-methods">
            <li v-for="(fn, i) in item.methods" :key="`${fn.signature}-${i}`" class="ref-methods__item">
              <code class="ref-methods__sig">{{ fn.signature }}</code>
              <p class="ref-methods__desc">{{ fn.desc }}</p>
            </li>
          </ol>
        </section>

        <section v-if="item.example" class="ref-section" aria-labelledby="method-example">
          <div class="ref-section__head">
            <h2 id="method-example" class="ref-section__title">示例</h2>
          </div>
          <CodeBlock
            :code="item.example.code"
            :lang="item.example.lang"
            :title="item.example.title || '示例'"
          />
        </section>

        <section v-if="pitfalls.length" class="ref-section" aria-labelledby="method-pitfalls">
          <div class="ref-section__head">
            <h2 id="method-pitfalls" class="ref-section__title">容易踩的坑</h2>
            <span class="ref-section__num">{{ pitfalls.length }} 条</span>
          </div>
          <ol class="ref-points">
            <li v-for="(pit, i) in pitfalls" :key="i">
              <span class="ref-points__num">{{ pad(i + 1) }}</span>
              <span>{{ pit }}</span>
            </li>
          </ol>
        </section>

        <section v-if="siblings.length" class="ref-section" aria-labelledby="method-siblings">
          <div class="ref-section__head">
            <h2 id="method-siblings" class="ref-section__title">同组其它类</h2>
            <RouterLink class="ref-section__num" to="/methods">全部 →</RouterLink>
          </div>
          <div class="ref-related">
            <RouterLink v-for="s in siblings" :key="s.id" class="chip" :to="`/methods/${s.id}`">
              {{ s.title }}
            </RouterLink>
          </div>
        </section>

        <section v-if="item.sources?.length" class="ref-section" aria-labelledby="method-sources">
          <div class="ref-section__head">
            <h2 id="method-sources" class="ref-section__title">参考来源</h2>
          </div>
          <ul class="ref-links">
            <li v-for="src in item.sources" :key="src.url">
              <a :href="src.url" target="_blank" rel="noopener noreferrer">{{ src.label }}</a>
              <span class="ref-links__host">{{ host(src.url) }}</span>
            </li>
          </ul>
        </section>

        <div class="ref-foot">
          <RouterLink class="btn" to="/methods">返回「常用类与方法」</RouterLink>
        </div>

        <nav v-if="neighbors.prev || neighbors.next" class="doc-adjacent" aria-label="相邻条目">
          <RouterLink v-if="neighbors.prev" :to="`/methods/${neighbors.prev.id}`">
            <span class="doc-adjacent__label">← 上一篇</span>
            <span class="doc-adjacent__title">{{ neighbors.prev.title }}</span>
          </RouterLink>
          <span v-else></span>
          <RouterLink v-if="neighbors.next" class="is-next" :to="`/methods/${neighbors.next.id}`">
            <span class="doc-adjacent__label">下一篇 →</span>
            <span class="doc-adjacent__title">{{ neighbors.next.title }}</span>
          </RouterLink>
        </nav>
      </article>
    </div>
  </div>

  <div v-else class="page">
    <div class="wrap">
      <div class="empty">
        <strong>没有找到这个类</strong>
        <p>链接可能已失效，回到索引重新找一条。</p>
        <RouterLink class="btn btn--sm" to="/methods">返回常用类与方法</RouterLink>
      </div>
    </div>
  </div>
</template>