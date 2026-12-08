import { expect, test } from '@playwright/test';

test('presents local hero art, credits the creator, and enables a real deduction', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  const art = page.locator('.hero-art > img');
  await expect(art).toBeVisible();
  await expect(art).toHaveJSProperty('complete', true);
  expect(await art.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(1000);
  await expect(page.locator('canvas')).toHaveCount(0);
  const credits = page.getByRole('link', { name: /Made by Alok Yadav.*GitHub profile/ });
  expect(await credits.count()).toBe(2);
  for (const credit of await credits.all()) {
    await expect(credit).toHaveAttribute('href', 'https://github.com/Alok-Yadav25');
    await expect(credit).toHaveAttribute('rel', 'noopener noreferrer');
  }
  const julian = page.getByRole('button', { name: /Julian Knox/ });
  await expect(julian).toBeDisabled();
  await page.getByRole('button', { name: 'Inspect Clock Mechanism', exact: true }).click();
  await expect(julian).toBeEnabled();
  await julian.click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Contradiction Exposed:' }),
  ).toBeVisible();
  await page.getByRole('tab', { name: 'Julian Knox' }).click();
  await expect(page.getByRole('tabpanel')).toContainText('Julian Knox');
  await page.getByRole('tab', { name: 'Julian Knox' }).press('ArrowRight');
  await expect(page.getByRole('tab', { name: 'Elena Rostova' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
  ).toBeLessThanOrEqual(2);
  expect(errors).toEqual([]);
});

test('opens timed mode from the landing page and supports mobile navigation', async ({ page }) => {
  await page.goto('/');
  if (page.viewportSize()!.width < 900) {
    const toggle = page.getByRole('button', { name: 'Open navigation' });
    await toggle.click();
    await expect(page.getByRole('navigation', { name: 'Mobile editorial sections' })).toBeVisible();
    await page.getByRole('button', { name: 'Close navigation' }).press('Escape');
    await expect(page.getByRole('navigation', { name: 'Mobile editorial sections' })).toHaveCount(
      0,
    );
  }
  await page.getByRole('link', { name: /Against the clock/ }).click();
  await expect(page.getByTestId('timed-mode-toggle')).toHaveAttribute('aria-checked', 'true');
  await page.getByTestId('launch-chapter-1').click();
  await expect(page.getByTestId('timed-mode-countdown')).toBeVisible();
  await expect(page.getByRole('dialog')).toContainText('Max 3 Hints');
});
