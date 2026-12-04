<script setup>
/** 站点顶栏仅负责品牌、搜索、收藏与主题；导航统一在左侧目录 / 移动抽屉。 */
import { useFavorites } from '../composables/useFavorites'
import { useSearch } from '../composables/useSearch'
import { useTheme } from '../composables/useTheme'

defineProps({ sidebarOpen: { type: Boolean, default: false } })
defineEmits(['toggle-sidebar'])

const { total: favoriteTotal } = useFavorites()
const { openSearch } = useSearch()
const { isDark, label: themeLabel, toggleTheme } = useTheme()
</script>

<template>
  <header class="site-header">
    <div class="header-inner">
      <button
        class="icon-btn menu-btn"
        type="button"
        aria-label="打开导航菜单"
        aria-controls="site-sidebar"
        :aria-expanded="sidebarOpen"
        @click="$emit('toggle-sidebar')"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
          <path d="M4 6h16M4 12h16M4 18h16" stroke-linecap="round" />
        </svg>
      </button>

      <RouterLink to="/" class="brand" aria-label="SpringBoot 速查首页">
        <span class="brand__mark" aria-hidden="true">SB</span>
        <span class="brand__text">
          <strong class="brand__title" data-text="SpringBoot 速查">SpringBoot 速查</strong>
          <small class="brand__sub">注解 · 知识 · 专题 · SQL · 命令</small>
        </span>
        <span class="brand__badge" aria-hidden="true">3.5</span>
      </RouterLink>

      <div class="header-actions">
        <button class="search-trigger" type="button" aria-label="打开搜索" title="搜索（⌘K / /）" @click="openSearch">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" stroke-linecap="round" />
          </svg>
          <span class="search-trigger__label">搜索</span>
          <kbd class="kbd">⌘K</kbd>
        </button>

        <RouterLink
          to="/favorites"
          class="icon-link"
          :aria-label="`我的收藏（${favoriteTotal} 条）`"
          :title="`我的收藏（${favoriteTotal} 条）`"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
            <path d="M6.5 3h11a1 1 0 0 1 1 1v17l-6.5-4-6.5 4V4a1 1 0 0 1 1-1Z" stroke-linejoin="round" />
          </svg>
          <span v-if="favoriteTotal" class="fav-badge">{{ favoriteTotal }}</span>
        </RouterLink>

        <button class="icon-btn" type="button" :aria-label="themeLabel" :title="themeLabel" @click="toggleTheme">
          <svg v-if="isDark" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
            <circle cx="12" cy="12" r="4.5" />
            <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4-1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" stroke-linecap="round" />
          </svg>
          <svg v-else viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
            <path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11Z" stroke-linejoin="round" />
          </svg>
        </button>
      </div>
    </div>
  </header>
</template>
