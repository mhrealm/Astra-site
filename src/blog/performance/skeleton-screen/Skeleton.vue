<script setup lang="ts">
withDefaults(
  defineProps<{
    loading: boolean
    animated?: boolean
    label?: string
  }>(),
  {
    animated: true,
    label: '内容加载中',
  },
)
</script>

<template>
  <div class="skeleton" :class="{ 'skeleton-animated': animated }">
    <div class="skeleton-region" :aria-busy="loading">
      <div v-if="loading" aria-hidden="true" inert>
        <slot name="skeleton" />
      </div>
      <slot v-else />
    </div>
    <span class="skeleton-status" role="status">{{ loading ? label : '' }}</span>
  </div>
</template>

<style scoped>
.skeleton,
.skeleton-region {
  min-width: 0;
}

.skeleton-status {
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

.skeleton-animated :deep(.skeleton-item::after) {
  animation: skeleton-shimmer 1.6s ease-in-out infinite;
}

@keyframes skeleton-shimmer {
  from {
    transform: translateX(-100%);
  }
  to {
    transform: translateX(100%);
  }
}

@media (prefers-reduced-motion: reduce) {
  .skeleton-animated :deep(.skeleton-item::after) {
    animation: none;
  }
}
</style>
