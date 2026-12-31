import { onBeforeUnmount, onMounted } from 'vue';
import { shortcutFor, type ShortcutAction, type ShortcutEvent } from './shortcuts';

export function useShortcuts(actions: Record<ShortcutAction, () => void>): void {
  function onKeyDown(event: KeyboardEvent): void {
    if (event.defaultPrevented) return;
    const action = shortcutFor({
      key: event.key,
      repeat: event.repeat,
      ctrlKey: event.ctrlKey,
      metaKey: event.metaKey,
      altKey: event.altKey,
      target: event.target as ShortcutEvent['target'],
    });
    if (!action) return;
    event.preventDefault();
    actions[action]();
  }
  onMounted(() => window.addEventListener('keydown', onKeyDown));
  onBeforeUnmount(() => window.removeEventListener('keydown', onKeyDown));
}
