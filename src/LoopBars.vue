<script setup lang="ts">
import type { Practice } from './practice/usePractice';

// The first and last bar of the loop. They stand beside the Loop button in the bar, or in the More sheet where
// the bar has no room for them.
defineProps<{ practice: Practice }>();

const numberValue = (event: Event): number => Number((event.target as HTMLInputElement).value);
</script>

<template>
  <div class="group loop-bars" role="group" aria-label="Looped bars">
    <label class="field">
      <span>From bar</span>
      <input
        type="number"
        inputmode="numeric"
        data-testid="loop-from"
        min="1"
        :max="practice.barCount.value"
        :value="practice.loopFrom.value"
        @change="practice.setLoopFrom(numberValue($event))"
      />
    </label>
    <label class="field">
      <span>To bar</span>
      <input
        type="number"
        inputmode="numeric"
        data-testid="loop-to"
        min="1"
        :max="practice.barCount.value"
        :value="practice.loopTo.value"
        @change="practice.setLoopTo(numberValue($event))"
      />
    </label>
  </div>
</template>
