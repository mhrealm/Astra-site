<template>
  <div
    class="ui-loading"
    :class="{ 'ui-loading--full': full }"
    role="status"
    aria-live="polite"
  >
    <span
      class="ui-loading__spinner"
      :style="{ width: `${size}px`, height: `${size}px`, borderTopColor: color }"
      aria-hidden="true"
    ></span>
    <span v-if="text" class="ui-loading__text">{{ text }}</span>
    <slot></slot>
  </div>
</template>

<script setup lang="ts">
withDefaults(
  defineProps<{
    text?: string
    size?: number
    color?: string
    full?: boolean
  }>(),
  {
    text: 'Loading...',
    size: 40,
    color: '#fb7185',
    full: false,
  },
)
</script>

<style scoped>
.ui-loading {
  --ui-loading-fg: #cbd5e1;
  --ui-loading-track: rgb(255 255 255 / 16%);

  color: var(--ui-loading-fg);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 14px;
}

.ui-loading--full {
  position: absolute;
  inset: 0;
  z-index: 1;
  pointer-events: none;
}

.ui-loading__spinner {
  box-sizing: border-box;
  border: 3px solid var(--ui-loading-track);
  border-radius: 50%;
  animation: ui-loading-spin 0.9s linear infinite;
}

.ui-loading__text {
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.16em;
  text-transform: uppercase;
}

@keyframes ui-loading-spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
