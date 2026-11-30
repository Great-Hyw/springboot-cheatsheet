<script setup>
import { computed, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { authApi, errorText } from '../api.js'
import { saveSession } from '../auth.js'

const router = useRouter()
const route = useRoute()

const tab = ref('login')
const busy = ref(false)
const error = ref('')
const notice = ref('')

const loginForm = reactive({ username: '', password: '' })
const registerForm = reactive({ username: '', displayName: '', password: '', confirm: '' })

const isRegister = computed(() => tab.value === 'register')

function switchTab(next) {
  if (busy.value || tab.value === next) return
  tab.value = next
  error.value = ''
  notice.value = ''
}

function fillDemo(username, password) {
  tab.value = 'login'
  loginForm.username = username
  loginForm.password = password
  error.value = ''
}

function redirectTarget() {
  const target = route.query.redirect
  if (typeof target === 'string' && target.startsWith('/') && target !== '/login') return target
  return '/'
}

function storeSession(data) {
  if (!data?.accessToken) return false
  saveSession(data.accessToken, data.user || null)
  return true
}

async function submitLogin() {
  error.value = ''
  notice.value = ''
  if (!loginForm.username.trim() || !loginForm.password) {
    error.value = '请输入用户名和密码'
    return
  }
  busy.value = true
  try {
    const data = await authApi.login({
      username: loginForm.username.trim(),
      password: loginForm.password,
    })
    if (!storeSession(data)) {
      error.value = '登录响应缺少 accessToken'
      return
    }
    await router.push(redirectTarget())
  } catch (err) {
    error.value = errorText(err) || '登录失败，请检查用户名和密码'
  } finally {
    busy.value = false
  }
}

async function submitRegister() {
  error.value = ''
  notice.value = ''
  const username = registerForm.username.trim()
  const displayName = registerForm.displayName.trim() || username
  if (!username || !registerForm.password) {
    error.value = '请输入用户名和密码'
    return
  }
  // 与后端 RegisterRequest 的校验规则保持一致，提前给出提示
  if (registerForm.password.length < 8 || registerForm.password.length > 72) {
    error.value = '密码长度必须为 8-72 位'
    return
  }
  if (!/[A-Za-z]/.test(registerForm.password) || !/\d/.test(registerForm.password)) {
    error.value = '密码必须同时包含字母和数字'
    return
  }
  if (registerForm.password !== registerForm.confirm) {
    error.value = '两次输入的密码不一致'
    return
  }
  busy.value = true
  try {
    const data = await authApi.register({
      username,
      displayName,
      password: registerForm.password,
    })
    // 兼容两种后端实现：注册直接返回 token，或需要再登录一次
    if (storeSession(data)) {
      await router.push(redirectTarget())
      return
    }
    const loginData = await authApi.login({ username, password: registerForm.password })
    if (storeSession(loginData)) {
      await router.push(redirectTarget())
      return
    }
    notice.value = '注册成功，请登录'
    tab.value = 'login'
    loginForm.username = username
  } catch (err) {
    error.value = errorText(err) || '注册失败'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="auth-page">
    <div class="auth-aside">
      <router-link to="/login" class="brand brand-large">
        <span class="brand-mark" aria-hidden="true">TB</span>
        <span class="brand-text">
          <strong>任务看板</strong>
          <small>Task Board</small>
        </span>
      </router-link>
      <h1>把要做的事，<br />摆到台面上。</h1>
      <p>
        Spring Boot 3 + Vue 3 全栈示例。登录后管理自己的任务、流转状态、写评论、传附件；
        管理员可以看到所有人的任务。
      </p>
      <ul class="auth-points">
        <li>三列看板：待办 / 进行中 / 已完成</li>
        <li>JWT 鉴权，令牌存 localStorage</li>
        <li>评论与附件，全部走真实 REST API</li>
      </ul>
    </div>

    <div class="auth-panel">
      <div class="auth-card">
        <div class="auth-tabs" role="tablist" aria-label="登录或注册">
          <button
            type="button"
            role="tab"
            class="auth-tab"
            :class="{ active: tab === 'login' }"
            :aria-selected="tab === 'login'"
            @click="switchTab('login')"
          >
            登录
          </button>
          <button
            type="button"
            role="tab"
            class="auth-tab"
            :class="{ active: tab === 'register' }"
            :aria-selected="tab === 'register'"
            @click="switchTab('register')"
          >
            注册
          </button>
        </div>

        <form v-if="!isRegister" class="auth-form" @submit.prevent="submitLogin">
          <h2>欢迎回来</h2>
          <label class="field">
            <span class="field-label">用户名</span>
            <input
              v-model="loginForm.username"
              type="text"
              autocomplete="username"
              placeholder="demo"
              :disabled="busy"
            />
          </label>
          <label class="field">
            <span class="field-label">密码</span>
            <input
              v-model="loginForm.password"
              type="password"
              autocomplete="current-password"
              placeholder="••••••••"
              :disabled="busy"
            />
          </label>

          <p v-if="error" class="form-error" role="alert">{{ error }}</p>
          <p v-if="notice" class="form-notice" role="status">{{ notice }}</p>

          <button type="submit" class="btn btn-primary btn-block" :disabled="busy">
            {{ busy ? '登录中…' : '登录' }}
          </button>

          <div class="demo-accounts">
            <p class="muted">演示账号（种子数据）</p>
            <div class="demo-row">
              <button type="button" class="btn btn-ghost btn-sm" :disabled="busy" @click="fillDemo('admin', 'Admin@123')">
                admin / Admin@123
              </button>
              <button type="button" class="btn btn-ghost btn-sm" :disabled="busy" @click="fillDemo('demo', 'Demo@123')">
                demo / Demo@123
              </button>
            </div>
          </div>
        </form>

        <form v-else class="auth-form" @submit.prevent="submitRegister">
          <h2>创建账号</h2>
          <label class="field">
            <span class="field-label">用户名</span>
            <input
              v-model="registerForm.username"
              type="text"
              autocomplete="username"
              placeholder="3-50 个字符"
              :disabled="busy"
            />
          </label>
          <label class="field">
            <span class="field-label">显示名</span>
            <input
              v-model="registerForm.displayName"
              type="text"
              autocomplete="nickname"
              placeholder="留空则使用用户名"
              :disabled="busy"
            />
          </label>
          <label class="field">
            <span class="field-label">密码</span>
            <input
              v-model="registerForm.password"
              type="password"
              autocomplete="new-password"
              placeholder="8-72 位，需同时含字母和数字"
              :disabled="busy"
            />
          </label>
          <label class="field">
            <span class="field-label">确认密码</span>
            <input
              v-model="registerForm.confirm"
              type="password"
              autocomplete="new-password"
              placeholder="再输入一次"
              :disabled="busy"
            />
          </label>

          <p v-if="error" class="form-error" role="alert">{{ error }}</p>
          <p v-if="notice" class="form-notice" role="status">{{ notice }}</p>

          <button type="submit" class="btn btn-primary btn-block" :disabled="busy">
            {{ busy ? '注册中…' : '注册并登录' }}
          </button>
        </form>
      </div>
    </div>
  </div>
</template>