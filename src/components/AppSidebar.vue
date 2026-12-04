<script setup>
/**
 * 同一份站点目录：桌面常驻，窄屏作为抽屉。文章目录另由 TocPanel 负责。
 */
import { useRoute } from 'vue-router'
import { isLinkActive, useNavGroups } from '../composables/useNavGroups'

defineProps({ open: { type: Boolean, default: false } })
const emit = defineEmits(['close'])

const route = useRoute()
const { sidebarSections, sidebarFooter } = useNavGroups()
</script>

<template>
  <aside id="site-sidebar" class="mobile-menu" :class="{ open }" :role="open ? 'dialog' : undefined" :aria-modal="open ? 'true' : undefined" aria-labelledby="site-sidebar-title">
    <nav class="desktop-directory" aria-label="分类导航">
      <details v-for="group in sidebarSections" :key="group.id" class="directory-group">
        <summary>{{ group.label }}<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" aria-hidden="true"><path d="m6 8 4 4 4-4" /></svg></summary>
        <div class="directory-panel">
          <RouterLink v-for="link in group.links" :key="link.id" :to="link.to" :class="{ 'is-active': isLinkActive(link, route.path) }" :aria-current="isLinkActive(link, route.path) ? 'location' : undefined" @click="$event.currentTarget.closest('details').removeAttribute('open')">
            <span v-if="link.color" class="dot" :style="{ background: link.color }" aria-hidden="true"></span>
            <span>{{ link.label }}</span><span v-if="link.count" class="count">{{ link.count }}</span>
          </RouterLink>
        </div>
      </details>
      <RouterLink v-for="link in sidebarFooter" :key="link.id" :to="link.to" class="directory-shortcut">{{ link.label }}</RouterLink>
    </nav>
    <div class="mobile-menu__head">
      <span id="site-sidebar-title" class="mobile-menu__title">站点目录</span>
      <button class="icon-btn sidebar-close" type="button" aria-label="关闭导航菜单" @click="emit('close')">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
          <path d="m6 6 12 12M18 6 6 18" stroke-linecap="round" />
        </svg>
      </button>
    </div>

    <nav class="mobile-menu__body">
      <section v-for="group in sidebarSections" :key="group.id" class="mobile-menu__group">
        <p class="mobile-menu__label">
          <span>{{ group.label }}</span>
          <span v-if="group.count">{{ group.count }}</span>
        </p>
        <RouterLink
          v-for="link in group.links"
          :key="link.id"
          class="mobile-menu__link"
          :class="{ 'is-active': isLinkActive(link, route.path) }"
          :to="link.to"
          :aria-current="isLinkActive(link, route.path) ? (route.path === link.to ? 'page' : 'location') : undefined"
          @click="emit('close', route.path !== link.to)"
        >
          <span v-if="link.color" class="dot" :style="{ background: link.color }" aria-hidden="true"></span>
          <span>{{ link.label }}</span>
          <span v-if="link.count" class="count">{{ link.count }}</span>
        </RouterLink>
      </section>
    </nav>

    <div class="mobile-menu__foot">
      <RouterLink
        v-for="link in sidebarFooter"
        :key="link.id"
        :to="link.to"
        @click="emit('close', route.path !== link.to)"
      >
        {{ link.label }}
      </RouterLink>
    </div>
  </aside>
</template>