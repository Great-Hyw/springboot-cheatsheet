<script setup>
import { onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'

const props = defineProps({
  open: { type: Boolean, default: false },
  busy: { type: Boolean, default: false },
  error: { type: String, default: '' },
  mode: { type: String, default: 'create' }, // create | edit
  initial: { type: Object, default: null },
})

const emit = defineEmits(['close', 'submit'])

const form = reactive({
  title: '',
  description: '',
  priority: 'MEDIUM',
  dueDate: '',
})
const localError = ref('')

watch(
  () => props.open,
  (isOpen) => {
    document.body.style.overflow = isOpen ? 'hidden' : ''
    if (!isOpen) return
    localError.value = ''
    const src = props.initial || {}
    form.title = src.title || ''
    form.description = src.description || ''
    form.priority = src.priority || 'MEDIUM'
    form.dueDate = src.dueDate ? String(src.dueDate).slice(0, 10) : ''
  },
  { immediate: true },
)

function onKeydown(event) {
  if (event.key === 'Escape' && props.open) close()
}

onMounted(() => window.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  document.body.style.overflow = ''
})

function close() {
  if (props.busy) return
  emit('close')
}

function submit() {
  localError.value = ''
  const title = form.title.trim()
  if (!title) {
    localError.value = '标题不能为空'
    return
  }
  if (title.length > 120) {
    localError.value = '标题不能超过 120 个字符'
    return
  }
  emit('submit', {
    title,
    description: form.description.trim() || null,
    priority: form.priority,
    dueDate: form.dueDate || null,
  })
}
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="modal-overlay" @click.self="close" @keydown.esc="close">
      <div class="modal" role="dialog" aria-modal="true" aria-labelledby="task-form-title">
        <header class="modal-head">
          <h2 id="task-form-title">{{ mode === 'edit' ? '编辑任务' : '新建任务' }}</h2>
          <button type="button" class="icon-btn" aria-label="关闭" :disabled="busy" @click="close">×</button>
        </header>

        <form class="modal-body" @submit.prevent="submit">
          <label class="field">
            <span class="field-label">标题 <em>*</em></span>
            <input
              v-model="form.title"
              type="text"
              maxlength="120"
              placeholder="例如：完成登录接口联调"
              :disabled="busy"
              autofocus
            />
          </label>

          <label class="field">
            <span class="field-label">描述</span>
            <textarea
              v-model="form.description"
              rows="4"
              maxlength="2000"
              placeholder="补充任务背景、验收标准…"
              :disabled="busy"
            ></textarea>
          </label>

          <div class="field-row">
            <label class="field">
              <span class="field-label">优先级</span>
              <select v-model="form.priority" :disabled="busy">
                <option value="LOW">低</option>
                <option value="MEDIUM">中</option>
                <option value="HIGH">高</option>
              </select>
            </label>

            <label class="field">
              <span class="field-label">截止日期</span>
              <input v-model="form.dueDate" type="date" :disabled="busy" />
            </label>
          </div>

          <p v-if="localError || error" class="form-error" role="alert">{{ localError || error }}</p>

          <footer class="modal-foot">
            <button type="button" class="btn btn-ghost" :disabled="busy" @click="close">取消</button>
            <button type="submit" class="btn btn-primary" :disabled="busy">
              {{ busy ? '保存中…' : mode === 'edit' ? '保存修改' : '创建任务' }}
            </button>
          </footer>
        </form>
      </div>
    </div>
  </Teleport>
</template>