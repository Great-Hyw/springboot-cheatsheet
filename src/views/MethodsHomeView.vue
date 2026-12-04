<script setup>
import { computed } from 'vue'
import { METHOD_GROUPS, methodCounts, methodsOfGroup, methodsStats } from '../data/methods'

const groups = computed(() =>
  METHOD_GROUPS.map((g) => ({
    ...g,
    count: methodCounts.get(g.id) || 0,
    items: methodsOfGroup(g.id),
  })),
)

function pad(n) {
  return String(n).padStart(2, '0')
}
</script>

<template>
  <div class="page">
    <div class="wrap">
      <header class="page-head">
        <p class="eyebrow">Reference · Java Classes</p>
        <h1 class="page-title">常用类与方法</h1>
        <p class="lede">
          Spring 官方类与接口的速查，按使用场景分为 {{ methodsStats.groups }} 组：
          {{ methodsStats.total }} 个类、{{ methodsStats.methodsListed }} 个签名，都给出来自 Boot 3.5.x 的真实签名。
        </p>
        <p class="page-meta">
          <span class="mono">{{ methodsStats.total }} 个类</span>
          <span aria-hidden="true">/</span>
          <span class="mono">{{ methodsStats.methodsListed }} 个方法</span>
          <span aria-hidden="true">/</span>
          <span class="mono">{{ methodsStats.groups }} 个分组</span>
        </p>
      </header>

      <div class="ref-stats">
        <div class="ref-stat">
          <span class="ref-stat__num">{{ methodsStats.total }}</span>
          <span class="ref-stat__label">收录类</span>
        </div>
        <div class="ref-stat">
          <span class="ref-stat__num">{{ methodsStats.methodsListed }}</span>
          <span class="ref-stat__label">方法签名</span>
        </div>
        <div class="ref-stat">
          <span class="ref-stat__num">{{ methodsStats.levels.入门 }}</span>
          <span class="ref-stat__label">入门</span>
        </div>
        <div class="ref-stat">
          <span class="ref-stat__num">{{ methodsStats.levels.进阶 }}</span>
          <span class="ref-stat__label">进阶</span>
        </div>
      </div>

      <section
        v-for="(g, gi) in groups"
        :key="g.id"
        class="ref-group"
        :aria-labelledby="`method-group-${g.id}`"
        :class="{ 'ref-list-gap': gi === 0 }"
      >
        <header class="ref-group__head">
          <span class="ref-group__dot" aria-hidden="true"></span>
          <h2 :id="`method-group-${g.id}`" class="ref-group__title">{{ g.label }}</h2>
          <span class="ref-group__desc">{{ g.desc }}</span>
          <span class="ref-group__count">{{ pad(g.count) }} 个类</span>
        </header>
        <ol class="list list--cols">
          <li v-for="(m, i) in g.items" :key="m.id" class="list__item ref-method-card">
            <RouterLink class="list__link" :to="`/methods/${m.id}`">
              <span class="list__num">{{ pad(i + 1) }}</span>
              <span class="list__body">
                <span class="list__title">{{ m.title }}</span>
                <span class="list__desc">{{ m.summary }}</span>
                <span class="ref-method-card__fqcn">{{ m.fqcn }}</span>
              </span>
              <span class="list__meta ref-method-card__meta">
                <span class="tag">{{ m.level }}</span>
                <span class="mono">{{ m.readingMinutes }} 分钟</span>
              </span>
            </RouterLink>
          </li>
        </ol>
      </section>

      <p class="ref-note">
        全部签名以 Spring Boot 3.5.16 的 class 文件为准；示例默认是 Spring MVC + Spring Data JPA 环境，
        其它栈请对照官方 Javadoc。
      </p>
    </div>
  </div>
</template>