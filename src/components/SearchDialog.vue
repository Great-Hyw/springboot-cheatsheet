<script setup>
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useSearch } from '../composables/useSearch'

const { open, query, results, closeSearch, recentQueries, addRecentQuery, clearRecentQueries } = useSearch()
const router = useRouter()
const inputRef = ref(null)
const panelRef = ref(null)
const activeIndex = ref(0)
const category = ref('all')
const categories = [
  { key: 'all', label: '全部' },
  { key: 'annotation', label: '注解' },
  { key: 'knowledge', label: '知识' },
  { key: 'topic', label: '专题' },
  { key: 'sql', label: 'SQL' },
  { key: 'methods', label: '方法' },
  { key: 'command', label: '命令' },
]
let returnFocus = null

const allGroups = computed(() => {
  const list = []
  if (results.value.annotations.length) {
    list.push({ key: 'annotation', type: 'annotation', label: '注解', rows: results.value.annotations })
  }
  if (results.value.knowledge.length) {
    list.push({ key: 'knowledge', type: 'knowledge', label: '知识文章', rows: results.value.knowledge })
  }
  if (results.value.topics.length) {
    list.push({ key: 'topic', type: 'topic', label: '实战专题', rows: results.value.topics })
  }
  if (results.value.sql.length) {
    list.push({ key: 'sql', type: 'sql', label: 'SQL 语句', rows: results.value.sql })
  }
  if (results.value.methods.length) {
    list.push({ key: 'methods', type: 'method', label: '常用类与方法', rows: results.value.methods })
  }
  if (results.value.linux.length) {
    list.push({ key: 'linux', type: 'command', tool: 'linux', label: 'Linux 命令', rows: results.value.linux })
  }
  if (results.value.git.length) {
    list.push({ key: 'git', type: 'command', tool: 'git', label: 'Git 命令', rows: results.value.git })
  }
  if (results.value.curl?.length) {
    list.push({ key: 'curl', type: 'command', tool: 'curl', label: 'cURL 命令', rows: results.value.curl })
  }
  return list
})

const groups = computed(() => category.value === 'all'
  ? allGroups.value
  : allGroups.value.filter((group) => category.value === 'command' ? group.type === 'command' : group.key === category.value))
const flatResults = computed(() => groups.value.flatMap((group) => group.rows.map((row) => row.item)))
const totalResults = computed(() => allGroups.value.reduce((total, group) => total + group.rows.length, 0))
const categoryCount = (key) => key === 'all' ? totalResults.value : allGroups.value
  .filter((group) => key === 'command' ? group.type === 'command' : group.key === key)
  .reduce((total, group) => total + group.rows.length, 0)
const hasQuery = computed(() => Boolean(query.value.trim()))

watch(open, async (isOpen) => {
  if (!isOpen) {
    await nextTick()
    if (returnFocus?.isConnected) returnFocus.focus({ preventScroll: true })
    returnFocus = null
    return
  }
  returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
  category.value = 'all'
  activeIndex.value = 0
  await nextTick()
  inputRef.value?.focus()
  inputRef.value?.select()
})

onBeforeUnmount(() => { returnFocus = null })

function onDialogKeydown(e) {
  if (e.key === 'Escape') {
    e.preventDefault()
    closeSearch()
    return
  }
  if (e.key !== 'Tab') return
  const nodes = [...panelRef.value.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])')]
    .filter((node) => node.getClientRects().length)
  if (!nodes.length) return
  const first = nodes[0]
  const last = nodes[nodes.length - 1]
  if (e.shiftKey && (document.activeElement === first || !panelRef.value.contains(document.activeElement))) {
    e.preventDefault()
    last.focus()
  } else if (!e.shiftKey && (document.activeElement === last || !panelRef.value.contains(document.activeElement))) {
    e.preventDefault()
    first.focus()
  }
}

watch(query, () => {
  activeIndex.value = 0
  category.value = 'all'
})

watch(category, () => { activeIndex.value = 0 })

function useRecent(term) {
  query.value = term
  inputRef.value?.focus()
}

function move(delta) {
  const n = flatResults.value.length
  if (!n) return
  activeIndex.value = (activeIndex.value + delta + n) % n
  nextTick(() => panelRef.value?.querySelector(`#search-result-${activeIndex.value}`)?.scrollIntoView({ block: 'nearest' }))
}

function onInputKeydown(e) {
  if (e.isComposing || e.keyCode === 229) return
  if (e.key === 'Escape') {
    e.preventDefault()
    closeSearch()
  } else if (e.key === 'ArrowDown') {
    e.preventDefault()
    move(1)
  } else if (e.key === 'ArrowUp') {
    e.preventDefault()
    move(-1)
  } else if (e.key === 'Enter') {
    e.preventDefault()
    const item = flatResults.value[activeIndex.value]
    if (item) go(item)
  }
}

function pathOf(item) {
  if (item.type === 'annotation') return `/annotations/${item.id}`
  if (item.type === 'knowledge') return `/knowledge/${item.id}`
  if (item.type === 'topic') return `/topics/${item.topic}/${item.id}`
  if (item.type === 'sql') return `/sql/${item.id}`
  if (item.type === 'method') return `/methods/${item.id}`
  return `/commands/${item.tool}/${item.id}`
}

function go(item) {
  addRecentQuery(query.value)
  closeSearch()
  // 走 vue-router，保证 history.state.back 正确，详情页的「返回」能回到来源页。
  router.push(pathOf(item))
}

function hrefOf(item) {
  return `#${pathOf(item)}`
}

function iconOf(item) {
  if (item.type === 'annotation') return '@'
  if (item.type === 'knowledge') return '文'
  if (item.type === 'topic') return '专'
  if (item.type === 'sql') return 'S'
  if (item.type === 'method') return 'M'
  return item.tool === 'linux' ? 'L' : item.tool === 'curl' ? 'C' : 'G'
}

function titleOf(item) {
  return item.type === 'annotation' ? item.title.replace(/^@/, '') : item.title
}

function badgeOf(item) {
  if (item.type === 'annotation') return '注解'
  if (item.type === 'knowledge') return '知识'
  if (item.type === 'topic') return item.topicLabel || '专题'
  if (item.type === 'sql') return 'SQL'
  if (item.type === 'method') return item.badge || 'API'
  return item.toolLabel || item.tool
}

function indexOfRow(key, rowIndex) {
  let base = 0
  for (const g of groups.value) {
    if (g.key === key) return base + rowIndex
    base += g.rows.length
  }
  return -1
}

function closeOnOverlay(e) {
  if (e.target === e.currentTarget) closeSearch()
}

function highlightParts(value) {
  const source = String(value || '')
  const terms = (query.value.match(/[@#]?[\p{Script=Han}]+|[@#]?[A-Za-z][A-Za-z0-9_.-]*|[0-9]+/gu) || [])
    .sort((a, b) => b.length - a.length)
  if (!terms.length) return [{ value: source, match: false }]
  const parts = []
  let offset = 0
  while (offset < source.length) {
    const next = terms.map((term) => ({ at: source.toLocaleLowerCase().indexOf(term.toLocaleLowerCase(), offset), length: term.length }))
      .filter((item) => item.at >= 0)
      .sort((a, b) => a.at - b.at || b.length - a.length)[0]
    if (!next) break
    if (next.at > offset) parts.push({ value: source.slice(offset, next.at), match: false })
    parts.push({ value: source.slice(next.at, next.at + next.length), match: true })
    offset = next.at + next.length
  }
  if (offset < source.length) parts.push({ value: source.slice(offset), match: false })
  return parts
}
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="search-overlay" @click="closeOnOverlay">
      <div ref="panelRef" class="search-panel" role="dialog" aria-modal="true" aria-label="搜索" @keydown="onDialogKeydown">
        <div class="search-input-row">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <input
            ref="inputRef"
            v-model="query"
            type="search"
            placeholder="搜注解、知识、专题、SQL、API 或 Linux / Git / cURL 命令…"
            autocomplete="off"
            spellcheck="false"
            aria-label="搜索关键词"
            aria-controls="search-results"
            :aria-activedescendant="flatResults.length ? `search-result-${activeIndex}` : undefined"
            aria-autocomplete="list"
            @keydown="onInputKeydown"
          />
          <button class="search-esc" type="button" aria-label="关闭搜索" @click="closeSearch">ESC</button>
        </div>

        <div v-if="hasQuery" class="search-filters" aria-label="搜索结果分类">
          <button
            v-for="filter in categories" :key="filter.key" type="button"
            class="search-filter" :class="{ active: category === filter.key }"
            :aria-pressed="category === filter.key"
            @click="category = filter.key; inputRef?.focus()"
          >{{ filter.label }} <span>{{ categoryCount(filter.key) }}</span></button>
        </div>
        <div v-if="!hasQuery && recentQueries.length" class="search-recent">
          <div class="search-recent__head"><span>最近搜索</span><button type="button" @click="clearRecentQueries">清空记录</button></div>
          <div class="search-recent__list">
            <button v-for="term in recentQueries" :key="term" type="button" @click="useRecent(term)">{{ term }}</button>
          </div>
        </div>
        <div class="search-body" id="search-results" aria-label="搜索结果">
          <template v-if="flatResults.length">
            <template v-for="group in groups" :key="group.key">
              <p class="search-group-label">{{ group.label }}</p>
              <a
                v-for="(row, i) in group.rows"
                :key="row.item.id"
                :id="`search-result-${indexOfRow(group.key, i)}`"
                class="search-item"
                :class="{ active: activeIndex === indexOfRow(group.key, i) }"
                :href="hrefOf(row.item)"
                @click.prevent="go(row.item)"
                @mouseenter="activeIndex = indexOfRow(group.key, i)"
              >
                <span class="search-item__icon" :class="`search-item__icon--${group.type}`">{{ iconOf(row.item) }}</span>
                <span class="search-item__body">
                  <span class="search-item__title"><template v-for="(part, j) in highlightParts(titleOf(row.item))" :key="j"><mark v-if="part.match">{{ part.value }}</mark><template v-else>{{ part.value }}</template></template></span>
                  <span class="search-item__sub">{{ row.item.subtitle }}</span>
                </span>
                <span class="search-item__type">{{ badgeOf(row.item) }}</span>
              </a>
            </template>
          </template>
          <div v-else-if="!hasQuery" class="search-empty">
            <strong>从一个关键词开始</strong>
            可以搜索注解、知识、专题、SQL、方法和命令，也可以点击下方推荐内容。
          </div>
          <div v-else class="search-empty">
            <strong>{{ totalResults && category !== 'all' ? '这个分类里暂时没有结果' : `没有找到「${query}」` }}</strong>
            {{ totalResults && category !== 'all' ? '试试“全部”分类，或换个关键词。' : '试试更短的词，例如“事务”、Redis、@Transactional。多个词可用空格组合。' }}
            <button v-if="category !== 'all'" type="button" class="search-empty__action" @click="category = 'all'">查看全部结果</button>
          </div>
        </div>

        <div class="search-footer">
          <span><kbd>↑</kbd> <kbd>↓</kbd> 选择</span>
          <span><kbd>Enter</kbd> 打开</span>
          <span><kbd>Esc</kbd> 关闭</span>
          <span class="search-footer__count" role="status" aria-live="polite">{{ hasQuery ? `${category === 'all' ? '共' : '当前分类'} ${flatResults.length} 条` : '推荐内容' }}</span>
        </div>
      </div>
    </div>
  </Teleport>
</template>