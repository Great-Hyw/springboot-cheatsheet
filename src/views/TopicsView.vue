<script setup>
/**
 * 专题总览页 v5（知识地图）：页头 + 学习路径步骤条 + 按组编号索引。
 * 设计语言见 docs/DESIGN-V5.md §1/§5：纸白底、发丝线、单一强调色，编号与元信息走等宽字体。
 * 篇数与专题数全部来自 src/data/topics.js，模板里不写死任何数字。
 */
import { computed } from 'vue'
import { TOPIC_GROUPS, TOPICS, topicCounts, topicStats } from '../data/topics'

const countOf = (id) => topicCounts.get(id) || 0

// 组有自己的编号（01–04），组内专题从 01 重新编号，形成「章节 → 条目」的层级
const groups = computed(() =>
  TOPIC_GROUPS.map((group, gi) => {
    const list = TOPICS.filter((t) => t.group === group.id).map((t, i) => ({
      ...t,
      num: String(i + 1).padStart(2, '0'),
      count: countOf(t.id),
    }))
    return {
      ...group,
      index: String(gi + 1).padStart(2, '0'),
      list,
      count: list.reduce((n, t) => n + t.count, 0),
    }
  }),
)

// 学习路径：工程实战组从「约定」到「上线」，正好是 01 → 06 的阅读顺序
const pathSteps = computed(() =>
  TOPICS.filter((t) => t.group === 'practice').map((t, i) => ({
    ...t,
    num: String(i + 1).padStart(2, '0'),
    count: countOf(t.id),
  })),
)
</script>

<template>
  <div class="page topics-page">
    <div class="wrap">
      <header class="page-head">
        <p class="eyebrow">知识地图 · 专题总览</p>
        <h1 class="page-title">知识地图</h1>
        <p class="lede">
          {{ topicStats.groups }} 个专题组、{{ topicStats.blocks }} 个专题、{{ topicStats.total }} 篇长文。
          先按组找到自己所在的位置，再沿学习路径从约定读到上线；组内编号即阅读顺序。
        </p>
        <div class="page-meta">
          <span class="page-meta__item">{{ pathSteps.length }} 步学习路径</span>
          <span class="page-meta__item">{{ topicStats.total }} 篇 · 篇数随内容自动统计</span>
          <span class="page-meta__item">按组独立收录，跨组用关联知识互链</span>
        </div>
      </header>

      <!-- 学习路径：横向步骤条，01→06 用发丝线衔接，不用彩色胶囊 -->
      <section v-if="pathSteps.length" class="section path-section" aria-labelledby="path-title">
        <div class="section-head">
          <h2 id="path-title" class="section-head__title">学习路径</h2>
          <span class="section-head__aside">01 → 06 · 从约定到上线</span>
        </div>
        <ol class="path">
          <li v-for="step in pathSteps" :key="step.id" class="path__item topic-card">
            <RouterLink class="path__link" :to="`/topics/${step.id}`">
              <span class="path__num" aria-hidden="true">{{ step.num }}</span>
              <span class="path__name">{{ step.short }}</span>
              <span class="path__meta">{{ step.count }} 篇</span>
            </RouterLink>
          </li>
        </ol>
      </section>

      <!-- 分组索引：每组一个章节，组内每个专题一行 -->
      <section
        v-for="group in groups"
        :id="`group-${group.id}`"
        :key="group.id"
        class="section topic-group"
        :aria-labelledby="`group-${group.id}-title`"
      >
        <div class="section-head">
          <h2 :id="`group-${group.id}-title`" class="section-head__title glass-title">
            <span class="topic-group__index" aria-hidden="true">{{ group.index }}</span>{{ group.label }}
          </h2>
          <span class="section-head__aside">{{ group.list.length }} 个专题 · {{ group.count }} 篇</span>
        </div>
        <p class="topic-group__desc">{{ group.desc }}</p>

        <ol v-if="group.list.length" class="list">
          <li v-for="item in group.list" :key="item.id" class="list__item topic-row">
            <RouterLink class="list__link" :to="`/topics/${item.id}`">
              <span class="list__num" aria-hidden="true">{{ item.num }}</span>
              <span class="list__body">
                <span class="list__title">{{ item.label }}</span>
                <span class="list__desc">{{ item.entry || item.desc }}</span>
              </span>
              <span class="list__meta">{{ item.count }} 篇</span>
            </RouterLink>
          </li>
        </ol>
        <p v-else class="topic-group__empty">这一组还在整理。</p>
      </section>

      <section class="section topics-note" aria-labelledby="note-title">
        <div class="section-head">
          <h2 id="note-title" class="section-head__title">怎么找</h2>
          <span class="section-head__aside">按组索引 · 跨组互链</span>
        </div>
        <p class="topics-note__text">
          四组各自独立收录：组内按阅读顺序编号，不重复建目录；跨组的知识靠文章底部的「关联知识」跳转，
          看到相关主题时顺着链接读过去即可。
        </p>
      </section>
    </div>
  </div>
</template>