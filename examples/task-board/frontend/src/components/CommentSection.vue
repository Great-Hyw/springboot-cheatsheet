<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { commentApi, errorText } from '../api.js'

const props = defineProps({
  taskId: { type: [Number, String], required: true },
  currentUser: { type: Object, default: null },
})

const PAGE_SIZE = 20

const comments = ref([])
const page = ref(0)
const totalPages = ref(0)
const loading = ref(false)
const loadingMore = ref(false)
const submitting = ref(false)
const error = ref('')
const draft = ref('')
const deletingId = ref(null)

const isAdmin = computed(() => props.currentUser?.role === 'ADMIN')
const hasMore = computed(() => page.value + 1 < totalPages.value)
const canSubmit = computed(() => draft.value.trim().length > 0 && draft.value.trim().length <= 1000 && !submitting.value)

function formatDateTime(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  const pad = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function authorName(comment) {
  return (
    comment?.author?.displayName ||
    comment?.author?.username ||
    comment?.authorName ||
    comment?.username ||
    '未知用户'
  )
}

function canDelete(comment) {
  const authorId = comment?.author?.id ?? comment?.authorId
  return isAdmin.value || (props.currentUser?.id != null && authorId === props.currentUser.id)
}

async function load(reset = false) {
  if (reset) {
    page.value = 0
    totalPages.value = 0
    comments.value = []
    loading.value = true
  } else {
    loadingMore.value = true
  }
  error.value = ''
  try {
    const data = await commentApi.list(props.taskId, { page: page.value, size: PAGE_SIZE })
    const content = data?.content || []
    comments.value = reset ? content : comments.value.concat(content)
    totalPages.value = data?.totalPages ?? 0
  } catch (err) {
    error.value = errorText(err)
  } finally {
    loading.value = false
    loadingMore.value = false
  }
}

async function loadMore() {
  if (!hasMore.value || loadingMore.value) return
  page.value += 1
  await load(false)
}

async function submit() {
  const content = draft.value.trim()
  if (!content || submitting.value) return
  submitting.value = true
  error.value = ''
  try {
    const created = await commentApi.create(props.taskId, content)
    draft.value = ''
    if (created && created.id != null) {
      // 后端按 createdAt 升序返回，新评论追加到末尾
      comments.value = comments.value.concat(created)
    } else {
      await load(true)
    }
  } catch (err) {
    error.value = errorText(err)
  } finally {
    submitting.value = false
  }
}

async function remove(comment) {
  if (!canDelete(comment) || deletingId.value) return
  if (!window.confirm('确定删除这条评论吗？')) return
  deletingId.value = comment.id
  error.value = ''
  try {
    await commentApi.remove(comment.id)
    comments.value = comments.value.filter((item) => item.id !== comment.id)
  } catch (err) {
    error.value = errorText(err)
  } finally {
    deletingId.value = null
  }
}

onMounted(() => load(true))

// 详情页在 /tasks/:id 之间跳转时组件会被复用，需要按新 taskId 重新加载
watch(
  () => props.taskId,
  (id, oldId) => {
    if (id != null && id !== oldId) load(true)
  },
)
</script>

<template>
  <section class="panel">
    <header class="panel-head">
      <h2>评论</h2>
      <span class="count-pill">{{ comments.length }}</span>
    </header>

    <form class="comment-form" @submit.prevent="submit">
      <label class="sr-only" for="comment-input">评论内容</label>
      <textarea
        id="comment-input"
        v-model="draft"
        rows="3"
        maxlength="1000"
        placeholder="写下你的评论（最多 1000 字）…"
        :disabled="submitting"
      ></textarea>
      <div class="comment-form-foot">
        <span class="muted">{{ draft.length }}/1000</span>
        <button type="submit" class="btn btn-primary btn-sm" :disabled="!canSubmit">
          {{ submitting ? '发送中…' : '发表评论' }}
        </button>
      </div>
    </form>

    <p v-if="error" class="form-error" role="alert">{{ error }}</p>

    <div v-if="loading" class="panel-loading">评论加载中…</div>

    <div v-else-if="comments.length === 0" class="empty-state compact">
      <p>还没有评论</p>
      <span>来抢第一条沙发</span>
    </div>

    <ul v-else class="comment-list">
      <li v-for="comment in comments" :key="comment.id" class="comment-item">
        <div class="comment-head">
          <span class="comment-author">{{ authorName(comment) }}</span>
          <time class="muted">{{ formatDateTime(comment.createdAt) }}</time>
          <button
            v-if="canDelete(comment)"
            type="button"
            class="btn btn-ghost btn-xs danger-text"
            :disabled="deletingId === comment.id"
            @click="remove(comment)"
          >
            {{ deletingId === comment.id ? '删除中…' : '删除' }}
          </button>
        </div>
        <p class="comment-content">{{ comment.content }}</p>
      </li>
    </ul>

    <button
      v-if="hasMore"
      type="button"
      class="btn btn-ghost btn-sm load-more"
      :disabled="loadingMore"
      @click="loadMore"
    >
      {{ loadingMore ? '加载中…' : '加载更多评论' }}
    </button>
  </section>
</template>