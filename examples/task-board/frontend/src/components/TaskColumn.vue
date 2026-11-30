<script setup>
const props = defineProps({
  status: { type: String, required: true },
  tasks: { type: Array, default: () => [] },
  loading: { type: Boolean, default: false },
  busyIds: { type: Array, default: () => [] },
  canTransition: { type: Boolean, default: true },
  truncated: { type: Boolean, default: false },
})

const emit = defineEmits(['open', 'transition'])

const COLUMN_META = {
  TODO: { title: '待办', hint: 'TODO', tone: 'todo' },
  DOING: { title: '进行中', hint: 'DOING', tone: 'doing' },
  DONE: { title: '已完成', hint: 'DONE', tone: 'done' },
}

const TRANSITIONS = {
  TODO: [{ to: 'DOING', label: '开始' }],
  DOING: [
    { to: 'DONE', label: '完成' },
    { to: 'TODO', label: '退回' },
  ],
  DONE: [{ to: 'DOING', label: '退回' }],
}

const PRIORITY_LABEL = { LOW: '低', MEDIUM: '中', HIGH: '高' }

const meta = COLUMN_META[props.status] || { title: props.status, hint: props.status, tone: 'todo' }
const actions = TRANSITIONS[props.status] || []

function todayString() {
  const now = new Date()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${m}-${d}`
}

function formatDate(value) {
  if (!value) return ''
  return String(value).slice(0, 10)
}

function isOverdue(task) {
  return Boolean(task.dueDate) && task.status !== 'DONE' && formatDate(task.dueDate) < todayString()
}

function isBusy(task) {
  return props.busyIds.includes(task.id)
}
</script>

<template>
  <section class="board-column" :class="`tone-${meta.tone}`" :aria-label="`${meta.title}任务列`">
    <header class="column-head">
      <div class="column-title">
        <span class="status-dot" aria-hidden="true"></span>
        <h2>{{ meta.title }}</h2>
        <span class="count-pill">{{ loading ? '…' : tasks.length }}</span>
      </div>
      <span class="column-hint">{{ meta.hint }}</span>
    </header>

    <div class="column-body">
      <template v-if="loading">
        <div v-for="n in 3" :key="`skeleton-${n}`" class="task-card skeleton-card" aria-hidden="true">
          <div class="skeleton-line w-70"></div>
          <div class="skeleton-line w-40"></div>
        </div>
      </template>

      <template v-else-if="tasks.length === 0">
        <div class="column-empty">
          <p>暂无{{ meta.title }}任务</p>
          <span v-if="status === 'TODO'">点击右上角「新建任务」开始</span>
        </div>
      </template>

      <template v-else>
        <article
          v-for="task in tasks"
          :key="task.id"
          class="task-card"
          tabindex="0"
          role="button"
          @click="emit('open', task)"
          @keydown.enter="emit('open', task)"
          @keydown.space.prevent="emit('open', task)"
        >
          <div class="task-card-top">
            <span class="priority-badge" :class="`priority-${task.priority}`">
              {{ PRIORITY_LABEL[task.priority] || task.priority }}
            </span>
            <span v-if="isOverdue(task)" class="overdue-badge" title="已逾期">逾期</span>
            <span class="task-id">#{{ task.id }}</span>
          </div>

          <h3 class="task-title">{{ task.title }}</h3>
          <p v-if="task.description" class="task-desc">{{ task.description }}</p>

          <div class="task-meta">
            <span v-if="task.dueDate" class="meta-item" :class="{ overdue: isOverdue(task) }">
              截止 {{ formatDate(task.dueDate) }}
            </span>
            <span v-else class="meta-item muted">无截止日</span>
            <span v-if="task.owner" class="meta-item owner" :title="`@${task.owner.username}`">
              {{ task.owner.displayName || task.owner.username }}
            </span>
          </div>

          <div v-if="canTransition && actions.length" class="task-actions" @click.stop>
            <button
              v-for="action in actions"
              :key="action.to"
              type="button"
              class="btn btn-sm"
              :class="action.to === 'DONE' ? 'btn-success' : action.to === 'TODO' ? 'btn-ghost' : 'btn-primary'"
              :disabled="isBusy(task)"
              @click="emit('transition', { task, to: action.to })"
            >
              {{ isBusy(task) ? '处理中…' : action.label }}
            </button>
          </div>
        </article>
      </template>

      <p v-if="!loading && truncated" class="column-truncated">仅显示最近 50 条</p>
    </div>
  </section>
</template>