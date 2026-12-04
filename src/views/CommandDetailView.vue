<script setup>
import { computed, ref } from 'vue'
import { copyText } from '../utils/clipboard'
import { useRoute } from 'vue-router'
import CodeBlock from '../components/CodeBlock.vue'
import {
  getCommand,
  getCommandById,
  getCommandTool,
  getModule,
  getToolCommands,
} from '../data/commands'
import BackButton from '../components/BackButton.vue'

const route = useRoute()
const toolId = computed(() => String(route.params.tool || ''))
const commandId = computed(() => String(route.params.id || ''))
const tool = computed(() => getCommandTool(toolId.value))
const command = computed(() => getCommand(toolId.value, commandId.value))
const module = computed(() => (command.value ? getModule(toolId.value, command.value.module) : null))

const siblings = computed(() => {
  if (!command.value) return []
  return getToolCommands(toolId.value).filter((c) => c.module === command.value.module)
})
const idx = computed(() => siblings.value.findIndex((c) => c.id === commandId.value))
const prev = computed(() => (idx.value > 0 ? siblings.value[idx.value - 1] : null))
const next = computed(() =>
  idx.value > -1 && idx.value < siblings.value.length - 1 ? siblings.value[idx.value + 1] : null,
)

const relatedCommands = computed(() => {
  if (!command.value) return []
  return (command.value.related || []).map((id) => {
    const c = getCommand(toolId.value, id) || getCommandById(id)
    return c ? { id: c.id, name: c.name, tagline: c.tagline } : { id, name: id, tagline: '' }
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
  const ok = await copyText(command.value.name)
  copied.value = ok
  failed.value = !ok
  setTimeout(() => {
    copied.value = false
    failed.value = false
  }, 1600)
}
</script>

<template>
  <div v-if="command" class="page">
    <div class="wrap">
      <article class="ref-detail">
        <BackButton :fallback="`/commands/${toolId}`" />
        <nav class="breadcrumb" aria-label="面包屑">
          <RouterLink to="/commands">命令速查</RouterLink>
          <span class="sep" aria-hidden="true">/</span>
          <RouterLink :to="`/commands/${toolId}`">{{ tool?.label || toolId }}</RouterLink>
          <span class="sep" aria-hidden="true">/</span>
          <span>{{ module?.label || command.module }}</span>
          <span class="sep" aria-hidden="true">/</span>
          <span aria-current="page">{{ command.name }}</span>
        </nav>

        <header class="detail-head cmd-detail-head">
          <div class="ref-head__row">
            <h1 class="ref-title ref-title--mono">{{ command.name }}</h1>
            <div class="ref-head__actions">
              <button class="btn btn--sm" type="button" @click="copyName">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                  <rect x="9" y="9" width="11" height="11" rx="1.5" />
                  <path d="M5 15V5a1 1 0 0 1 1-1h9" />
                </svg>
                {{ copied ? '已复制' : failed ? '复制失败' : '复制命令' }}
              </button>
              <RouterLink class="btn btn--sm" :to="`/commands/${toolId}`">同工具清单 →</RouterLink>
            </div>
          </div>
          <p class="ref-summary">{{ command.tagline }}</p>
          <div class="ref-meta">
            <span class="tag">{{ command.level }}</span>
            <span class="ref-meta__item">
              <span class="ref-kicker__dot" aria-hidden="true"></span>
              {{ tool?.label || toolId }} · {{ module?.label || command.module }}
            </span>
            <span v-for="tag in command.tags || []" :key="tag" class="ref-meta__item">#{{ tag }}</span>
          </div>
        </header>

        <section class="ref-section" aria-labelledby="cmd-plain">
          <div class="ref-section__head">
            <h2 id="cmd-plain" class="ref-section__title">它解决什么问题</h2>
          </div>
          <p class="ref-lede">{{ command.plain }}</p>
        </section>

        <section v-if="command.syntax" class="ref-section" aria-labelledby="cmd-syntax">
          <div class="ref-section__head">
            <h2 id="cmd-syntax" class="ref-section__title">语法</h2>
          </div>
          <CodeBlock :code="command.syntax" lang="bash" title="Syntax" />
        </section>

        <section v-if="command.keyPoints?.length" class="ref-section" aria-labelledby="cmd-points">
          <div class="ref-section__head">
            <h2 id="cmd-points" class="ref-section__title">关键点</h2>
            <span class="ref-section__num">{{ command.keyPoints.length }} 条</span>
          </div>
          <ol class="ref-points">
            <li v-for="(point, i) in command.keyPoints" :key="i">
              <span class="ref-points__num">{{ pad(i + 1) }}</span>
              <span>{{ point }}</span>
            </li>
          </ol>
        </section>

        <section v-if="command.options?.length" class="ref-section" aria-labelledby="cmd-options">
          <div class="ref-section__head">
            <h2 id="cmd-options" class="ref-section__title">常用选项</h2>
            <span class="ref-section__num">{{ command.options.length }} 个</span>
          </div>
          <div class="ref-table-wrap">
            <table class="ref-table">
              <thead>
                <tr>
                  <th scope="col">选项</th>
                  <th scope="col">说明</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="opt in command.options" :key="opt.flag">
                  <td><code>{{ opt.flag }}</code></td>
                  <td class="ref-table__desc">{{ opt.desc }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section v-if="command.examples?.length" class="ref-section" aria-labelledby="cmd-examples">
          <div class="ref-section__head">
            <h2 id="cmd-examples" class="ref-section__title">示例</h2>
            <span class="ref-section__num">{{ command.examples.length }} 段</span>
          </div>
          <div v-for="(ex, i) in command.examples" :key="i" class="ref-example">
            <p class="ref-example__desc">{{ pad(i + 1) }} · {{ ex.desc }}</p>
            <CodeBlock :code="ex.code" lang="bash" :title="ex.desc" />
          </div>
        </section>

        <section v-if="command.pitfalls?.length" class="ref-section" aria-labelledby="cmd-pitfalls">
          <div class="ref-section__head">
            <h2 id="cmd-pitfalls" class="ref-section__title">常见坑</h2>
            <span class="ref-section__num">{{ command.pitfalls.length }} 条</span>
          </div>
          <ol class="ref-points">
            <li v-for="(pit, i) in command.pitfalls" :key="i">
              <span class="ref-points__num">{{ pad(i + 1) }}</span>
              <span>{{ pit }}</span>
            </li>
          </ol>
        </section>

        <section v-if="relatedCommands.length" class="ref-section" aria-labelledby="cmd-related">
          <div class="ref-section__head">
            <h2 id="cmd-related" class="ref-section__title">相关命令</h2>
          </div>
          <div class="ref-related">
            <RouterLink
              v-for="r in relatedCommands"
              :key="r.id"
              class="chip"
              :to="`/commands/${toolId}/${r.id}`"
            >
              {{ r.name }}
            </RouterLink>
          </div>
        </section>

        <section v-if="command.docs?.length" class="ref-section" aria-labelledby="cmd-docs">
          <div class="ref-section__head">
            <h2 id="cmd-docs" class="ref-section__title">官方文档</h2>
          </div>
          <ul class="ref-links">
            <li v-for="doc in command.docs" :key="doc.url">
              <a :href="doc.url" target="_blank" rel="noopener noreferrer">{{ doc.label }}</a>
              <span class="ref-links__host">{{ host(doc.url) }}</span>
            </li>
          </ul>
        </section>

        <div class="ref-foot">
          <RouterLink class="btn" :to="`/commands/${toolId}`">
            返回「{{ tool?.label || toolId }}」清单
          </RouterLink>
        </div>

        <nav v-if="prev || next" class="doc-adjacent" aria-label="相邻命令">
          <RouterLink v-if="prev" :to="`/commands/${toolId}/${prev.id}`">
            <span class="doc-adjacent__label">← 上一篇</span>
            <span class="doc-adjacent__title">{{ prev.name }}</span>
          </RouterLink>
          <span v-else></span>
          <RouterLink v-if="next" class="is-next" :to="`/commands/${toolId}/${next.id}`">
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
        <strong>没有找到这条命令</strong>
        <p>链接可能已失效，回到索引重新找一条。</p>
        <RouterLink class="btn btn--sm" to="/commands">返回命令速查</RouterLink>
      </div>
    </div>
  </div>
</template>