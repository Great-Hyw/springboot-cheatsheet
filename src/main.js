import { createApp } from 'vue'
import App from './App.vue'
import router from './router'
// 基础排版与 .prose/.hljs 语法色（v1 起积累，v5 继续复用）
import './styles/main.css'
// v5 改版样式：令牌 → 基础 → 骨架 → 页面（顺序不要乱，见 docs/DESIGN-V5.md §3）
import './styles/v5/tokens.css'
import './styles/v5/base.css'
import './styles/v5/chrome.css'
import './styles/v5/home.css'
import './styles/v5/topics.css'
import './styles/v5/reference.css'
import './styles/v5/misc.css'
// Aurora workspace: full-width top navigation, glass surfaces and semantic colors.
import './styles/v6/workspace.css'
import './styles/v6/pages.css'
// Liquid Glass 标题：只覆盖首页 hero 大标题，必须最后导入（覆盖 v5/v6 中的标题规则）。
import './styles/v6/liquid-title.css'

createApp(App).use(router).mount('#app')