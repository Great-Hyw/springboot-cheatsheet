<script setup>
/** 页脚（v5）：四列索引 + 数据统计，等宽数字，不使用彩色或装饰。 */
import { stats } from '../data'
import { commandStats } from '../data/commands'
import { methodsStats } from '../data/methods'
import { sqlStats } from '../data/sql'
import { topicStats } from '../data/topics'
</script>

<template>
  <footer class="site-footer">
    <div class="footer-inner">
      <div class="footer-brand">
        <strong>SpringBoot 速查</strong>
        <p>面向 Java 后端开发者的离线速查手册：注解、原理长文、实战专题、SQL、常用类与命令，全部本地可检索。</p>
      </div>

      <nav class="footer-col" aria-label="内容">
        <p class="footer-col__title">内容</p>
        <RouterLink to="/topics">知识地图</RouterLink>
        <RouterLink to="/knowledge">知识库</RouterLink>
        <RouterLink to="/annotations">注解速查</RouterLink>
      </nav>

      <nav class="footer-col" aria-label="工具">
        <p class="footer-col__title">工具</p>
        <RouterLink to="/sql">SQL 速查</RouterLink>
        <RouterLink to="/commands">命令速查</RouterLink>
        <RouterLink to="/methods">常用类与方法</RouterLink>
      </nav>

      <nav class="footer-col" aria-label="关于">
        <p class="footer-col__title">关于</p>
        <RouterLink to="/about">内容核查</RouterLink>
        <RouterLink to="/favorites">我的收藏</RouterLink>
        <RouterLink to="/">回到首页</RouterLink>
      </nav>

      <p class="footer-meta">
        <span>共收录 {{ stats.annotations }} 条注解</span>
        <span class="sep">/</span>
        <span>{{ stats.knowledge }} 篇知识文章</span>
        <span class="sep">/</span>
        <span>{{ topicStats.total }} 篇实战专题</span>
        <span class="sep">/</span>
        <span>{{ sqlStats.total }} 条 SQL</span>
        <span class="sep">/</span>
        <span>{{ methodsStats.total }} 个常用类</span>
        <span class="sep">/</span>
        <span>{{ commandStats.total }} 条命令</span>
        <span class="sep">/</span>
        <span>纯静态 · 可离线</span>
      </p>
    </div>
  </footer>
</template>