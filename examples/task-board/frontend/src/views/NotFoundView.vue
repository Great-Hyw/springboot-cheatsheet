<script setup>
import { isLoggedIn } from '../auth.js'
</script>

<template>
  <div class="notfound-page">
    <div class="notfound-card">
      <p class="notfound-code">404</p>
      <h1>这个页面不存在</h1>
      <p class="muted">链接可能已经失效，或者你输错了地址。</p>
      <div class="notfound-actions">
        <router-link v-if="isLoggedIn()" to="/" class="btn btn-primary">返回看板</router-link>
        <router-link v-else to="/login" class="btn btn-primary">去登录</router-link>
      </div>
    </div>
  </div>
</template>