<script setup>
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { clearSession, getUser } from '../auth.js'

const router = useRouter()
const user = computed(() => getUser())
const initial = computed(() => {
  const name = user.value?.displayName || user.value?.username || '?'
  return name.slice(0, 1).toUpperCase()
})

function logout() {
  clearSession()
  router.push('/login')
}
</script>

<template>
  <header class="app-header">
    <div class="header-inner">
      <router-link to="/" class="brand" aria-label="返回看板">
        <span class="brand-mark" aria-hidden="true">TB</span>
        <span class="brand-text">
          <strong>任务看板</strong>
          <small>Task Board</small>
        </span>
      </router-link>

      <nav class="header-nav" aria-label="主导航">
        <router-link to="/" class="nav-link">看板</router-link>
      </nav>

      <div class="header-user" v-if="user">
        <span class="avatar" aria-hidden="true">{{ initial }}</span>
        <span class="user-meta">
          <strong>{{ user.displayName || user.username }}</strong>
          <small>
            @{{ user.username }}
            <span v-if="user.role" class="role-tag" :class="{ admin: user.role === 'ADMIN' }">
              {{ user.role === 'ADMIN' ? '管理员' : '成员' }}
            </span>
          </small>
        </span>
        <button type="button" class="btn btn-ghost btn-sm" @click="logout">退出登录</button>
      </div>
    </div>
  </header>
</template>