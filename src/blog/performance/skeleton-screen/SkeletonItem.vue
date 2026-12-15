<script setup lang="ts">
defineProps<{
  width?: string
  height?: string
  radius?: string
}>()
</script>

<template>
  <span
    class="skeleton-item"
    aria-hidden="true"
    :style="{ width, height, borderRadius: radius }"
  />
</template>

<style scoped>
:where(.skeleton-item) {
  width: 100%;
  height: 16px;
  border-radius: 4px;
}

.skeleton-item {
  position: relative;
  display: block;
  flex-shrink: 0;
  overflow: hidden;
  background: var(--skeleton-base, #e9edf2);
}

.skeleton-item::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(
    90deg,
    transparent,
    var(--skeleton-highlight, rgb(255 255 255 / 65%)),
    transparent
  );
  transform: translateX(-100%);
  pointer-events: none;
}
</style>
