<template>
  <main class="demo-shell" :class="{ 'no-shimmer': !animated }">
    <header class="demo-header">
      <div>
        <p>Performance / Skeleton</p>
        <h1>通用骨架屏</h1>
      </div>
      <div class="demo-actions">
        <button type="button" class="btn-ghost" @click="animated = !animated">
          扫光{{ animated ? '开' : '关' }}
        </button>
        <button type="button" class="btn-primary" :disabled="loading" @click="reload">
          {{ loading ? '加载中…' : '重新加载' }}
        </button>
      </div>
    </header>

    <div class="mode-switch-wrap">
      <div class="mode-switch" role="tablist" aria-label="切换写法">
        <button
          type="button"
          role="tab"
          :aria-selected="mode === 'whole'"
          :class="{ active: mode === 'whole' }"
          @click="switchMode('whole')"
        >
          整张卡片切换
        </button>
        <button
          type="button"
          role="tab"
          :aria-selected="mode === 'local'"
          :class="{ active: mode === 'local' }"
          @click="switchMode('local')"
        >
          区域内部切换
        </button>
      </div>
    </div>

    <p class="demo-hint">
      {{
        mode === 'whole'
          ? 'Skeleton 用插槽切换整张卡片，骨架与真实内容各写一份。'
          : '保留外层容器，只切换内部的灰块与真实内容，布局只写一份。'
      }}
    </p>

    <WholeSkeleton v-if="mode === 'whole'" :articles="articles" :loading="loading" />
    <LocalSkeleton v-else :articles="articles" :loading="loading" />
  </main>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import WholeSkeleton from './WholeSkeleton.vue'
import LocalSkeleton from './LocalSkeleton.vue'
import { demoArticles } from './mock'

type Mode = 'whole' | 'local'

const mode = ref<Mode>('whole')
const loading = ref(true)
const animated = ref(true)
const articles = demoArticles
let timer: number | null = null

function startLoading() {
  loading.value = true
  if (timer !== null) window.clearTimeout(timer)
  timer = window.setTimeout(() => {
    loading.value = false
    timer = null
  }, 1800)
}

function reload() {
  startLoading()
}

function switchMode(next: Mode) {
  if (mode.value === next) return
  mode.value = next
  startLoading()
}

onMounted(startLoading)

onBeforeUnmount(() => {
  if (timer !== null) window.clearTimeout(timer)
})
</script>

<style scoped>
.demo-shell {
  --skeleton-base: #e9edf2;
  --skeleton-highlight: rgb(255 255 255 / 65%);
  padding: 28px;
  color: #172033;
  background: #f8fafc;
}

.demo-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  max-width: 1100px;
  margin: 0 auto 20px;
}

.demo-header p,
.demo-header h1 {
  margin: 0;
}

.demo-header p {
  color: #64748b;
  font-size: 13px;
}

.demo-header h1 {
  margin-top: 6px;
  font-size: 24px;
}

.demo-actions {
  display: flex;
  gap: 10px;
}

.demo-actions button {
  border-radius: 6px;
  padding: 9px 14px;
  font-size: 14px;
  cursor: pointer;
  transition: opacity 0.2s;
}

.demo-actions button:disabled {
  cursor: not-allowed;
  opacity: 0.6;
}

.btn-ghost {
  border: 1px solid #cbd5e1;
  background: #fff;
  color: #334155;
}

.btn-primary {
  border: 0;
  background: #2563eb;
  color: #fff;
}

.mode-switch-wrap {
  display: flex;
  max-width: 1100px;
  margin: 0 auto;
}

.mode-switch {
  display: inline-flex;
  gap: 4px;
  padding: 4px;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  background: #fff;
}

.mode-switch button {
  border: 0;
  border-radius: 7px;
  padding: 8px 16px;
  background: transparent;
  color: #475569;
  font-size: 14px;
  cursor: pointer;
}

.mode-switch button.active {
  background: #eff6ff;
  color: #1d4ed8;
  font-weight: 500;
}

.demo-hint {
  max-width: 1100px;
  margin: 12px auto 20px;
  color: #64748b;
  font-size: 13px;
}

.demo-shell :deep(.article-grid) {
  max-width: 1100px;
  margin-inline: auto;
}

.demo-shell.no-shimmer :deep(.skeleton-item::after) {
  animation: none !important;
}

@media (max-width: 640px) {
  .demo-shell {
    padding: 16px;
  }

  .demo-header {
    align-items: flex-start;
    flex-direction: column;
  }
}
</style>
