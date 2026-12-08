import { expect, test } from '@playwright/test';

test('finds the field guide, searches help, and consults it without leaving a case', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/menu');
  await page.getByRole('button', { name: /How to Play & Help/ }).click();
  await expect(page).toHaveURL(/\/help$/);
  await expect(page.getByRole('heading', { name: 'How to Play', exact: true })).toBeVisible();
  if (page.viewportSize()!.width < 640) {
    const search = await page.getByLabel('Search help').boundingBox();
    expect(search!.width).toBeGreaterThan(page.viewportSize()!.width * 0.75);
  }
  await page.getByLabel('Search help').fill('quota');
  await expect(page.getByText('Why is optional AI unavailable?')).toBeVisible();
  await expect(page.getByText('Why is a location locked?')).toHaveCount(0);
  await page.goto('/help#connection');
  await expect(page.locator('#connection')).toHaveAttribute('open', '');
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
  ).toBeLessThanOrEqual(2);

  await page.goto('/');
  await page.getByRole('button', { name: 'Begin Investigation', exact: true }).first().click();
  await page.getByRole('button', { name: 'Enter Crime Scene', exact: true }).click();
  await page.getByRole('button', { name: 'Pause investigation', exact: true }).click();
  const pause = page.getByRole('dialog', { name: 'Investigation Paused' });
  await pause.getByRole('button', { name: 'How to Play & Help', exact: true }).click();
  await expect(pause.getByRole('heading', { name: 'How to Play', exact: true })).toBeVisible();
  await expect(pause.getByRole('region', { name: 'Investigation suggestion' })).toContainText(
    'Follow an open lead',
  );
  await pause.getByRole('button', { name: 'Return to the scene', exact: true }).click();
  await expect(pause).toBeHidden();
  await expect(page).toHaveURL(/\/play$/);
  await expect(page.getByTestId('hud-dock-explore')).toHaveAttribute('aria-selected', 'true');
  expect(errors).toEqual([]);
});
