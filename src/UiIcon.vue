<script setup lang="ts">
// The few drawn signs the controls carry beside their words. Each is decoration: the control's name is its text.
defineProps<{ name: 'play' | 'pause' | 'open' | 'close' | 'back' | 'previous' | 'next' }>();
</script>

<template>
  <svg class="icon" viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" focusable="false">
    <path v-if="name === 'play'" d="M6 3.8v12.4a.8.8 0 0 0 1.2.7l10-6.2a.8.8 0 0 0 0-1.4l-10-6.2A.8.8 0 0 0 6 3.8z" fill="currentColor" />
    <path v-else-if="name === 'pause'" d="M5 3.5h3.4v13H5zM11.6 3.5H15v13h-3.4z" fill="currentColor" />
    <path
      v-else-if="name === 'open'"
      d="M2.5 15.5v-10a1 1 0 0 1 1-1h3.6l1.8 2h6.6a1 1 0 0 1 1 1v1.5M2.5 15.5l2-6h13.2l-2 6z"
      fill="none"
      stroke="currentColor"
      stroke-width="1.6"
      stroke-linejoin="round"
    />
    <path v-else-if="name === 'previous'" d="M4.6 4v12M16 4.6v10.8a.7.7 0 0 1-1.1.6L7.4 10.6a.7.7 0 0 1 0-1.2L14.9 4a.7.7 0 0 1 1.1.6z" fill="currentColor" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
    <path v-else-if="name === 'next'" d="M15.4 4v12M4 4.6v10.8a.7.7 0 0 0 1.1.6l7.5-5.4a.7.7 0 0 0 0-1.2L5.1 4A.7.7 0 0 0 4 4.6z" fill="currentColor" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
    <path v-else-if="name === 'close'" d="M5 5l10 10M15 5L5 15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
    <path v-else d="M12 4.5L6.5 10l5.5 5.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
  </svg>
</template>
