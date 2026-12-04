<script setup>
import { computed, ref } from 'vue'
import { copyText } from '../utils/clipboard'
import { useRoute, useRouter } from 'vue-router'
import CodeBlock from '../components/CodeBlock.vue'
import { annotationCategory, annotations, getAnnotation, getAnnotationByName } from '../data'
import { useFavorites } from '../composables/useFavorites'
import BackButton from '../components/BackButton.vue'

const route = useRoute()
const router = useRouter()
const { isFav, toggleFav } = useFavorites()

const item = computed(() => getAnnotation(String(route.params.id)))
const category = computed(() => (item.value ? annotationCategory(item.value.category) : null))
const fav = computed(() => (item.value ? isFav('annotation', item.value.id) : false))

const copied = ref(false)
const failed = ref(false)

const siblings = computed(() =>
  item.value ? annotations.filter((a) => a.category === item.value.category) : [],
)
const index = computed(() => (item.value ? siblings.value.findIndex((a) => a.id === item.value.id) : -1))
const prev = computed(() => (index.value > 0 ? siblings.value[index.value - 1] : null))
const next = computed(() =>
  index.value >= 0 && index.value < siblings.value.length - 1 ? siblings.value[index.value + 1] : null,
)

const related = computed(() => {
  if (!item.value) return []
  return (item.value.related || []).map((name) => ({ name, target: getAnnotationByName(name) }))
})

const copyLabel = computed(() => (copied.value ? '已复制' : failed.value ? '复制失败' : '复制'))

// 与实际渲染的章节保持一致；缺失的数据字段不生成空目录项。
const sections = computed(() => {
  const entry = item.value
  if (!entry) return []
  return [
    { id: 'ann-plain', label: '它解决什么问题', show: true },
    { id: 'ann-mainstream', label: '主流用法', show: !!entry.mainstream },
    { id: 'ann-points', label: '关键点', show: !!entry.keyPoints?.length },
    { id: 'ann-attrs', label: '常用属性', show: !!entry.attributes?.length },
    { id: 'ann-example', label: '示例', show: !!entry.example },
    { id: 'ann-notes', label: '使用说明', show: !!entry.notes?.length },
    { id: 'ann-version', label: '版本注意', show: !!entry.versionNote },
    { id: 'ann-related', label: '相关注解', show: !!related.value.length },
    { id: 'ann-docs', label: '官方文档', show: !!entry.docs?.length },
  ].filter((section) => section.show)
})

async function goToSection(id) {
  if (!document.getElementById(id)) return
  await router.push({ path: route.path, query: route.query, hash: `#${id}` })
}

function host(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

async function copyPackage() {
  const ok = await copyText(item.value.package)
  copied.value = ok
  failed.value = !ok
  setTimeout(() => {
    copied.value = false
    failed.value = false
  }, 1600)
}

function toggleFavorite() {
  if (item.value) toggleFav('annotation', item.value.id)
}
</script>

<template>
  <div v-if="item" class="page">
    <div class="wrap">
      <div class="annotation-layout">
      <article class="ref-detail">
        <BackButton fallback="/annotations" />
        <nav class="breadcrumb" aria-label="面包屑">
          <RouterLink to="/annotations">注解速查</RouterLink>
          <span class="sep" aria-hidden="true">/</span>
          <RouterLink :to="{ path: '/annotations', query: { category: item.category } }">
            {{ category.label }}
          </RouterLink>
          <span class="sep" aria-hidden="true">/</span>
          <span aria-current="page">{{ item.name }}</span>
        </nav>

        <header class="detail-head">
          <div class="ref-head__row">
            <h1 class="ref-title">{{ item.name }}</h1>
            <div class="ref-head__actions">
              <button
                class="btn btn--sm ref-fav"
                type="button"
                :aria-pressed="fav"
                @click="toggleFavorite"
              >
                <svg
                  viewBox="0 0 24 24"
                  :fill="fav ? 'currentColor' : 'none'"
                  stroke="currentColor"
                  stroke-width="2"
                  aria-hidden="true"
                >
                  <path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1L3.2 9.5l6.1-.9Z" />
                </svg>
                {{ fav ? '已收藏' : '收藏' }}
              </button>
            </div>
          </div>
          <p class="ref-summary">{{ item.tagline }}</p>
          <div class="ref-meta">
            <span class="tag">{{ item.level }}</span>
            <span class="ref-meta__item">
              <span class="ref-kicker__dot" aria-hidden="true"></span>
              {{ category.label }}<template v-if="item.subcategory"> · {{ item.subcategory }}</template>
            </span>
            <span v-if="item.since" class="ref-meta__item">
              since <strong>{{ item.since }}</strong>
            </span>
            <span v-if="item.package" class="ref-package">
              <span>{{ item.package }}</span>
              <button class="ref-copy" type="button" :title="item.package" @click="copyPackage">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                  <rect x="9" y="9" width="11" height="11" rx="1.5" />
                  <path d="M5 15V5a1 1 0 0 1 1-1h9" />
                </svg>
                {{ copyLabel }}
              </button>
            </span>
          </div>
        </header>

        <section class="ref-section" aria-labelledby="ann-plain">
          <div class="ref-section__head">
            <h2 id="ann-plain" class="ref-section__title">它解决什么问题</h2>
          </div>
          <p class="ref-lede">{{ item.plain }}</p>
        </section>

        <section v-if="item.mainstream" class="ref-section" aria-labelledby="ann-mainstream">
          <div class="ref-section__head">
            <h2 id="ann-mainstream" class="ref-section__title">主流用法</h2>
          </div>
          <p class="ref-lede">{{ item.mainstream }}</p>
        </section>

        <section v-if="item.keyPoints?.length" class="ref-section" aria-labelledby="ann-points">
          <div class="ref-section__head">
            <h2 id="ann-points" class="ref-section__title">关键点</h2>
            <span class="ref-section__num">{{ item.keyPoints.length }} 条</span>
          </div>
          <ol class="ref-points">
            <li v-for="(point, i) in item.keyPoints" :key="i">
              <span class="ref-points__num">{{ String(i + 1).padStart(2, '0') }}</span>
              <span>{{ point }}</span>
            </li>
          </ol>
        </section>

        <section v-if="item.attributes?.length" class="ref-section" aria-labelledby="ann-attrs">
          <div class="ref-section__head">
            <h2 id="ann-attrs" class="ref-section__title">常用属性</h2>
            <span class="ref-section__num">{{ item.attributes.length }} 个</span>
          </div>
          <div class="ref-table-wrap">
            <table class="ref-table">
              <thead>
                <tr>
                  <th scope="col">属性</th>
                  <th scope="col">类型</th>
                  <th scope="col">默认值</th>
                  <th scope="col">说明</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="attr in item.attributes" :key="attr.name">
                  <td><code>{{ attr.name }}</code></td>
                  <td><code>{{ attr.type }}</code></td>
                  <td><code>{{ attr.default }}</code></td>
                  <td class="ref-table__desc">{{ attr.desc }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section v-if="item.example" class="ref-section" aria-labelledby="ann-example">
          <div class="ref-section__head">
            <h2 id="ann-example" class="ref-section__title">示例</h2>
          </div>
          <div class="ref-example">
            <p v-if="item.exampleTitle" class="ref-example__desc">{{ item.exampleTitle }}</p>
            <CodeBlock :code="item.example" :title="item.exampleTitle || '示例'" />
          </div>
        </section>

        <section v-if="item.notes?.length" class="ref-section" aria-labelledby="ann-notes">
          <div class="ref-section__head">
            <h2 id="ann-notes" class="ref-section__title">使用说明</h2>
          </div>
          <ul class="ref-points">
            <li v-for="(note, i) in item.notes" :key="i">
              <span class="ref-points__num">{{ String(i + 1).padStart(2, '0') }}</span>
              <span>{{ note }}</span>
            </li>
          </ul>
        </section>

        <section v-if="item.versionNote" class="ref-section" aria-labelledby="ann-version">
          <div class="ref-section__head">
            <h2 id="ann-version" class="ref-section__title">版本注意</h2>
          </div>
          <p class="ref-callout">
            <span class="ref-callout__label">Note</span>
            <span>{{ item.versionNote }}</span>
          </p>
        </section>

        <section v-if="related.length" class="ref-section" aria-labelledby="ann-related">
          <div class="ref-section__head">
            <h2 id="ann-related" class="ref-section__title">相关注解</h2>
          </div>
          <div class="ref-related">
            <template v-for="r in related" :key="r.name">
              <RouterLink v-if="r.target" class="chip" :to="`/annotations/${r.target.id}`">
                {{ r.target.name }}
              </RouterLink>
              <span v-else class="tag">{{ r.name }}</span>
            </template>
          </div>
        </section>

        <section v-if="item.docs?.length" class="ref-section" aria-labelledby="ann-docs">
          <div class="ref-section__head">
            <h2 id="ann-docs" class="ref-section__title">官方文档</h2>
          </div>
          <ul class="ref-links">
            <li v-for="doc in item.docs" :key="doc.url">
              <a :href="doc.url" target="_blank" rel="noopener noreferrer">{{ doc.label }}</a>
              <span class="ref-links__host">{{ host(doc.url) }}</span>
            </li>
          </ul>
        </section>

        <div class="ref-foot">
          <RouterLink class="btn" :to="{ path: '/annotations', query: { category: item.category } }">
            返回「{{ category.label }}」清单
          </RouterLink>
        </div>

        <nav v-if="prev || next" class="doc-adjacent" aria-label="相邻注解">
          <RouterLink v-if="prev" :to="`/annotations/${prev.id}`">
            <span class="doc-adjacent__label">← 上一篇</span>
            <span class="doc-adjacent__title">{{ prev.name }}</span>
          </RouterLink>
          <span v-else></span>
          <RouterLink v-if="next" class="is-next" :to="`/annotations/${next.id}`">
            <span class="doc-adjacent__label">下一篇 →</span>
            <span class="doc-adjacent__title">{{ next.name }}</span>
          </RouterLink>
        </nav>
      </article>
      <aside class="annotation-rail" aria-label="注解详情导航">
        <nav class="annotation-rail__nav" aria-label="本页导航">
          <p class="annotation-rail__eyebrow">ON THIS PAGE</p>
          <ol class="annotation-rail__list">
            <li v-for="(section, i) in sections" :key="section.id">
              <a
                class="annotation-rail__link"
                :href="router.resolve({ path: route.path, query: route.query, hash: `#${section.id}` }).href"
                :aria-current="route.hash === `#${section.id}` ? 'location' : undefined"
                @click.prevent="goToSection(section.id)"
              >
                <span aria-hidden="true">{{ String(i + 1).padStart(2, '0') }}</span>
                {{ section.label }}
              </a>
            </li>
          </ol>
          <div class="annotation-rail__meta">
            <span>注解速览</span>
            <dl>
              <div><dt>分类</dt><dd>{{ category.label }}</dd></div>
              <div><dt>级别</dt><dd>{{ item.level }}</dd></div>
              <div v-if="item.since"><dt>版本</dt><dd>{{ item.since }}</dd></div>
            </dl>
          </div>
        </nav>
      </aside>
      </div>
    </div>
  </div>

  <div v-else class="page">
    <div class="wrap">
      <div class="empty">
        <strong>没有找到这条注解</strong>
        <p>链接可能已失效，回到索引重新找一条。</p>
        <RouterLink class="btn btn--sm" to="/annotations">返回注解速查</RouterLink>
      </div>
    </div>
  </div>
</template>