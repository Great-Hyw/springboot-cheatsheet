<script setup>
import { computed, ref } from 'vue'
import { copyText } from '../utils/clipboard'
import { useRoute } from 'vue-router'
import CodeBlock from '../components/CodeBlock.vue'
import { getSqlModule, getSqlStatement, statementsOfModule } from '../data/sql'
import BackButton from '../components/BackButton.vue'

const route = useRoute()
const statementId = computed(() => String(route.params.id || ''))
const statement = computed(() => getSqlStatement(statementId.value))
const module = computed(() => (statement.value ? getSqlModule(statement.value.module) : null))

const siblings = computed(() => (statement.value ? statementsOfModule(statement.value.module) : []))
const idx = computed(() => siblings.value.findIndex((s) => s.id === statementId.value))
const prev = computed(() => (idx.value > 0 ? siblings.value[idx.value - 1] : null))
const next = computed(() =>
  idx.value > -1 && idx.value < siblings.value.length - 1 ? siblings.value[idx.value + 1] : null,
)

const relatedStatements = computed(() => {
  if (!statement.value) return []
  return (statement.value.related || []).map((id) => {
    const s = getSqlStatement(id)
    return s ? { id: s.id, name: s.name, tagline: s.tagline } : { id, name: id, tagline: '' }
  })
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

async function copyName() {
  const ok = await copyText(statement.value.name)
  copied.value = ok
  failed.value = !ok
  setTimeout(() => {
    copied.value = false
    failed.value = false
  }, 1600)
}
</script>

<template>
  <div v-if="statement" class="page">
    <div class="wrap">
      <article class="ref-detail">
        <BackButton fallback="/sql/list" />
        <nav class="breadcrumb" aria-label="面包屑">
          <RouterLink to="/sql">SQL 速查</RouterLink>
          <span class="sep" aria-hidden="true">/</span>
          <RouterLink :to="{ path: '/sql/list', query: { module: statement.module } }">
            {{ module?.label || statement.moduleLabel }}
          </RouterLink>
          <span class="sep" aria-hidden="true">/</span>
          <span aria-current="page">{{ statement.name }}</span>
        </nav>

        <header class="detail-head">
          <div class="ref-head__row">
            <h1 class="ref-title ref-title--mono">{{ statement.name }}</h1>
            <div class="ref-head__actions">
              <button class="btn btn--sm" type="button" @click="copyName">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                  <rect x="9" y="9" width="11" height="11" rx="1.5" />
                  <path d="M5 15V5a1 1 0 0 1 1-1h9" />
                </svg>
                {{ copied ? '已复制' : failed ? '复制失败' : '复制名称' }}
              </button>
              <RouterLink class="btn btn--sm" :to="{ path: '/sql/list', query: { module: statement.module } }">
                同模块清单 →
              </RouterLink>
            </div>
          </div>
          <p class="ref-summary">{{ statement.tagline }}</p>
          <div class="ref-meta">
            <span class="tag">{{ statement.level }}</span>
            <RouterLink
              class="ref-meta__item"
              :to="{ path: '/sql/list', query: { module: statement.module } }"
            >
              <span class="ref-kicker__dot" aria-hidden="true"></span>
              {{ module?.label || statement.moduleLabel }}
            </RouterLink>
            <span v-if="statement.moduleShort" class="ref-meta__item">
              {{ statement.moduleShort }}
            </span>
            <span v-for="tag in statement.tags || []" :key="tag" class="ref-meta__item">#{{ tag }}</span>
          </div>
        </header>

        <section class="ref-section" aria-labelledby="sql-plain">
          <div class="ref-section__head">
            <h2 id="sql-plain" class="ref-section__title">它解决什么问题</h2>
          </div>
          <p class="ref-lede">{{ statement.plain }}</p>
        </section>

        <section v-if="statement.syntax" class="ref-section" aria-labelledby="sql-syntax">
          <div class="ref-section__head">
            <h2 id="sql-syntax" class="ref-section__title">语法</h2>
          </div>
          <CodeBlock :code="statement.syntax" lang="sql" title="Syntax" />
        </section>

        <section v-if="statement.keyPoints?.length" class="ref-section" aria-labelledby="sql-points">
          <div class="ref-section__head">
            <h2 id="sql-points" class="ref-section__title">关键点</h2>
            <span class="ref-section__num">{{ statement.keyPoints.length }} 条</span>
          </div>
          <ol class="ref-points">
            <li v-for="(point, i) in statement.keyPoints" :key="i">
              <span class="ref-points__num">{{ pad(i + 1) }}</span>
              <span>{{ point }}</span>
            </li>
          </ol>
        </section>

        <section v-if="statement.examples?.length" class="ref-section" aria-labelledby="sql-examples">
          <div class="ref-section__head">
            <h2 id="sql-examples" class="ref-section__title">示例</h2>
            <span class="ref-section__num">{{ statement.examples.length }} 段</span>
          </div>
          <div v-for="(ex, i) in statement.examples" :key="i" class="ref-example">
            <p class="ref-example__desc">{{ pad(i + 1) }} · {{ ex.desc }}</p>
            <CodeBlock :code="ex.sql" lang="sql" :title="ex.desc" />
          </div>
        </section>

        <section v-if="statement.pitfalls?.length" class="ref-section" aria-labelledby="sql-pitfalls">
          <div class="ref-section__head">
            <h2 id="sql-pitfalls" class="ref-section__title">常见坑</h2>
            <span class="ref-section__num">{{ statement.pitfalls.length }} 条</span>
          </div>
          <ol class="ref-points">
            <li v-for="(pit, i) in statement.pitfalls" :key="i">
              <span class="ref-points__num">{{ pad(i + 1) }}</span>
              <span>{{ pit }}</span>
            </li>
          </ol>
        </section>

        <section v-if="statement.versionNote" class="ref-section" aria-labelledby="sql-version">
          <div class="ref-section__head">
            <h2 id="sql-version" class="ref-section__title">版本注意</h2>
          </div>
          <p class="ref-callout">
            <span class="ref-callout__label">Note</span>
            <span>{{ statement.versionNote }}</span>
          </p>
        </section>

        <section v-if="relatedStatements.length" class="ref-section" aria-labelledby="sql-related">
          <div class="ref-section__head">
            <h2 id="sql-related" class="ref-section__title">相关语句</h2>
          </div>
          <div class="ref-related">
            <RouterLink
              v-for="r in relatedStatements"
              :key="r.id"
              class="chip"
              :to="`/sql/${r.id}`"
            >
              {{ r.name }}
            </RouterLink>
          </div>
        </section>

        <section v-if="statement.docs?.length" class="ref-section" aria-labelledby="sql-docs">
          <div class="ref-section__head">
            <h2 id="sql-docs" class="ref-section__title">官方文档</h2>
          </div>
          <ul class="ref-links">
            <li v-for="doc in statement.docs" :key="doc.url">
              <a :href="doc.url" target="_blank" rel="noopener noreferrer">{{ doc.label }}</a>
              <span class="ref-links__host">{{ host(doc.url) }}</span>
            </li>
          </ul>
        </section>

        <div class="ref-foot">
          <RouterLink class="btn" :to="{ path: '/sql/list', query: { module: statement.module } }">
            返回「{{ module?.label || statement.moduleLabel }}」清单
          </RouterLink>
        </div>

        <nav v-if="prev || next" class="doc-adjacent" aria-label="相邻语句">
          <RouterLink v-if="prev" :to="`/sql/${prev.id}`">
            <span class="doc-adjacent__label">← 上一篇</span>
            <span class="doc-adjacent__title">{{ prev.name }}</span>
          </RouterLink>
          <span v-else></span>
          <RouterLink v-if="next" class="is-next" :to="`/sql/${next.id}`">
            <span class="doc-adjacent__label">下一篇 →</span>
            <span class="doc-adjacent__title">{{ next.name }}</span>
          </RouterLink>
        </nav>
      </article>
    </div>
  </div>

  <div v-else class="page">
    <div class="wrap">
      <div class="empty">
        <strong>没有找到这条 SQL 语句</strong>
        <p>链接可能已失效，回到索引重新找一条。</p>
        <RouterLink class="btn btn--sm" to="/sql/list">返回 SQL 索引</RouterLink>
      </div>
    </div>
  </div>
</template>