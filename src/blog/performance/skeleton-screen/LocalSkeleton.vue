<script setup lang="ts">
import SkeletonItem from './SkeletonItem.vue'
import type { Article } from './mock'

defineProps<{
  articles: Article[]
  loading: boolean
}>()
</script>

<template>
  <div class="article-grid">
    <article
      v-for="article in articles"
      :key="article.title"
      class="article-card local-skeleton"
      :aria-busy="loading"
    >
      <div class="card-layout">
        <div class="cover-slot">
          <SkeletonItem v-if="loading" height="100%" />
          <img v-else :src="article.coverUrl" alt="" />
        </div>
        <div class="copy">
          <div class="title-slot">
            <SkeletonItem v-if="loading" width="75%" />
            <h3 v-else class="title">{{ article.title }}</h3>
          </div>
          <div class="summary-slot">
            <template v-if="loading">
              <SkeletonItem height="12px" />
              <SkeletonItem width="80%" height="12px" />
            </template>
            <p v-else class="summary">{{ article.summary }}</p>
          </div>
          <div class="author-slot">
            <SkeletonItem v-if="loading" class="avatar" />
            <img v-else class="avatar" :src="article.avatarUrl" alt="" width="40" height="40" />
            <SkeletonItem v-if="loading" width="96px" />
            <span v-else class="author-name">{{ article.author }}</span>
          </div>
        </div>
      </div>
      <span class="load-status" role="status">{{ loading ? '文章加载中' : '' }}</span>
    </article>
  </div>
</template>

<style scoped>
.article-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 20px;
  margin-bottom: 40px;
}

.article-card {
  --title-height: 56px;
  --summary-height: 48px;
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  padding: 24px;
  border: 1px solid #e5e7eb;
  border-radius: 12px;
  background: #fff;
}

.card-layout {
  display: grid;
  gap: 16px;
}

.copy {
  display: grid;
  gap: 12px;
  min-width: 0;
}

.cover-slot {
  position: relative;
  aspect-ratio: 16 / 9;
  overflow: hidden;
  border-radius: 8px;
}

.cover-slot img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.title-slot {
  height: var(--title-height);
  display: grid;
  align-items: center;
}

.summary-slot {
  height: var(--summary-height);
  display: grid;
  grid-template-rows: repeat(2, 24px);
  align-items: center;
}

.title,
.summary {
  margin: 0;
  overflow: hidden;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.title {
  height: var(--title-height);
  font-size: 20px;
  line-height: 28px;
}

.summary {
  height: var(--summary-height);
  font-size: 16px;
  line-height: 24px;
  color: #64748b;
}

.author-slot {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 40px;
  min-width: 0;
}

.avatar {
  display: block;
  flex-shrink: 0;
  width: 40px;
  height: 40px;
  border-radius: 50%;
  object-fit: cover;
  background: #e9edf2;
}

.author-name {
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  color: #334155;
  font-size: 14px;
}

.summary-slot > .summary {
  grid-row: 1 / -1;
}

.load-status {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
  border: 0;
}

.local-skeleton :deep(.skeleton-item::after) {
  animation: local-shimmer 1.6s ease-in-out infinite;
}

@keyframes local-shimmer {
  from {
    transform: translateX(-100%);
  }
  to {
    transform: translateX(100%);
  }
}

@media (prefers-reduced-motion: reduce) {
  .local-skeleton :deep(.skeleton-item::after) {
    animation: none;
  }
}

@media (max-width: 640px) {
  .article-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
