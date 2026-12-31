import { describe, expect, it } from 'vitest';
import { shortcutFor, type ShortcutEvent } from '../../src/practice/shortcuts';

function press(key: string, over: Partial<ShortcutEvent> = {}): ShortcutEvent {
  return { key, repeat: false, ctrlKey: false, metaKey: false, altKey: false, target: { tagName: 'BODY' }, ...over };
}

// Task goal (4): Space plays and pauses, the arrow keys move by bar, L toggles the loop, minus and plus change speed.
describe('desktop shortcuts on the page', () => {
  it('maps each shortcut the page promises', () => {
    expect(shortcutFor(press(' '))).toBe('playPause');
    expect(shortcutFor(press('ArrowLeft'))).toBe('previousBar');
    expect(shortcutFor(press('ArrowRight'))).toBe('nextBar');
    expect(shortcutFor(press('l'))).toBe('toggleLoop');
    expect(shortcutFor(press('L'))).toBe('toggleLoop');
    expect(shortcutFor(press('-'))).toBe('slower');
    expect(shortcutFor(press('+'))).toBe('faster');
  });

  it('takes the unshifted plus key too, as on a US keyboard', () => {
    expect(shortcutFor(press('='))).toBe('faster');
  });

  it('ignores other keys', () => {
    expect(shortcutFor(press('a'))).toBeNull();
    expect(shortcutFor(press('Enter'))).toBeNull();
    expect(shortcutFor(press('ArrowUp'))).toBeNull();
  });

  it('does not toggle again while a key is held down', () => {
    expect(shortcutFor(press(' ', { repeat: true }))).toBeNull();
    expect(shortcutFor(press('l', { repeat: true }))).toBeNull();
    expect(shortcutFor(press('ArrowRight', { repeat: true }))).toBe('nextBar');
  });

  it('leaves browser shortcuts alone, such as zoom on Ctrl and plus', () => {
    expect(shortcutFor(press('+', { ctrlKey: true }))).toBeNull();
    expect(shortcutFor(press('-', { metaKey: true }))).toBeNull();
    expect(shortcutFor(press('ArrowLeft', { altKey: true }))).toBeNull();
  });
});

// Task goal (6): every control stays usable from the keyboard, so a shortcut must not take a key the focused control needs.
describe('shortcuts while a control has focus', () => {
  it('leaves Space to a focused button', () => {
    expect(shortcutFor(press(' ', { target: { tagName: 'BUTTON' } }))).toBeNull();
    expect(shortcutFor(press('ArrowRight', { target: { tagName: 'BUTTON' } }))).toBe('nextBar');
  });

  it('leaves every key to a select, a number field and a text field', () => {
    for (const target of [{ tagName: 'SELECT' }, { tagName: 'INPUT', type: 'number' }, { tagName: 'INPUT', type: 'text' }]) {
      for (const key of [' ', 'ArrowLeft', 'l', '-', '+']) expect(shortcutFor(press(key, { target }))).toBeNull();
    }
  });

  it('leaves the arrow keys to a slider but still plays on Space, so a dragged slider does not trap the keyboard', () => {
    const slider = { tagName: 'INPUT', type: 'range' };
    expect(shortcutFor(press('ArrowLeft', { target: slider }))).toBeNull();
    expect(shortcutFor(press('ArrowRight', { target: slider }))).toBeNull();
    expect(shortcutFor(press(' ', { target: slider }))).toBe('playPause');
    expect(shortcutFor(press('l', { target: slider }))).toBe('toggleLoop');
  });

  it('leaves Space to a focused checkbox', () => {
    expect(shortcutFor(press(' ', { target: { tagName: 'INPUT', type: 'checkbox' } }))).toBeNull();
  });
});
