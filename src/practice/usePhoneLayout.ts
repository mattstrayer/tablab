import { onBeforeUnmount, onMounted, ref, type Ref } from 'vue';

/**
 * A phone held upright: the notation becomes one scrolling line, the kit goes under it and the
 * controls grow. Held sideways, or on a wider window, the desktop arrangement is used.
 */
export const PHONE_QUERY = '(orientation: portrait) and (max-width: 640px)';

export function usePhoneLayout(): Ref<boolean> {
  const query = typeof window.matchMedia === 'function' ? window.matchMedia(PHONE_QUERY) : null;
  const phone = ref(query?.matches ?? false);
  const update = (event: MediaQueryListEvent) => (phone.value = event.matches);
  onMounted(() => query?.addEventListener('change', update));
  onBeforeUnmount(() => query?.removeEventListener('change', update));
  return phone;
}
