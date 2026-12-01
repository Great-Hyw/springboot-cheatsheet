import { createApp } from 'vue'
import App from './App.vue'
import router from './router'
import './styles/main.css'
// v4 改版样式：令牌 → 公共区块 → 各区域专属（顺序不要乱）
import './styles/v4-tokens.css'
import './styles/v4-common.css'
import './styles/nav-v4.css'
import './styles/home-v4.css'
import './styles/doc-v4.css'

createApp(App).use(router).mount('#app')
