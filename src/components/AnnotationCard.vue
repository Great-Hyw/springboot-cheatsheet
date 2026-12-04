<script setup>
import { computed } from 'vue'
import { annotationCategory } from '../data'

const props = defineProps({
  item: { type: Object, required: true },
  // 列表内编号（如「03」），由列表页传入；不传时保留占位列保证网格对齐。
  num: { type: [String, Number], default: '' },
})

const category = computed(() => annotationCategory(props.item.category))
</script>

<template>
  <RouterLink class="ann-card list__link" :to="`/annotations/${item.id}`">
    <span class="list__num" aria-hidden="true">{{ num }}</span>
    <span class="list__body">
      <span class="list__title">{{ item.name }}</span>
      <span class="list__desc">{{ item.tagline }}</span>
      <span class="ann-card__foot">
        <code v-if="item.package">{{ item.package }}</code>
        <span v-if="item.subcategory">{{ item.subcategory }}</span>
        <span v-for="tag in (item.tags || []).slice(0, 2)" :key="tag">{{ tag }}</span>
      </span>
    </span>
    <span class="list__meta ann-card__meta">
      <span class="ann-card__cat">
        <i class="dot" aria-hidden="true"></i>
        {{ category.short }}
      </span>
      <span class="tag">{{ item.level }}</span>
    </span>
  </RouterLink>
</template>