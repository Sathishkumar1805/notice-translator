import { expect, test } from '@playwright/test';

const result = {
  summary: {
    what_it_says: 'Your water bill is late.', what_you_must_do: ['Pay the bill.'],
    deadline: 'Pay by March 5, 2027.', amounts: ['$184.50 owed'], agency_contact: '555-010-0142',
  },
  found: [{ kind: 'amount', value: '45.00', raw: '$45.00' }],
  missing: [{ kind: 'amount', value: '45.00', raw: '$45.00' }],
  grades: { original: 14.2, rewrite: 3.1 },
  originalText: 'MAPLE HARBOR WATER OFFICE (FICTIONAL)',
};

test('sample notice flow with a mocked backend', async ({ page }) => {
  await page.route('**/mock-api/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/mock-api/jobs') return route.fulfill({ status: 201, json: { jobId: 'e2e', upload: { url: '/mock-api/upload/e2e', fields: {} } } });
    if (path === '/mock-api/jobs/e2e') return route.fulfill({ json: { status: 'SUCCEEDED', result } });
    if (path === '/mock-api/jobs/e2e/try')
      return route.fulfill({ json: { before: 'Pay the bill.', after: 'Do not pay the bill.', code: [], reading: ['Do not pay the bill'], readingRan: true } });
    return route.fulfill({ json: {} });
  });
  await page.goto('/');
  // Keyboard only: reach the sample button and press Enter.
  const button = page.getByRole('button', { name: 'Try a sample notice' });
  await expect(button).toBeEnabled();
  await button.focus();
  await page.keyboard.press('Enter');

  await expect(page.getByRole('heading', { name: 'Your summary' })).toBeFocused();
  await expect(page.getByText('Missing from summary')).toBeVisible();
  await expect(page.getByText('not legal or benefits advice')).toBeVisible();

  await page.getByRole('button', { name: 'Plant it' }).click();
  await expect(page.getByText('Caught.')).toBeVisible();

  await page.setViewportSize({ width: 360, height: 800 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});
