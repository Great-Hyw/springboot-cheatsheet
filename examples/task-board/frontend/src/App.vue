<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import AppHeader from './components/AppHeader.vue'

const route = useRoute()
// 登录页与 404 不显示顶栏，看板与详情页显示
const showHeader = computed(() => route.meta.requiresAuth === true)
</script>

<template>
  <div class="app-shell">
    <AppHeader v-if="showHeader" />
    <main class="app-main">
      <router-view />
    </main>
  </div>
</template>