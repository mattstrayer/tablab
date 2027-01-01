import { onBeforeUnmount, onMounted, ref, type Ref } from 'vue';

/**
 * A phone held upright: the notation becomes one scrolling line, the kit goes under it and the
 * controls grow. Held sideways, or on a wider window, the desktop arrangement is used.
 */
export const PHONE_QUERY = '(orientation: portrait) and (max-width: 640px)';

/**
 * A window too short for wrapped notation: its title block alone would fill the notation box, so
 * the notation is one line here too. The same height is in style.css, where the kit and bars shrink.
 */
export const SHORT_QUERY = '(max-height: 520px)';

/**
 * A short window too narrow for the desktop transport's two rows, such as a small phone held sideways: the
 * controls past the first row go in the More sheet, as on an upright phone, with the kit sound and About from
 * the top bar. The two rows need 825px in the system fonts of iOS and macOS, so 840px leaves a little over.
 */
export const FOLD_QUERY = '(max-height: 520px) and (max-width: 840px)';

function useMatch(queryText: string): Ref<boolean> {
  const query = typeof window.matchMedia === 'function' ? window.matchMedia(queryText) : null;
  const matches = ref(query?.matches ?? false);
  const update = (event: MediaQueryListEvent) => (matches.value = event.matches);
  onMounted(() => query?.addEventListener('change', update));
  onBeforeUnmount(() => query?.removeEventListener('change', update));
  return matches;
}

export const usePhoneLayout = (): Ref<boolean> => useMatch(PHONE_QUERY);
export const useShortWindow = (): Ref<boolean> => useMatch(SHORT_QUERY);
export const useFoldWindow = (): Ref<boolean> => useMatch(FOLD_QUERY);
