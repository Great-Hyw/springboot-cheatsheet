<script setup>
import { computed } from 'vue'
import { SQL_MODULES, featuredSql, sqlModuleCounts, sqlStats } from '../data/sql'

const modules = computed(() =>
  SQL_MODULES.map((m) => ({ ...m, count: sqlModuleCounts.get(m.id) || 0 })),
)
</script>

<template>
  <div class="main-inner main-inner--wide">
    <section class="cmd-hero">
      <span class="eyebrow">MySQL 8.0 · 七个模块 · 按场景查</span>
      <h1>SQL 不用背，<br />按场景<em>查</em>就行。</h1>
      <p class="hero-sub">
        从「查一批数据」到「建表、加索引、开事务、排查慢查询」，按七个模块收录 70 条常用语句。每条写清楚：解决什么问题、真实语法、能直接执行的例子、容易踩的坑，并附官方 MySQL 手册的出处。
      </p>
      <div class="hero-stats">
        <div class="hero-stat">
          <strong>{{ sqlStats.total }}</strong>
          <span>条语句卡片</span>
        </div>
        <div class="hero-stat">
          <strong>{{ modules.length }}</strong>
          <span>个使用场景模块</span>
        </div>
        <div class="hero-stat">
          <strong>{{ sqlStats.levels.入门 }} / {{ sqlStats.levels.进阶 }}</strong>
          <span>入门 / 进阶</span>
        </div>
        <div class="hero-stat">
          <strong>8.0</strong>
          <span>MySQL 官方手册口径</span>
        </div>
      </div>
    </section>

    <section class="section">
      <div class="section-head">
        <h2 class="section-title">七个模块 <small>查之前先想清楚要动数据还是动结构</small></h2>
      </div>
      <div class="cmd-mod-grid">
        <RouterLink
          v-for="m in modules"
          :key="m.id"
          class="cmd-mod-card"
          :to="{ path: '/sql/list', query: { module: m.id } }"
        >
          <div class="cmd-mod-card__top">
            <strong>
              <span class="cmd-tool-badge cmd-tool-badge--sm" :style="{ background: m.color }">{{ m.icon }}</span>
              {{ m.label }}
            </strong>
            <span>{{ m.count }} 条</span>
          </div>
          <p>{{ m.desc }}</p>
        </RouterLink>
      </div>
    </section>

    <section v-if="featuredSql.length" class="section">
      <div class="section-head">
        <h2 class="section-title">最常查的几条 <small>八成时间都在用</small></h2>
        <RouterLink class="section-more" to="/sql/list">全部语句 →</RouterLink>
      </div>
      <div class="cmd-feat">
        <div class="cmd-feat__list">
          <RouterLink v-for="s in featuredSql" :key="s.id" class="cmd-feat-card" :to="`/sql/${s.id}`">
            <code>{{ s.name }}</code>
            <span>{{ s.tagline }}</span>
          </RouterLink>
        </div>
      </div>
    </section>

    <section class="section" style="margin-bottom: 0">
      <div class="trust-banner trust-banner--cmd">
        <strong>语法对官方，示例真跑过</strong>
        <p>
          每条语句的语法和语义对照 MySQL 8.0 官方手册写成；示例 SQL 在 MySQL 8.0.46 实例上逐条执行，再由独立核查员复核。破坏性语句（UPDATE / DELETE / TRUNCATE / DROP）会明确写出影响范围，不写「无 WHERE 直接删全表」这种示范。
        </p>
        <RouterLink to="/about">看核查方法 →</RouterLink>
      </div>
    </section>
  </div>
</template>