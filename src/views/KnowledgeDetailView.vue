<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { marked } from 'marked'
import DOMPurify from 'dompurify'
import TocPanel from '../components/TocPanel.vue'
import RelatedKnowledge from '../components/RelatedKnowledge.vue'
import BackButton from '../components/BackButton.vue'
import { copyText } from '../utils/clipboard'
import { highlightElement } from '../utils/highlight'
import { useFavorites } from '../composables/useFavorites'
import { getKnowledge, knowledge, knowledgeCategory } from '../data'
import { getKnowledgeRelated } from '../data/related-knowledge'

const route = useRoute()
const { isFav, toggleFav } = useFavorites()

const article = computed(() => getKnowledge(String(route.params.id)))
const category = computed(() => (article.value ? knowledgeCategory(article.value.category) : null))
const fav = computed(() => (article.value ? isFav('knowledge', article.value.id) : false))
const relatedRefs = computed(() => (article.value ? getKnowledgeRelated(article.value.id) : []))

const html = ref('')
const toc = ref([])
const activeId = ref('')
const bodyRef = ref(null)

const index = computed(() => (article.value ? knowledge.findIndex((k) => k.id === article.value.id) : -1))
const prev = computed(() => (index.value > 0 ? knowledge[index.value - 1] : null))
const next = computed(() =>
  index.value >= 0 && index.value < knowledge.length - 1 ? knowledge[index.value + 1] : null,
)

watch(
  article,
  () => {
    if (!article.value) {
      html.value = ''
      toc.value = []
      return
    }
    html.value = DOMPurify.sanitize(marked.parse(article.value.content || '', { gfm: true }))
    activeId.value = ''
    nextTick(enhance)
  },
  { immediate: true },
)

// 给正文标题补 id、构建右侧目录、高亮代码，并注入复制按钮。
function enhance() {
  const root = bodyRef.value
  if (!root) return

  const headings = [...root.querySelectorAll('h2, h3')]
  toc.value = headings.map((h, i) => {
    const id = `sec-${i + 1}`
    h.id = id
    return { id, text: h.textContent.trim(), level: Number(h.tagName.slice(1)) }
  })

  root.querySelectorAll('pre code').forEach((el) => highlightElement(el))
  root.querySelectorAll('pre').forEach((pre) => {
    if (pre.querySelector('.code-copy')) return
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'code-copy'
    btn.textContent = '复制'
    btn.addEventListener('click', async () => {
      const ok = await copyText(pre.querySelector('code')?.innerText || '')
      btn.textContent = ok ? '已复制 ✓' : '复制失败'
      setTimeout(() => (btn.textContent = '复制'), 1500)
    })
    pre.appendChild(btn)
  })

  onScroll()
}

function onScroll() {
  const root = bodyRef.value
  if (!root) return
  let current = root.querySelector('h2, h3')?.id || ''
  for (const h of root.querySelectorAll('h2, h3')) {
    if (h.getBoundingClientRect().top <= 110) current = h.id
    else break
  }
  activeId.value = current
}

onMounted(() => window.addEventListener('scroll', onScroll, { passive: true }))
onUnmounted(() => window.removeEventListener('scroll', onScroll))

function toggleFavorite() {
  if (article.value) toggleFav('knowledge', article.value.id)
}
</script>

<template>
  <div v-if="article" class="page page--doc">
    <div class="wrap">
      <BackButton fallback="/knowledge" />
      <nav class="breadcrumb" aria-label="面包屑">
        <RouterLink to="/knowledge">知识库</RouterLink>
        <span aria-hidden="true">/</span>
        <RouterLink :to="{ path: '/knowledge', query: { category: article.category } }">{{ category.label }}</RouterLink>
        <span aria-hidden="true">/</span>
        <span class="current">{{ article.title }}</span>
      </nav>

      <div class="doc-layout">
        <article class="doc-body">
          <header class="doc-head">
            <p class="doc-kicker">
              <span class="mono">{{ category.label }}</span>
              <span class="mono">{{ article.readingMinutes }} 分钟</span>
              <span class="mono">{{ article.level }}</span>
            </p>
            <div class="doc-head__row">
              <h1 class="doc-title">{{ article.title }}</h1>
              <button class="btn btn--ghost btn--sm" type="button" :aria-pressed="fav" @click="toggleFavorite">
                {{ fav ? '已收藏' : '收藏' }}
              </button>
            </div>
            <p class="doc-summary">{{ article.summary }}</p>
            <div class="doc-meta">
              <span v-for="tag in article.tags" :key="tag" class="tag">{{ tag }}</span>
            </div>
          </header>

          <div ref="bodyRef" class="prose" v-html="html"></div>

          <section v-if="article.sources.length" class="doc-sources">
            <h2>参考来源</h2>
            <ul>
              <li v-for="src in article.sources" :key="src.url">
                <a :href="src.url" target="_blank" rel="noopener noreferrer">{{ src.label }}</a>
              </li>
            </ul>
            <p class="mono source-note">按官方文档与源码行为整理；示例省略 import 与样板代码。</p>
          </section>

          <RelatedKnowledge :refs="relatedRefs" direction="knowledge" />

          <nav class="doc-adjacent" aria-label="上下篇">
            <RouterLink v-if="prev" class="doc-adjacent__item" :to="`/knowledge/${prev.id}`">
              <span class="mono">← 上一篇</span>
              <strong>{{ prev.title }}</strong>
            </RouterLink>
            <span v-else class="doc-adjacent__item doc-adjacent__item--empty"></span>
            <RouterLink v-if="next" class="doc-adjacent__item doc-adjacent__item--next" :to="`/knowledge/${next.id}`">
              <span class="mono">下一篇 →</span>
              <strong>{{ next.title }}</strong>
            </RouterLink>
          </nav>
        </article>

        <TocPanel :items="toc" :active-id="activeId" />
      </div>
    </div>
  </div>

  <div v-else class="page">
    <div class="wrap">
      <div class="empty">
        <p class="mono">404 / NOT FOUND</p>
        <h1 class="page-title">没有找到这篇文章</h1>
        <p>链接可能拼错了，或者文章还没写完。</p>
        <RouterLink class="btn btn--primary" to="/knowledge">返回知识库</RouterLink>
      </div>
    </div>
  </div>
</template>