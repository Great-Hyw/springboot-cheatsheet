<script setup>
import { computed } from 'vue'
import { METHOD_GROUPS, featuredMethods, methodCounts, methods, methodsOfGroup, methodsStats } from '../data/methods'

const grouped = computed(() =>
  METHOD_GROUPS.map((g) => ({ ...g, count: methodCounts.get(g.id) || 0, items: methodsOfGroup(g.id) })),
)
</script>

<template>
  <div class="main-inner main-inner--wide">
    <section class="cmd-hero">
      <span class="eyebrow">Spring Boot 3.5.16 · {{ methodsStats.total }} 个类 · 按类查方法</span>
      <h1>方法记不住，<br />按类<em>查</em>就行。</h1>
      <p class="hero-sub">
        ResponseEntity、ProblemDetail、RestClient、JdbcTemplate、Pageable、MockMvc 这些天天要 import 的类，逐个整理成「什么时候用 + 真实方法签名 + 能抄的示例 + 容易踩的坑」。签名对照 Boot 3.5.16 的真实 class 文件用 javap 核对过，不凭印象写。
      </p>
      <div class="hero-stats">
        <div class="hero-stat">
          <strong>{{ methodsStats.total }}</strong>
          <span>个常用类</span>
        </div>
        <div class="hero-stat">
          <strong>{{ methodsStats.groups }}</strong>
          <span>个使用分组</span>
        </div>
        <div class="hero-stat">
          <strong>{{ methodsStats.methodsListed }}</strong>
          <span>条方法签名</span>
        </div>
        <div class="hero-stat">
          <strong>{{ methodsStats.levels.入门 }} / {{ methodsStats.levels.进阶 }}</strong>
          <span>入门 / 进阶</span>
        </div>
      </div>
    </section>

    <section class="section">
      <div class="section-head">
        <h2 class="section-title">七个分组 <small>先想清楚是写接口、查库，还是测试</small></h2>
      </div>
      <div class="cmd-mod-grid">
        <RouterLink
          v-for="g in grouped"
          :key="g.id"
          class="cmd-mod-card"
          :to="{ path: '/methods', hash: `#group-${g.id}` }"
        >
          <div class="cmd-mod-card__top">
            <strong>
              <span class="cmd-tool-badge cmd-tool-badge--sm" :style="{ background: g.color }">{{ g.icon }}</span>
              {{ g.label }}
            </strong>
            <span>{{ g.count }} 个类</span>
          </div>
          <p>{{ g.desc }}</p>
        </RouterLink>
      </div>
    </section>

    <section v-if="featuredMethods.length" class="section">
      <div class="section-head">
        <h2 class="section-title">最常查的几个 <small>八成时间都在用</small></h2>
      </div>
      <div class="cmd-feat">
        <div class="cmd-feat__list">
          <RouterLink
            v-for="m in featuredMethods"
            :key="m.id"
            class="cmd-feat-card"
            :to="`/methods/${m.id}`"
          >
            <code>{{ m.title }}</code>
            <span>{{ m.summary }}</span>
          </RouterLink>
        </div>
      </div>
    </section>

    <section v-for="g in grouped" :id="`group-${g.id}`" :key="g.id" class="section method-group">
      <div class="section-head">
        <h2 class="section-title">
          <span class="cmd-tool-badge cmd-tool-badge--sm" :style="{ background: g.color }">{{ g.icon }}</span>
          {{ g.label }} <small>{{ g.count }} 个类 · {{ g.desc }}</small>
        </h2>
      </div>
      <div class="method-grid">
        <RouterLink v-for="m in g.items" :key="m.id" class="method-card" :to="`/methods/${m.id}`">
          <div class="method-card__head">
            <h3>{{ m.title }}</h3>
            <span class="tag" :class="{ 'tag--adv': m.level === '进阶' }">{{ m.level }}</span>
          </div>
          <code class="method-card__fqcn">{{ m.fqcn }}</code>
          <p>{{ m.summary }}</p>
          <div class="method-card__foot">
            <span>{{ m.methods.length }} 条方法</span>
            <span>·</span>
            <span>{{ m.readingMinutes }} 分钟</span>
          </div>
        </RouterLink>
      </div>
    </section>

    <section class="section" style="margin-bottom: 0">
      <div class="trust-banner trust-banner--cmd">
        <strong>签名对 class 文件，示例编译过</strong>
        <p>
          每个方法签名都用 <code>javap</code> 对照 Boot 3.5.16 的真实 jar 核对，示例代码在独立证据工程里 <code>mvn compile</code> 通过；再由独立核查员抽查签名与坑。本站讲「类和方法怎么调」，注解本身的用法归「注解速查」，两边不互相搬运。
        </p>
        <RouterLink to="/about">看核查方法 →</RouterLink>
      </div>
    </section>
  </div>
</template>

<style scoped>
.method-group {
  scroll-margin-top: 84px;
}
.method-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 12px;
}
.method-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 14px 16px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--surface);
  color: inherit;
  text-decoration: none;
  transition: border-color 0.15s ease, transform 0.15s ease;
}
.method-card:hover {
  border-color: var(--accent);
  transform: translateY(-1px);
}
.method-card__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.method-card__head h3 {
  margin: 0;
  font-size: 15px;
}
.method-card__fqcn {
  font-size: 11px;
  color: var(--text-muted);
  word-break: break-all;
}
.method-card p {
  margin: 0;
  font-size: 12.5px;
  color: var(--text-soft);
  line-height: 1.6;
}
.method-card__foot {
  margin-top: auto;
  display: flex;
  gap: 4px;
  font-size: 11.5px;
  color: var(--text-muted);
}
</style>