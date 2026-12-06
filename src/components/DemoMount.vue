<template>
  <div class="demo-mount">
    <component :is="CurrentDemo" v-if="CurrentDemo" />
    <div v-else class="demo-loading">正在加载演示...</div>
  </div>
</template>

<script lang="ts" setup>
import { getCurrentInstance, markRaw, onMounted, shallowRef } from 'vue'
import type { Component } from 'vue'
import Loading from './Loading.vue'

const props = defineProps<{
  componentPath: string
}>()

// 每个 demo 是独立的 Vue island，没有统一的 createApp 入口。
// 在这里拿到当前 app 上下文注册全局组件，之后任意 demo 都能直接用 <Loading />。
getCurrentInstance()?.appContext.app.component('Loading', Loading)

const loaders = import.meta.glob('../blog/**/*.vue') as Record<
  string,
  () => Promise<{ default: Component }>
>

const CurrentDemo = shallowRef<Component | null>(null)

onMounted(async () => {
  const loadDemo = loaders[props.componentPath]

  if (!loadDemo) {
    return
  }

  const module = await loadDemo()
  CurrentDemo.value = markRaw(module.default)
})
</script>

<style scoped>
.demo-mount {
  height: 100%;
  min-height: 0;
  min-width: 0;
}

.demo-loading {
  display: grid;
  min-height: 180px;
  place-items: center;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--surface-raised);
  color: var(--muted-soft);
  font-size: 14px;
}
</style>
