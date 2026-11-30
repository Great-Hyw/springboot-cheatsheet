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
  return statement.value.related.map((id) => {
    const s = getSqlStatement(id)
    return s
      ? { id: s.id, name: s.name, tagline: s.tagline }
      : { id, name: id, tagline: '' }
  })
})

const copied = ref(false)
const failed = ref(false)
async function copyName() {
  const ok = await copyText(statement.value.name)
  copied.value = ok
  failed.value = !ok
  setTimeout(() => { copied.value = false; failed.value = false }, 1600)
}
</script>

<template>
  <div class="main-inner">
    <template v-if="statement">
      <BackButton fallback="/sql" />
      <nav class="crumb" aria-label="面包屑">
        <RouterLink to="/sql">SQL 速查</RouterLink>
        <span>/</span>
        <RouterLink :to="{ path: '/sql/list', query: { module: statement.module } }">
          {{ module?.label || statement.module }}
        </RouterLink>
        <span>/</span>
        <span>{{ statement.name }}</span>
      </nav>

      <header class="cmd-detail-head">
        <div class="cmd-detail-head__main">
          <span class="cmd-tool-badge" :style="{ background: statement.moduleColor }">{{ module?.icon || 'SQL' }}</span>
          <div>
            <h1 class="cmd-detail-name">{{ statement.name }}</h1>
            <p class="cmd-detail-tagline">{{ statement.tagline }}</p>
            <div class="cmd-detail-meta">
              <span class="tag">{{ module?.label || statement.module }}</span>
              <span class="tag" :class="{ 'tag--adv': statement.level === '进阶' }">{{ statement.level }}</span>
              <span class="tag">MySQL 8.0</span>
            </div>
          </div>
        </div>
        <button class="fav-btn" type="button" @click="copyName">{{ failed ? '复制失败' : copied ? '已复制 ✓' : '复制语句名' }}</button>
      </header>

      <section class="plain-box">
        <p>{{ statement.plain }}</p>
      </section>

      <section v-if="statement.keyPoints.length" class="detail-block">
        <h2 class="block-title">先记住这几点</h2>
        <ul class="point-list">
          <li v-for="(p, i) in statement.keyPoints" :key="i">{{ p }}</li>
        </ul>
      </section>

      <section class="detail-block">
        <h2 class="block-title">语法</h2>
        <CodeBlock :code="statement.syntax" lang="sql" title="语法" />
      </section>

      <section class="detail-block">
        <h2 class="block-title">照着敲 <small>示例均在 MySQL 8.0.46 上执行过</small></h2>
        <div v-for="(ex, i) in statement.examples" :key="i" class="cmd-example">
          <p class="cmd-example__desc">{{ ex.desc }}</p>
          <CodeBlock :code="ex.sql" lang="sql" :title="`示例 ${i + 1}`" />
        </div>
      </section>

      <section v-if="statement.pitfalls.length" class="detail-block">
        <h2 class="block-title">容易踩的坑</h2>
        <ul class="note-list">
          <li v-for="(p, i) in statement.pitfalls" :key="i">{{ p }}</li>
        </ul>
      </section>

      <section v-if="statement.versionNote" class="detail-block">
        <div class="callout callout--warn">
          <strong>版本差异</strong>
          <p>{{ statement.versionNote }}</p>
        </div>
      </section>

      <section v-if="relatedStatements.length" class="detail-block">
        <h2 class="block-title">顺带看看</h2>
        <div class="related-chips">
          <RouterLink v-for="r in relatedStatements" :key="r.id" class="chip chip--cmd" :to="`/sql/${r.id}`">
            <code>{{ r.name }}</code>
            <span>{{ r.tagline }}</span>
          </RouterLink>
        </div>
      </section>

      <section v-if="statement.docs.length" class="detail-block">
        <h2 class="block-title">官方文档</h2>
        <ul class="doc-links">
          <li v-for="d in statement.docs" :key="d.url">
            <a :href="d.url" target="_blank" rel="noopener noreferrer">{{ d.label }}</a>
            <span>{{ d.url }}</span>
          </li>
        </ul>
      </section>

      <nav class="detail-pager">
        <RouterLink v-if="prev" class="pager-link" :to="`/sql/${prev.id}`">
          <span>← 上一条</span>
          <strong>{{ prev.name }}</strong>
        </RouterLink>
        <span v-else class="pager-ghost"></span>
        <RouterLink v-if="next" class="pager-link pager-link--next" :to="`/sql/${next.id}`">
          <span>下一条 →</span>
          <strong>{{ next.name }}</strong>
        </RouterLink>
      </nav>
    </template>

    <div v-else class="empty">
      <strong>没有找到这条语句</strong>
      <p>可能是链接拼错了，或者数据还没生成。</p>
      <div class="empty-actions">
        <RouterLink class="btn" to="/sql">回到 SQL 速查</RouterLink>
        <RouterLink class="btn" to="/sql/list">全部语句</RouterLink>
      </div>
    </div>
  </div>
</template>