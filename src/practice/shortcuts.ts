export type ShortcutAction = 'playPause' | 'previousBar' | 'nextBar' | 'toggleLoop' | 'slower' | 'faster';

export interface ShortcutEvent {
  key: string;
  repeat: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  target: { tagName?: string; type?: string; isContentEditable?: boolean } | null;
}

const ARROWS = new Set(['ArrowLeft', 'ArrowRight']);

/**
 * What a key press means for the player, or null when the page should leave it alone: browser
 * shortcuts (Ctrl, Command and Alt combinations, such as zoom on Ctrl and plus), and keys the
 * focused control already uses.
 */
export function shortcutFor(event: ShortcutEvent): ShortcutAction | null {
  if (event.ctrlKey || event.metaKey || event.altKey) return null;
  const tag = event.target?.tagName?.toUpperCase();
  const inputType = event.target?.type?.toLowerCase();

  // Fields that take typed or chosen values keep every key; a slider keeps only the arrows.
  if (event.target?.isContentEditable || tag === 'SELECT' || tag === 'TEXTAREA') return null;
  if (tag === 'INPUT' && inputType !== 'range' && inputType !== 'checkbox' && inputType !== 'button') return null;
  if (tag === 'INPUT' && inputType === 'range' && ARROWS.has(event.key)) return null;
  // Space presses a focused button, link, checkbox or disclosure, so it stays theirs.
  const pressesFocused = tag === 'BUTTON' || tag === 'A' || tag === 'SUMMARY' || (tag === 'INPUT' && inputType !== 'range');

  switch (event.key) {
    case ' ':
      return event.repeat || pressesFocused ? null : 'playPause';
    case 'ArrowLeft':
      return 'previousBar';
    case 'ArrowRight':
      return 'nextBar';
    case 'l':
    case 'L':
      return event.repeat ? null : 'toggleLoop';
    case '-':
    case '_':
      return 'slower';
    case '+':
    case '=':
      return 'faster';
    default:
      return null;
  }
}
