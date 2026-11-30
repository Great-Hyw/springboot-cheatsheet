<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import {
  ANNOTATION_CATEGORIES,
  KNOWLEDGE_CATEGORIES,
  annotationCounts,
  knowledgeCounts,
  stats,
} from '../data'
import { COMMAND_TOOLS, commandModuleCounts, commandStats, getToolModules } from '../data/commands'
import { TOPIC_GROUPS, TOPICS, topicCounts } from '../data/topics'
import { SQL_MODULES, sqlModuleCounts, sqlStats } from '../data/sql'
import { METHOD_GROUPS, methodCounts, methodsStats } from '../data/methods'

defineProps({ open: { type: Boolean, default: false } })
defineEmits(['close'])

const route = useRoute()

const activeToolId = computed(() => (route.path.startsWith('/commands/') ? String(route.params.tool || '') : ''))
const activeTool = computed(() => COMMAND_TOOLS.find((t) => t.id === activeToolId.value) || null)
const activeToolModules = computed(() => (activeTool.value ? getToolModules(activeTool.value.id) : []))

const activeTopicId = computed(() => (route.path.startsWith('/topics/') ? String(route.params.topic || '') : ''))

const isToolActive = (id) => route.path === `/commands/${id}`
function isCategoryActive(path, categoryId) {
  return route.path === path && route.query.category === categoryId
}
function isPlainActive(path) {
  return route.path === path && !route.query.category
}
</script>

<template>
  <aside class="sidebar" :class="{ open }" aria-label="侧边导航">
    <div class="sidebar-inner">
      <div class="side-group">
        <p class="side-label">开始</p>
        <RouterLink class="side-link" :class="{ active: isPlainActive('/') }" to="/">首页</RouterLink>
        <RouterLink class="side-link" :class="{ active: isPlainActive('/annotations') }" to="/annotations">
          全部注解
          <span class="side-count">{{ stats.annotations }}</span>
        </RouterLink>
        <RouterLink class="side-link" :class="{ active: isPlainActive('/knowledge') }" to="/knowledge">
          知识文章
          <span class="side-count">{{ stats.knowledge }}</span>
        </RouterLink>
        <RouterLink class="side-link" :class="{ active: isPlainActive('/favorites') }" to="/favorites">我的收藏</RouterLink>
        <RouterLink class="side-link" :class="{ active: isPlainActive('/about') }" to="/about">关于与内容核查</RouterLink>
      </div>

      <div class="side-group">
        <p class="side-label">注解分类</p>
        <RouterLink
          v-for="c in ANNOTATION_CATEGORIES"
          :key="c.id"
          class="side-link"
          :class="{ active: isCategoryActive('/annotations', c.id) }"
          :to="{ path: '/annotations', query: { category: c.id } }"
        >
          <span class="cat-dot" :style="{ background: c.color }"></span>
          {{ c.label }}
          <span class="side-count">{{ annotationCounts.get(c.id) || 0 }}</span>
        </RouterLink>
      </div>

      <div class="side-group">
        <p class="side-label">知识库</p>
        <RouterLink
          v-for="c in KNOWLEDGE_CATEGORIES"
          :key="c.id"
          class="side-link"
          :class="{ active: isCategoryActive('/knowledge', c.id) }"
          :to="{ path: '/knowledge', query: { category: c.id } }"
        >
          <span class="cat-dot" :style="{ background: c.color }"></span>
          {{ c.label }}
          <span class="side-count">{{ knowledgeCounts.get(c.id) || 0 }}</span>
        </RouterLink>
      </div>

      <div class="side-group">
        <p class="side-label">实战专题</p>
        <RouterLink class="side-link" :class="{ active: isPlainActive('/topics') }" to="/topics">
          专题首页
        </RouterLink>
        <template v-for="g in TOPIC_GROUPS" :key="g.id">
          <p class="side-label side-label--sub">{{ g.label }}</p>
          <RouterLink
            v-for="t in TOPICS.filter((x) => x.group === g.id)"
            :key="t.id"
            class="side-link"
            :class="{ active: activeTopicId === t.id }"
            :to="`/topics/${t.id}`"
          >
            <span class="cat-dot" :style="{ background: t.color }"></span>
            {{ t.short }}
            <span class="side-count">{{ topicCounts.get(t.id) || 0 }}</span>
          </RouterLink>
        </template>
      </div>

      <div class="side-group">
        <p class="side-label">命令速查</p>
        <RouterLink class="side-link" :class="{ active: isPlainActive('/commands') }" to="/commands">
          命令速查首页
        </RouterLink>
        <RouterLink
          v-for="t in COMMAND_TOOLS"
          :key="t.id"
          class="side-link"
          :class="{ active: isToolActive(t.id) }"
          :to="`/commands/${t.id}`"
        >
          <span class="tool-dot" :style="{ background: t.color }"></span>
          {{ t.label }}
          <span class="side-count">{{ commandStats.byTool[t.id] || 0 }}</span>
        </RouterLink>
        <RouterLink
          v-for="m in activeToolModules"
          :key="m.id"
          class="side-link side-link--sub"
          :class="{ active: route.query.module === m.id }"
          :to="{ path: `/commands/${activeTool.id}`, query: { module: m.id } }"
        >
          {{ m.label }}
          <span class="side-count">{{ commandModuleCounts.get(m.id) || 0 }}</span>
        </RouterLink>
      </div>

      <div class="side-group">
        <p class="side-label">SQL 速查</p>
        <RouterLink class="side-link" :class="{ active: isPlainActive('/sql') }" to="/sql">
          SQL 速查首页
          <span class="side-count">{{ sqlStats.total }}</span>
        </RouterLink>
        <RouterLink class="side-link" :class="{ active: isPlainActive('/sql/list') }" to="/sql/list">
          全部语句
        </RouterLink>
        <RouterLink
          v-for="m in SQL_MODULES"
          :key="m.id"
          class="side-link"
          :class="{ active: route.path === '/sql/list' && route.query.module === m.id }"
          :to="{ path: '/sql/list', query: { module: m.id } }"
        >
          <span class="cat-dot" :style="{ background: m.color }"></span>
          {{ m.label }}
          <span class="side-count">{{ sqlModuleCounts.get(m.id) || 0 }}</span>
        </RouterLink>
      </div>

      <div v-if="methodsStats.total" class="side-group">
        <p class="side-label">常用类与方法</p>
        <RouterLink class="side-link" :class="{ active: isPlainActive('/methods') }" to="/methods">
          常用类首页
          <span class="side-count">{{ methodsStats.total }}</span>
        </RouterLink>
        <a
          v-for="m in METHOD_GROUPS"
          :key="m.id"
          class="side-link"
          :href="`#/methods#group-${m.id}`"
        >
          <span class="cat-dot" :style="{ background: m.color }"></span>
          {{ m.short }}
          <span class="side-count">{{ methodCounts.get(m.id) || 0 }}</span>
        </a>
      </div>

      <div class="side-note">
        <strong>本站怎么保证不瞎写</strong>
        <p>注解的包名与属性对照 Boot 3.5.16 真实依赖索引；常用类与方法的方法签名用 <code>javap</code> 对照 Boot 3.5.16 的 class 文件核对；Linux / Git 命令对照官方 man、git 文档；SQL 语句对照 MySQL 8.0 官方手册并在真实实例执行示例；实战专题的规范/面经/分层内容对照官方文档，Maven 坐标逐条在 Maven Central 核实；项目实例的代码在真实 JDK / Maven 下跑过 mvn test 与 curl 验证。全部附出处，并有独立核查。</p>
        <RouterLink to="/about" style="font-size: 12px; font-weight: 600">查看核查方法 →</RouterLink>
      </div>
    </div>
  </aside>
</template>