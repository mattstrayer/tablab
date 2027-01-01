import { onBeforeUnmount, onMounted, ref, type Ref } from 'vue';

/**
 * A phone held upright: the notation becomes one scrolling line, the kit goes under it and the
 * controls grow. Short windows use their own arrangement, regardless of orientation.
 */
export const PHONE_QUERY = '(orientation: portrait) and (max-width: 640px) and (min-height: 521px)';

/**
 * A window too short for wrapped notation: its title block alone would fill the notation box, so
 * the notation is one line here too. The same height is in style.css, where the kit moves beside the music.
 */
export const SHORT_QUERY = '(max-height: 520px)';

/** Short windows put the secondary controls in the More sheet. */
export const FOLD_QUERY = SHORT_QUERY;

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
export const useCompactShortWindow = (): Ref<boolean> => useMatch('(max-height: 520px) and (max-width: 560px)');
