<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { errorText, taskApi } from '../api.js'
import { getUser } from '../auth.js'
import TaskColumn from '../components/TaskColumn.vue'
import TaskFormModal from '../components/TaskFormModal.vue'

const PAGE_SIZE = 50
const COLUMN_ORDER = ['TODO', 'DOING', 'DONE']

const router = useRouter()
const currentUser = computed(() => getUser())

const stats = ref(null)
const statsLoading = ref(false)
const columns = reactive({ TODO: [], DOING: [], DONE: [] })
const columnsLoading = ref(false)
const listError = ref('')
const actionError = ref('')

const filters = reactive({ keyword: '', priority: '' })
const appliedFilters = reactive({ keyword: '', priority: '' })

const modalOpen = ref(false)
const creating = ref(false)
const createError = ref('')
const busyIds = ref([])

const hasFilters = computed(() => Boolean(appliedFilters.keyword || appliedFilters.priority))
const truncated = computed(() => COLUMN_ORDER.some((status) => columns[status].length >= PAGE_SIZE))

function normalizeStats(data) {
  if (!data) return null
  const byStatus = data.byStatus || {}
  const byPriority = data.byPriority || {}
  return {
    total: data.total ?? 0,
    todo: data.todo ?? byStatus.TODO ?? 0,
    doing: data.doing ?? byStatus.DOING ?? 0,
    done: data.done ?? byStatus.DONE ?? 0,
    overdue: data.overdue ?? 0,
    high: byPriority.HIGH ?? 0,
    medium: byPriority.MEDIUM ?? 0,
    low: byPriority.LOW ?? 0,
  }
}

function buildQuery(status) {
  return {
    status,
    keyword: appliedFilters.keyword || undefined,
    priority: appliedFilters.priority || undefined,
    page: 0,
    size: PAGE_SIZE,
    sort: 'createdAt,desc',
  }
}

async function loadStats(silent = false) {
  if (!silent) statsLoading.value = true
  try {
    stats.value = normalizeStats(await taskApi.stats())
  } catch (err) {
    if (!silent) actionError.value = errorText(err)
  } finally {
    statsLoading.value = false
  }
}

async function loadColumns(silent = false) {
  if (!silent) columnsLoading.value = true
  listError.value = ''
  try {
    const results = await Promise.all(COLUMN_ORDER.map((status) => taskApi.list(buildQuery(status))))
    COLUMN_ORDER.forEach((status, index) => {
      columns[status] = results[index]?.content || []
    })
  } catch (err) {
    listError.value = errorText(err)
    COLUMN_ORDER.forEach((status) => {
      columns[status] = []
    })
  } finally {
    columnsLoading.value = false
  }
}

async function refreshAll(silent = false) {
  await Promise.all([loadStats(silent), loadColumns(silent)])
}

function applyFilters() {
  appliedFilters.keyword = filters.keyword.trim()
  appliedFilters.priority = filters.priority
  refreshAll(true)
}

function resetFilters() {
  filters.keyword = ''
  filters.priority = ''
  applyFilters()
}

function openTask(task) {
  router.push(`/tasks/${task.id}`)
}

async function transition({ task, to }) {
  if (busyIds.value.includes(task.id)) return
  actionError.value = ''
  busyIds.value = [...busyIds.value, task.id]
  try {
    await taskApi.updateStatus(task.id, to)
    await refreshAll(true)
  } catch (err) {
    actionError.value = errorText(err)
  } finally {
    busyIds.value = busyIds.value.filter((id) => id !== task.id)
  }
}

function openCreate() {
  createError.value = ''
  modalOpen.value = true
}

async function createTask(payload) {
  creating.value = true
  createError.value = ''
  try {
    await taskApi.create(payload)
    modalOpen.value = false
    await refreshAll(true)
  } catch (err) {
    createError.value = errorText(err)
  } finally {
    creating.value = false
  }
}

onMounted(() => refreshAll(false))
</script>

<template>
  <div class="board-page">
    <header class="page-head">
      <div>
        <h1 class="page-title">看板</h1>
        <p class="page-sub">
          你好，{{ currentUser?.displayName || currentUser?.username || '同学' }}
          <span v-if="currentUser?.role === 'ADMIN'" class="role-tag admin">管理员视角 · 可见全部任务</span>
        </p>
      </div>
      <button type="button" class="btn btn-primary" @click="openCreate">＋ 新建任务</button>
    </header>

    <section class="stats-grid" aria-label="任务统计">
      <div class="stat-card">
        <span class="stat-label">全部任务</span>
        <strong class="stat-value">{{ statsLoading ? '—' : (stats?.total ?? 0) }}</strong>
        <span class="stat-sub">
          高 {{ stats?.high ?? 0 }} · 中 {{ stats?.medium ?? 0 }} · 低 {{ stats?.low ?? 0 }}
        </span>
      </div>
      <div class="stat-card tone-todo">
        <span class="stat-label">待办</span>
        <strong class="stat-value">{{ statsLoading ? '—' : (stats?.todo ?? 0) }}</strong>
        <span class="stat-sub">还没开始</span>
      </div>
      <div class="stat-card tone-doing">
        <span class="stat-label">进行中</span>
        <strong class="stat-value">{{ statsLoading ? '—' : (stats?.doing ?? 0) }}</strong>
        <span class="stat-sub">正在推进</span>
      </div>
      <div class="stat-card tone-done">
        <span class="stat-label">已完成</span>
        <strong class="stat-value">{{ statsLoading ? '—' : (stats?.done ?? 0) }}</strong>
        <span class="stat-sub">已收尾</span>
      </div>
      <div class="stat-card tone-overdue">
        <span class="stat-label">已逾期</span>
        <strong class="stat-value">{{ statsLoading ? '—' : (stats?.overdue ?? 0) }}</strong>
        <span class="stat-sub">未完成且已过截止日</span>
      </div>
    </section>

    <section class="board-toolbar" aria-label="筛选条件">
      <form class="filters" @submit.prevent="applyFilters">
        <label class="search-field">
          <span class="sr-only">关键字</span>
          <input
            v-model="filters.keyword"
            type="search"
            placeholder="搜索标题或描述…"
            :disabled="columnsLoading"
          />
        </label>
        <label class="select-field">
          <span class="sr-only">优先级</span>
          <select v-model="filters.priority" :disabled="columnsLoading">
            <option value="">全部优先级</option>
            <option value="HIGH">高优先级</option>
            <option value="MEDIUM">中优先级</option>
            <option value="LOW">低优先级</option>
          </select>
        </label>
        <button type="submit" class="btn btn-primary btn-sm" :disabled="columnsLoading">筛选</button>
        <button
          v-if="hasFilters"
          type="button"
          class="btn btn-ghost btn-sm"
          :disabled="columnsLoading"
          @click="resetFilters"
        >
          清除筛选
        </button>
      </form>
      <button type="button" class="btn btn-ghost btn-sm" :disabled="columnsLoading || statsLoading" @click="refreshAll(false)">
        {{ columnsLoading ? '刷新中…' : '刷新' }}
      </button>
    </section>

    <p v-if="actionError" class="banner banner-error" role="alert">
      {{ actionError }}
      <button type="button" class="banner-close" aria-label="关闭提示" @click="actionError = ''">×</button>
    </p>

    <div v-if="listError" class="banner banner-error" role="alert">
      <span>加载任务失败：{{ listError }}</span>
      <button type="button" class="btn btn-ghost btn-sm" @click="refreshAll(false)">重试</button>
    </div>

    <div class="board-columns">
      <TaskColumn
        v-for="status in COLUMN_ORDER"
        :key="status"
        :status="status"
        :tasks="columns[status]"
        :loading="columnsLoading"
        :busy-ids="busyIds"
        :truncated="columns[status].length >= PAGE_SIZE"
        @open="openTask"
        @transition="transition"
      />
    </div>

    <p v-if="truncated" class="muted board-note">
      每列最多展示最近 50 条任务（后端分页上限）；可用关键字/优先级筛选缩小范围。
    </p>

    <TaskFormModal
      :open="modalOpen"
      mode="create"
      :busy="creating"
      :error="createError"
      @close="modalOpen = false"
      @submit="createTask"
    />
  </div>
</template>