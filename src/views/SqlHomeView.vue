<script setup>
import { computed } from 'vue'
import { SQL_MODULES, featuredSql, sqlModuleCounts, sqlStats } from '../data/sql'

const modules = computed(() =>
  SQL_MODULES.map((m) => ({ ...m, count: sqlModuleCounts.get(m.id) || 0 })),
)

const featured = computed(() => featuredSql.slice(0, 6))

function pad(n) {
  return String(n).padStart(2, '0')
}
</script>

<template>
  <div class="page">
    <div class="wrap">
      <header class="page-head">
        <p class="eyebrow">Reference · SQL / MySQL</p>
        <h1 class="page-title">SQL 语句速查</h1>
        <p class="lede">
          从 SELECT 到事务、索引与函数窗口，按七个模块收好 {{ sqlStats.total }} 条常用语句。
          每条给出可直接粘贴的语法、真实示例和线上容易踩的坑。
        </p>
        <p class="page-meta">
          <span class="mono">{{ sqlStats.total }} 条语句</span>
          <span aria-hidden="true">/</span>
          <span class="mono">{{ sqlStats.modules }} 个模块</span>
          <span aria-hidden="true">/</span>
          <span class="mono">MySQL 8.0</span>
        </p>
      </header>

      <div class="ref-stats">
        <div class="ref-stat">
          <span class="ref-stat__num">{{ sqlStats.total }}</span>
          <span class="ref-stat__label">语句总数</span>
        </div>
        <div class="ref-stat">
          <span class="ref-stat__num">{{ pad(sqlStats.modules) }}</span>
          <span class="ref-stat__label">模块</span>
        </div>
        <div class="ref-stat">
          <span class="ref-stat__num">{{ sqlStats.levels['入门'] }}</span>
          <span class="ref-stat__label">入门</span>
        </div>
        <div class="ref-stat">
          <span class="ref-stat__num">{{ sqlStats.levels['进阶'] }}</span>
          <span class="ref-stat__label">进阶</span>
        </div>
      </div>

      <section class="ref-group" aria-labelledby="sql-modules">
        <header class="ref-group__head">
          <span class="ref-group__dot" aria-hidden="true"></span>
          <h2 id="sql-modules" class="ref-group__title">按模块浏览</h2>
          <span class="ref-group__count">{{ SQL_MODULES.length }} 个模块</span>
        </header>
        <ol class="list list--cols">
          <li v-for="(m, i) in modules" :key="m.id" class="list__item cmd-mod-card">
            <RouterLink class="list__link" :to="{ path: '/sql/list', query: { module: m.id } }">
              <span class="list__num">{{ pad(i + 1) }}</span>
              <span class="list__body">
                <span class="list__title">
                  {{ m.label }}<span class="cmd-mod-card__mark"> · {{ m.short }}</span>
                </span>
                <span class="list__desc">{{ m.desc }}</span>
              </span>
              <span class="list__meta">{{ m.count }} 条</span>
            </RouterLink>
          </li>
        </ol>
        <div class="ref-more">
          <RouterLink class="btn" to="/sql/list">全部 {{ sqlStats.total }} 条语句 →</RouterLink>
        </div>
      </section>

      <section v-if="featured.length" class="ref-group" aria-labelledby="sql-featured">
        <header class="ref-group__head">
          <span class="ref-group__dot" aria-hidden="true"></span>
          <h2 id="sql-featured" class="ref-group__title">精选语句</h2>
          <span class="ref-group__count">编辑推荐</span>
        </header>
        <ol class="list list--tight">
          <li v-for="(s, i) in featured" :key="s.id" class="list__item">
            <RouterLink class="list__link" :to="`/sql/${s.id}`">
              <span class="list__num">{{ pad(i + 1) }}</span>
              <span class="list__body">
                <span class="list__title"><span class="cmd-card__name">{{ s.name }}</span></span>
                <span class="list__desc">{{ s.tagline }}</span>
              </span>
              <span class="list__meta">{{ s.moduleShort }} · {{ s.level }}</span>
            </RouterLink>
          </li>
        </ol>
      </section>

      <p class="ref-note">
        语句以 MySQL 8.0 为准，SQL 方言差异（窗口函数、JSON、CTE）在各条目的版本注意里单独标注；
        执行计划与索引部分偏运维场景，改数据前先在测试库验证影响行数。
      </p>
    </div>
  </div>
</template>