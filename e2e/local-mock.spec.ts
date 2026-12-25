import { expect, test } from '@playwright/test';

test('a real sample file runs through the local mock backend', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Try a sample notice' }).click();
  await expect(page.getByRole('heading', { name: 'Your summary' })).toBeVisible();
  await expect(page.getByText('Mock mode')).toBeVisible();
  await page.screenshot({ path: 'test-results/sample-result.png', fullPage: true });

  await page.getByLabel('Fictional sample notice').selectOption({ label: 'Notice in Spanish (shows the English-only message)' });
  await page.getByRole('button', { name: 'Try a sample notice' }).click();
  await expect(page.getByText('No readable notice was found. This demo supports English notices only.')).toBeVisible();
});
