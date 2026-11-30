<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { attachmentApi, errorText } from '../api.js'

const props = defineProps({
  taskId: { type: [Number, String], required: true },
  currentUser: { type: Object, default: null },
})

const MAX_BYTES = 5 * 1024 * 1024

const attachments = ref([])
const loading = ref(false)
const uploading = ref(false)
const downloadingId = ref(null)
const deletingId = ref(null)
const error = ref('')
const notice = ref('')
const fileInput = ref(null)

const isAdmin = computed(() => props.currentUser?.role === 'ADMIN')

function fileName(item) {
  return item?.originalName || item?.name || item?.fileName || '未命名文件'
}

function fileSize(item) {
  const bytes = item?.sizeBytes ?? item?.size
  if (bytes == null) return ''
  return humanSize(bytes)
}

function humanSize(bytes) {
  const value = Number(bytes)
  if (!Number.isFinite(value) || value < 0) return ''
  if (value < 1024) return `${value} B`
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`
  return `${(value / (1024 * 1024)).toFixed(2)} MB`
}

function uploadedBy(item) {
  return item?.uploader?.displayName || item?.uploader?.username || item?.uploaderName || ''
}

function canDelete(item) {
  if (isAdmin.value) return true
  // 当前 AttachmentResponse 未暴露 uploader 字段；拿不到上传者时先展示按钮，
  // 越权删除由后端返回 403 ProblemDetail，前端展示 detail。
  const uploaderId = item?.uploader?.id ?? item?.uploaderId
  if (uploaderId == null) return true
  return props.currentUser?.id != null && uploaderId === props.currentUser.id
}

function formatDateTime(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  const pad = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    const data = await attachmentApi.list(props.taskId)
    attachments.value = Array.isArray(data) ? data : data?.content || []
  } catch (err) {
    error.value = errorText(err)
  } finally {
    loading.value = false
  }
}

function pickFile() {
  if (uploading.value) return
  fileInput.value?.click()
}

async function onFileChange(event) {
  const file = event.target.files?.[0]
  event.target.value = '' // 允许连续选择同一文件
  if (!file) return
  error.value = ''
  notice.value = ''
  if (file.size > MAX_BYTES) {
    error.value = '文件不能超过 5MB'
    return
  }
  uploading.value = true
  try {
    await attachmentApi.upload(props.taskId, file)
    notice.value = `已上传「${file.name}」`
    await load()
  } catch (err) {
    error.value = errorText(err)
  } finally {
    uploading.value = false
  }
}

async function download(item) {
  if (downloadingId.value) return
  downloadingId.value = item.id
  error.value = ''
  try {
    await attachmentApi.download(item.id, fileName(item))
  } catch (err) {
    error.value = errorText(err)
  } finally {
    downloadingId.value = null
  }
}

async function remove(item) {
  if (!canDelete(item) || deletingId.value) return
  if (!window.confirm(`确定删除附件「${fileName(item)}」吗？`)) return
  deletingId.value = item.id
  error.value = ''
  notice.value = ''
  try {
    await attachmentApi.remove(item.id)
    attachments.value = attachments.value.filter((entry) => entry.id !== item.id)
  } catch (err) {
    error.value = errorText(err)
  } finally {
    deletingId.value = null
  }
}

onMounted(load)

// 详情页在 /tasks/:id 之间跳转时组件会被复用，需要按新 taskId 重新加载
watch(
  () => props.taskId,
  (id, oldId) => {
    if (id != null && id !== oldId) load()
  },
)
</script>

<template>
  <section class="panel">
    <header class="panel-head">
      <h2>附件</h2>
      <span class="count-pill">{{ attachments.length }}</span>
    </header>

    <div class="attachment-toolbar">
      <button type="button" class="btn btn-primary btn-sm" :disabled="uploading" @click="pickFile">
        {{ uploading ? '上传中…' : '上传附件' }}
      </button>
      <span class="muted">单个文件 ≤ 5MB</span>
      <input
        ref="fileInput"
        class="hidden-input"
        type="file"
        aria-label="选择要上传的附件"
        @change="onFileChange"
      />
    </div>

    <p v-if="error" class="form-error" role="alert">{{ error }}</p>
    <p v-if="notice" class="form-notice" role="status">{{ notice }}</p>

    <div v-if="loading" class="panel-loading">附件加载中…</div>

    <div v-else-if="attachments.length === 0" class="empty-state compact">
      <p>暂无附件</p>
      <span>上传截图、日志或文档</span>
    </div>

    <ul v-else class="attachment-list">
      <li v-for="item in attachments" :key="item.id" class="attachment-item">
        <div class="attachment-info">
          <span class="attachment-name" :title="fileName(item)">{{ fileName(item) }}</span>
          <span class="attachment-meta">
            <span v-if="fileSize(item)">{{ fileSize(item) }}</span>
            <span v-if="uploadedBy(item)">· {{ uploadedBy(item) }}</span>
            <span v-if="item.uploadedAt">· {{ formatDateTime(item.uploadedAt) }}</span>
          </span>
        </div>
        <div class="attachment-actions">
          <button
            type="button"
            class="btn btn-ghost btn-sm"
            :disabled="downloadingId === item.id"
            @click="download(item)"
          >
            {{ downloadingId === item.id ? '下载中…' : '下载' }}
          </button>
          <button
            v-if="canDelete(item)"
            type="button"
            class="btn btn-ghost btn-sm danger-text"
            :disabled="deletingId === item.id"
            @click="remove(item)"
          >
            {{ deletingId === item.id ? '删除中…' : '删除' }}
          </button>
        </div>
      </li>
    </ul>
  </section>
</template>