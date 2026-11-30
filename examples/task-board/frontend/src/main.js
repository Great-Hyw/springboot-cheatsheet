import { createApp } from 'vue'
import App from './App.vue'
import router from './router.js'
import { setUnauthorizedHandler } from './api.js'
import './styles.css'

// api.js 遇到 401 时回调这里：清态已在 api 层完成，这里只负责路由跳转
setUnauthorizedHandler(() => {
  const current = router.currentRoute.value
  if (current.path === '/login') return
  return router.push({
    path: '/login',
    query: current.fullPath && current.fullPath !== '/' ? { redirect: current.fullPath } : {},
  })
})

createApp(App).use(router).mount('#app')