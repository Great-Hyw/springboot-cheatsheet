import { createRouter, createWebHistory } from 'vue-router'
import { isLoggedIn } from './auth.js'
import LoginView from './views/LoginView.vue'
import BoardView from './views/BoardView.vue'
import TaskDetailView from './views/TaskDetailView.vue'
import NotFoundView from './views/NotFoundView.vue'

const routes = [
  {
    path: '/login',
    name: 'login',
    component: LoginView,
    meta: { title: '登录', guestOnly: true },
  },
  {
    path: '/',
    name: 'board',
    component: BoardView,
    meta: { title: '看板', requiresAuth: true },
  },
  {
    path: '/tasks/:id',
    name: 'task-detail',
    component: TaskDetailView,
    props: true,
    meta: { title: '任务详情', requiresAuth: true },
  },
  {
    path: '/:pathMatch(.*)*',
    name: 'not-found',
    component: NotFoundView,
    meta: { title: '页面不存在' },
  },
]

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior: () => ({ top: 0 }),
})

router.beforeEach((to) => {
  if (to.meta.requiresAuth && !isLoggedIn()) {
    return {
      path: '/login',
      query: to.fullPath && to.fullPath !== '/' ? { redirect: to.fullPath } : {},
    }
  }
  if (to.meta.guestOnly && isLoggedIn()) {
    return { path: '/' }
  }
  return true
})

router.afterEach((to) => {
  document.title = to.meta?.title ? `${to.meta.title} · 任务看板` : '任务看板'
})

export default router