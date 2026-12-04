<script setup>
import { useRoute, useRouter } from 'vue-router'

const route = useRoute()
const router = useRouter()
</script>

<template>
  <div class="page">
    <div class="wrap">
      <div class="not-found">
        <p class="mono not-found__code">404</p>
        <h1 class="page-title">这一页不在这里。</h1>
        <p class="deck">
          没有找到 <code class="mono">{{ route.fullPath }}</code>。链接可能拼错了，或者内容已经移动。
        </p>
        <div class="not-found__actions">
          <RouterLink class="btn btn--primary" to="/">回到首页</RouterLink>
          <RouterLink class="btn btn--ghost" to="/annotations">注解速查</RouterLink>
          <button class="btn btn--ghost" type="button" @click="router.back()">返回上一页</button>
        </div>
      </div>
    </div>
  </div>
</template>