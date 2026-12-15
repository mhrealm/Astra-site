<script setup lang="ts">
import Skeleton from './Skeleton.vue'
import SkeletonItem from './SkeletonItem.vue'
import type { Article } from './mock'

defineProps<{
  articles: Article[]
  loading: boolean
}>()
</script>

<template>
  <div class="article-grid">
    <article v-for="article in articles" :key="article.title" class="article-card">
      <Skeleton :loading="loading" label="文章加载中">
        <template #skeleton>
          <div class="card-layout">
            <div class="cover-slot">
              <SkeletonItem height="100%" />
            </div>
            <div class="copy">
              <div class="title-slot">
                <SkeletonItem width="75%" />
              </div>
              <div class="summary-slot">
                <SkeletonItem height="12px" />
                <SkeletonItem width="80%" height="12px" />
              </div>
              <div class="author-slot">
                <SkeletonItem class="avatar" />
                <SkeletonItem width="96px" />
              </div>
            </div>
          </div>
        </template>
        <template #default>
          <div class="card-layout">
            <div class="cover-slot">
              <img :src="article.coverUrl" alt="" />
            </div>
            <div class="copy">
              <h3 class="title">{{ article.title }}</h3>
              <p class="summary">{{ article.summary }}</p>
              <div class="author-slot">
                <img class="avatar" :src="article.avatarUrl" alt="" width="40" height="40" />
                <span class="author-name">{{ article.author }}</span>
              </div>
            </div>
          </div>
        </template>
      </Skeleton>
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

@media (max-width: 640px) {
  .article-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
