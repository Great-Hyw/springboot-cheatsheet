<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { errorText, taskApi } from '../api.js'
import { getUser } from '../auth.js'
import CommentSection from '../components/CommentSection.vue'
import AttachmentSection from '../components/AttachmentSection.vue'

const route = useRoute()
const router = useRouter()
const currentUser = computed(() => getUser())

const task = ref(null)
const loading = ref(true)
const loadError = ref(null)

const form = reactive({ title: '', description: '', priority: 'MEDIUM', dueDate: '' })
const saving = ref(false)
const saveError = ref('')
const saveNotice = ref('')
const busyTransition = ref(false)
const deleting = ref(false)
const actionError = ref('')

const PRIORITY_LABEL = { LOW: '低', MEDIUM: '中', HIGH: '高' }
const STATUS_LABEL = { TODO: '待办', DOING: '进行中', DONE: '已完成' }
const STATUS_TONE = { TODO: 'todo', DOING: 'doing', DONE: 'done' }
const TRANSITIONS = {
  TODO: [{ to: 'DOING', label: '开始任务', cls: 'btn-primary' }],
  DOING: [
    { to: 'DONE', label: '标记完成', cls: 'btn-success' },
    { to: 'TODO', label: '退回待办', cls: 'btn-ghost' },
  ],
  DONE: [{ to: 'DOING', label: '退回进行中', cls: 'btn-ghost' }],
}
const actions = computed(() => (task.value ? TRANSITIONS[task.value.status] || [] : []))

function formatDateTime(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  const pad = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function fillForm(source) {
  form.title = source?.title || ''
  form.description = source?.description || ''
  form.priority = source?.priority || 'MEDIUM'
  form.dueDate = source?.dueDate ? String(source.dueDate).slice(0, 10) : ''
}

let loadSeq = 0

async function loadTask() {
  const seq = ++loadSeq
  loading.value = true
  loadError.value = null
  actionError.value = ''
  saveNotice.value = ''
  try {
    const data = await taskApi.get(route.params.id)
    // 快速切换任务时丢弃过期响应
    if (seq !== loadSeq) return
    task.value = data
    fillForm(data)
  } catch (err) {
    if (seq !== loadSeq) return
    task.value = null
    loadError.value = err
  } finally {
    if (seq === loadSeq) loading.value = false
  }
}

async function save() {
  if (!task.value || saving.value) return
  saveError.value = ''
  saveNotice.value = ''
  const title = form.title.trim()
  if (!title) {
    saveError.value = '标题不能为空'
    return
  }
  if (title.length > 120) {
    saveError.value = '标题不能超过 120 个字符'
    return
  }
  saving.value = true
  try {
    const payload = {
      title,
      description: form.description.trim() || null,
      priority: form.priority,
      dueDate: form.dueDate || null,
    }
    // 后端支持乐观锁：带上读取时的 version，冲突时返回 409
    if (task.value.version != null) payload.version = task.value.version
    const updated = await taskApi.update(task.value.id, payload)
    task.value = updated
    fillForm(updated)
    saveNotice.value = '已保存'
    window.setTimeout(() => {
      saveNotice.value = ''
    }, 2500)
  } catch (err) {
    saveError.value = errorText(err)
  } finally {
    saving.value = false
  }
}

async function transition(action) {
  if (!task.value || busyTransition.value) return
  actionError.value = ''
  busyTransition.value = true
  try {
    const updated = await taskApi.updateStatus(task.value.id, action.to)
    task.value = updated
    fillForm(updated)
  } catch (err) {
    actionError.value = errorText(err)
  } finally {
    busyTransition.value = false
  }
}

async function removeTask() {
  if (!task.value || deleting.value) return
  if (!window.confirm(`确定删除任务「${task.value.title}」吗？评论和附件会一并删除。`)) return
  deleting.value = true
  actionError.value = ''
  try {
    await taskApi.remove(task.value.id)
    await router.push('/')
  } catch (err) {
    actionError.value = errorText(err)
    deleting.value = false
  }
}

watch(
  () => route.params.id,
  (id, oldId) => {
    if (id && id !== oldId) loadTask()
  },
)

loadTask()
</script>

<template>
  <div class="detail-page">
    <router-link to="/" class="back-link">← 返回看板</router-link>

    <div v-if="loading" class="panel panel-loading large">任务加载中…</div>

    <div v-else-if="loadError" class="panel detail-error">
      <template v-if="loadError.status === 404">
        <h1>任务不存在</h1>
        <p>它可能已被删除，或者链接有误。</p>
      </template>
      <template v-else-if="loadError.status === 403">
        <h1>没有权限</h1>
        <p>你只能查看自己的任务（管理员可查看全部）。</p>
      </template>
      <template v-else>
        <h1>加载失败</h1>
        <p>{{ errorText(loadError) }}</p>
      </template>
      <div class="detail-error-actions">
        <button type="button" class="btn btn-primary" @click="loadTask">重试</button>
        <router-link to="/" class="btn btn-ghost">返回看板</router-link>
      </div>
    </div>

    <template v-else-if="task">
      <header class="detail-head">
        <div class="detail-title">
          <span class="task-id">#{{ task.id }}</span>
          <h1>{{ task.title }}</h1>
          <div class="detail-badges">
            <span class="status-badge" :class="`tone-${STATUS_TONE[task.status]}`">
              {{ STATUS_LABEL[task.status] || task.status }}
            </span>
            <span class="priority-badge" :class="`priority-${task.priority}`">
              优先级 {{ PRIORITY_LABEL[task.priority] || task.priority }}
            </span>
            <span v-if="task.owner" class="owner-badge">
              {{ task.owner.displayName || task.owner.username }}
            </span>
          </div>
        </div>
        <div class="detail-actions">
          <button
            v-for="action in actions"
            :key="action.to"
            type="button"
            class="btn"
            :class="action.cls"
            :disabled="busyTransition"
            @click="transition(action)"
          >
            {{ busyTransition ? '处理中…' : action.label }}
          </button>
          <button type="button" class="btn btn-danger-ghost" :disabled="deleting" @click="removeTask">
            {{ deleting ? '删除中…' : '删除任务' }}
          </button>
        </div>
      </header>

      <p v-if="actionError" class="banner banner-error" role="alert">{{ actionError }}</p>

      <div class="detail-grid">
        <div class="detail-main">
          <section class="panel">
            <header class="panel-head">
              <h2>任务信息</h2>
              <span class="muted">更新于 {{ formatDateTime(task.updatedAt) }}</span>
            </header>

            <form class="detail-form" @submit.prevent="save">
              <label class="field">
                <span class="field-label">标题 <em>*</em></span>
                <input v-model="form.title" type="text" maxlength="120" :disabled="saving" />
              </label>

              <label class="field">
                <span class="field-label">描述</span>
                <textarea
                  v-model="form.description"
                  rows="6"
                  maxlength="2000"
                  placeholder="这个任务要做什么？"
                  :disabled="saving"
                ></textarea>
              </label>

              <div class="field-row">
                <label class="field">
                  <span class="field-label">优先级</span>
                  <select v-model="form.priority" :disabled="saving">
                    <option value="LOW">低</option>
                    <option value="MEDIUM">中</option>
                    <option value="HIGH">高</option>
                  </select>
                </label>
                <label class="field">
                  <span class="field-label">截止日期</span>
                  <input v-model="form.dueDate" type="date" :disabled="saving" />
                </label>
              </div>

              <p v-if="saveError" class="form-error" role="alert">{{ saveError }}</p>
              <p v-if="saveNotice" class="form-notice" role="status">{{ saveNotice }}</p>

              <div class="detail-form-foot">
                <span class="muted">创建于 {{ formatDateTime(task.createdAt) }}</span>
                <button type="submit" class="btn btn-primary" :disabled="saving">
                  {{ saving ? '保存中…' : '保存修改' }}
                </button>
              </div>
            </form>
          </section>

          <CommentSection :task-id="task.id" :current-user="currentUser" />
        </div>

        <aside class="detail-side">
          <section class="panel">
            <header class="panel-head">
              <h2>状态流转</h2>
            </header>
            <p class="transition-hint">
              状态机只允许 待办 → 进行中 → 已完成，以及相邻回退；其它流转后端会返回 409。
            </p>
            <div class="transition-rail">
              <span
                v-for="status in ['TODO', 'DOING', 'DONE']"
                :key="status"
                class="rail-step"
                :class="{
                  active: task.status === status,
                  reached: ['TODO', 'DOING', 'DONE'].indexOf(status) <= ['TODO', 'DOING', 'DONE'].indexOf(task.status),
                }"
              >
                {{ STATUS_LABEL[status] }}
              </span>
            </div>
            <div class="detail-actions vertical">
              <button
                v-for="action in actions"
                :key="`side-${action.to}`"
                type="button"
                class="btn"
                :class="action.cls"
                :disabled="busyTransition"
                @click="transition(action)"
              >
                {{ action.label }}
              </button>
              <p v-if="actions.length === 0" class="muted">当前状态无可用操作</p>
            </div>
          </section>

          <AttachmentSection :task-id="task.id" :current-user="currentUser" />

          <section class="panel meta-panel">
            <header class="panel-head">
              <h2>元信息</h2>
            </header>
            <dl class="meta-list">
              <div><dt>任务 ID</dt><dd>#{{ task.id }}</dd></div>
              <div><dt>负责人</dt><dd>{{ task.owner?.displayName || task.owner?.username || '—' }}</dd></div>
              <div><dt>版本</dt><dd>{{ task.version ?? '—' }}</dd></div>
              <div><dt>创建时间</dt><dd>{{ formatDateTime(task.createdAt) }}</dd></div>
              <div><dt>更新时间</dt><dd>{{ formatDateTime(task.updatedAt) }}</dd></div>
            </dl>
          </section>
        </aside>
      </div>
    </template>
  </div>
</template>