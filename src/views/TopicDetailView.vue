<script setup>
/**
 * 专题文章详情页 v5。
 *
 * 保留 v4 的全部功能契约：marked + DOMPurify 渲染、标题 id sec-N、TOC 数据、
 * highlight.js 高亮、每个 pre 注入 .code-copy 复制按钮、滚动高亮 activeId；
 * 右栏 TocPanel，正文后 RelatedKnowledge，底部 .doc-adjacent 上下篇。
 * 视觉改为 v5 编辑骨架：.doc-layout > .doc-body > .doc-head + .doc-meta + .prose。
 */
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { marked } from 'marked'
import DOMPurify from 'dompurify'
import { copyText } from '../utils/clipboard'
import { highlightElement } from '../utils/highlight'
import { getTopic, getTopicArticle, getTopicArticles, TOPICS } from '../data/topics'
import BackButton from '../components/BackButton.vue'
import TocPanel from '../components/TocPanel.vue'
import RelatedKnowledge from '../components/RelatedKnowledge.vue'

const route = useRoute()

const topic = computed(() => getTopic(String(route.params.topic || '')))
const article = computed(() =>
  topic.value ? getTopicArticle(topic.value.id, String(route.params.id || '')) : null,
)
const articles = computed(() => (topic.value ? getTopicArticles(topic.value.id) : []))
const index = computed(() =>
  article.value ? articles.value.findIndex((a) => a.id === article.value.id) : -1,
)
const prev = computed(() => (index.value > 0 ? articles.value[index.value - 1] : null))
const next = computed(() =>
  index.value >= 0 && index.value < articles.value.length - 1 ? articles.value[index.value + 1] : null,
)

// 专题在组内的位置，用于页头元信息（编号 / 第几个专题）
const groupTopics = computed(() =>
  topic.value ? TOPICS.filter((t) => t.group === topic.value.group) : [],
)
const topicIndex = computed(() =>
  groupTopics.value.findIndex((t) => topic.value && t.id === topic.value.id),
)

const html = ref('')
const toc = ref([])
const activeId = ref('')
const bodyRef = ref(null)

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

/**
 * 渲染后增强：标题编号 → TOC 数据 → 代码高亮 → 复制按钮 → 初始化滚动高亮。
 * 这些是知识库详情页同款的既有行为，不要删。
 */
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
  const heads = [...root.querySelectorAll('h2, h3')]
  let current = heads[0]?.id || ''
  for (const h of heads) {
    if (h.getBoundingClientRect().top <= 110) current = h.id
    else break
  }
  activeId.value = current
}

onMounted(() => window.addEventListener('scroll', onScroll, { passive: true }))
onUnmounted(() => window.removeEventListener('scroll', onScroll))

function coordVersion(c) {
  return c.managed ? 'Boot BOM 管理' : c.version
}

function pad(n) {
  return String(n || 0).padStart(2, '0')
}
</script>

<template>
  <div v-if="article && topic" class="page doc-page">
    <div class="wrap">
      <BackButton :fallback="`/topics/${topic.id}`" />
      <nav class="breadcrumb" aria-label="面包屑">
        <RouterLink to="/topics">知识地图</RouterLink>
        <span class="sep">/</span>
        <RouterLink :to="`/topics/${topic.id}`">{{ topic.label }}</RouterLink>
        <span class="sep">/</span>
        <span class="current" aria-current="page">{{ article.title }}</span>
      </nav>

      <div class="doc-layout">
        <!-- 目录放 DOM 前面：移动端折叠卡片出现在页首，桌面端由 CSS 定位到右栏 -->
        <TocPanel :items="toc" :active-id="activeId" />

        <article class="doc-body">
          <header class="doc-head topic-detail-head">
            <div class="doc-kicker">
              <span
                class="doc-kicker__dot"
                :style="{ background: topic.color || 'var(--accent)' }"
                aria-hidden="true"
              ></span>
              <span>{{ topic.label }}</span>
              <template v-if="article.level">
                <span class="doc-kicker__sep" aria-hidden="true">/</span>
                <span>{{ article.level }}</span>
              </template>
              <template v-if="article.readingMinutes">
                <span class="doc-kicker__sep" aria-hidden="true">/</span>
                <span>{{ article.readingMinutes }} 分钟</span>
              </template>
            </div>
            <h1 class="doc-title">{{ article.title }}</h1>
            <p v-if="article.summary" class="doc-summary">{{ article.summary }}</p>
          </header>

          <div class="doc-meta">
            <span class="doc-meta__item">编号 {{ pad(index + 1) }} / {{ pad(articles.length) }}</span>
            <span v-if="topicIndex >= 0" class="doc-meta__item">
              第 {{ pad(topicIndex + 1) }} / {{ pad(groupTopics.length) }} 个专题
            </span>
            <div v-if="article.tags?.length" class="doc-meta__tags">
              <span v-for="tag in article.tags" :key="tag" class="tag">{{ tag }}</span>
            </div>
          </div>

          <div ref="bodyRef" class="prose doc-prose" v-html="html"></div>

          <section
            v-if="article.coordinates?.length"
            class="doc-extra prose"
            aria-labelledby="coord-title"
          >
            <h2 id="coord-title">坐标速查</h2>
            <p>
              下表与正文一一对应。标「Boot BOM 管理」的依赖不写版本；其余版本号在 Maven Central 上真实存在。
            </p>
            <table>
              <thead>
                <tr>
                  <th>依赖（groupId:artifactId）</th>
                  <th>版本</th>
                  <th>用途</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="c in article.coordinates" :key="`${c.groupId}:${c.artifactId}`">
                  <td><code>{{ c.groupId }}:{{ c.artifactId }}</code></td>
                  <td>{{ coordVersion(c) }}</td>
                  <td>{{ c.usage }}</td>
                </tr>
              </tbody>
            </table>
          </section>

          <section
            v-if="article.sources?.length"
            class="doc-extra prose"
            aria-labelledby="sources-title"
          >
            <h2 id="sources-title">参考来源</h2>
            <ul class="doc-refs">
              <li v-for="src in article.sources" :key="src.url">
                <a :href="src.url" target="_blank" rel="noopener noreferrer">{{ src.label }}</a>
              </li>
            </ul>
            <p class="doc-note">
              内容按官方文档与 Maven Central 实际发布版本整理；代码示例只演示关键写法，省略了 import、getter/setter 等样板代码。
            </p>
          </section>

          <!-- 关联知识：正文之后、上下篇之前；无 related 时组件自身不渲染 -->
          <RelatedKnowledge :article="article" direction="topic" :accent="topic.color" />

          <nav v-if="prev || next" class="doc-adjacent" aria-label="上下篇">
            <RouterLink
              v-if="prev"
              class="doc-adjacent__prev"
              :to="`/topics/${topic.id}/${prev.id}`"
            >
              <span class="doc-adjacent__label">← 上一篇</span>
              <span class="doc-adjacent__title">{{ prev.title }}</span>
            </RouterLink>
            <span v-else aria-hidden="true"></span>
            <RouterLink
              v-if="next"
              class="doc-adjacent__next is-next"
              :to="`/topics/${topic.id}/${next.id}`"
            >
              <span class="doc-adjacent__label">下一篇 →</span>
              <span class="doc-adjacent__title">{{ next.title }}</span>
            </RouterLink>
            <span v-else aria-hidden="true"></span>
          </nav>
        </article>
      </div>
    </div>
  </div>

  <div v-else class="page">
    <div class="wrap">
      <div class="empty">
        <strong>没有找到这篇专题内容</strong>
        <p>链接可能拼错了，或者这一篇还在写。</p>
        <RouterLink class="btn btn--ghost" to="/topics">返回知识地图</RouterLink>
      </div>
    </div>
  </div>
</template>