import type { Page } from '@playwright/test';

/**
 * Opens the Mix panel that holds the drum mute and the two volumes where the transport bar holds every control.
 * Where the bar is folded there is no Mix button, and the More sheet shows the controls itself.
 */
export async function openMix(page: Page): Promise<void> {
  const button = page.getByTestId('mix');
  if ((await button.isVisible()) && (await button.getAttribute('aria-expanded')) === 'false') await button.click();
}
