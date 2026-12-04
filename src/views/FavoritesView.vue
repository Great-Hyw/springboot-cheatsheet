<script setup>
import { computed, ref } from 'vue'
import { getAnnotation, getKnowledge, knowledgeCategory } from '../data'
import { useFavorites } from '../composables/useFavorites'

const { favAnnotations, favKnowledge, toggleFav } = useFavorites()
const tab = ref('annotation')

const anns = computed(() => favAnnotations.value.map((id) => getAnnotation(id)).filter(Boolean))
const kns = computed(() => favKnowledge.value.map((id) => getKnowledge(id)).filter(Boolean))
const total = computed(() => anns.value.length + kns.value.length)
const list = computed(() => (tab.value === 'annotation' ? anns.value : kns.value))
</script>

<template>
  <div class="page">
    <div class="wrap">
      <header class="page-head">
        <p class="eyebrow">Favorites / 收藏</p>
        <h1 class="page-title">留着以后再看。</h1>
        <p class="deck">收藏只存在当前浏览器的 localStorage 里，不上传服务器。换设备或清缓存会丢失。</p>
        <p class="page-meta mono">{{ total }} 条收藏</p>
      </header>

      <template v-if="total">
        <nav class="chip-row" role="tablist" aria-label="收藏类型">
          <button class="chip" :class="{ 'is-active': tab === 'annotation' }" type="button" role="tab" :aria-selected="tab === 'annotation'" @click="tab = 'annotation'">
            注解 <span class="mono">{{ anns.length }}</span>
          </button>
          <button class="chip" :class="{ 'is-active': tab === 'knowledge' }" type="button" role="tab" :aria-selected="tab === 'knowledge'" @click="tab = 'knowledge'">
            知识 <span class="mono">{{ kns.length }}</span>
          </button>
        </nav>

        <template v-if="tab === 'annotation'">
          <ol v-if="anns.length" class="list list--index">
            <li v-for="(a, i) in anns" :key="a.id" class="list__item fav-row">
              <RouterLink class="list__link" :to="`/annotations/${a.id}`">
                <span class="list__num mono">{{ String(i + 1).padStart(2, '0') }}</span>
                <span class="list__body">
                  <span class="list__title">{{ a.name }}</span>
                  <span class="list__desc">{{ a.tagline }}</span>
                </span>
                <span class="list__arrow" aria-hidden="true">→</span>
              </RouterLink>
              <button class="fav-remove" type="button" aria-label="移除收藏" @click="toggleFav('annotation', a.id)">移除</button>
            </li>
          </ol>
          <div v-else class="empty">
            <h2>还没有收藏注解</h2>
            <p>在注解详情页点右上角「收藏」即可。</p>
            <RouterLink class="btn btn--primary" to="/annotations">去逛逛注解</RouterLink>
          </div>
        </template>

        <template v-else>
          <ol v-if="kns.length" class="list list--index">
            <li v-for="(k, i) in kns" :key="k.id" class="list__item fav-row">
              <RouterLink class="list__link" :to="`/knowledge/${k.id}`">
                <span class="list__num mono">{{ String(i + 1).padStart(2, '0') }}</span>
                <span class="list__body">
                  <span class="list__title">{{ k.title }}</span>
                  <span class="list__desc">{{ k.summary }}</span>
                  <span class="list__meta mono">{{ knowledgeCategory(k.category).label }} · {{ k.readingMinutes }} 分钟 · {{ k.level }}</span>
                </span>
                <span class="list__arrow" aria-hidden="true">→</span>
              </RouterLink>
              <button class="fav-remove" type="button" aria-label="移除收藏" @click="toggleFav('knowledge', k.id)">移除</button>
            </li>
          </ol>
          <div v-else class="empty">
            <h2>还没有收藏文章</h2>
            <p>在知识文章页点右上角「收藏」即可。</p>
            <RouterLink class="btn btn--primary" to="/knowledge">去读知识库</RouterLink>
          </div>
        </template>
      </template>

      <div v-else class="empty">
        <p class="mono">EMPTY</p>
        <h2>收藏夹是空的</h2>
        <p>在任意注解详情页或知识文章页点「收藏」，之后就能从这里快速找到。</p>
        <div class="empty__actions">
          <RouterLink class="btn btn--primary" to="/annotations">去逛逛注解</RouterLink>
          <RouterLink class="btn btn--ghost" to="/knowledge">去读知识库</RouterLink>
        </div>
      </div>
    </div>
  </div>
</template>