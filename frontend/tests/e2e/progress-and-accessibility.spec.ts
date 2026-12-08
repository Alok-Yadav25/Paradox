import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

test('preserves drafts and hints across tool changes and reload, and contains dialog focus', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Begin Investigation', exact: true }).first().click();
  const briefing = page.getByRole('dialog');
  await expect(briefing).toBeVisible();
  await page.keyboard.press('7');
  await expect(briefing).toBeVisible();
  await page.getByRole('button', { name: 'Enter Crime Scene', exact: true }).click();

  const tabs = page.getByRole('tablist', { name: 'Investigation modes' }).getByRole('tab');
  for (let i = 0; i < (await tabs.count()); i++) {
    const box = await tabs.nth(i).boundingBox();
    expect(box).not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  }

  await page.getByTestId('hud-dock-accuse').click();
  await page.getByLabel('Select accused culprit').selectOption('char_julian_knox');
  await page
    .getByLabel('Final case explanation')
    .fill('The relay call conflicts with the damaged clock.');
  await page.getByTestId('hud-dock-journal').click();
  await page.getByTestId('hud-dock-accuse').click();
  await expect(page.getByLabel('Final case explanation')).toHaveValue(
    'The relay call conflicts with the damaged clock.',
  );

  await page.getByRole('button', { name: /^Hint/ }).click();
  await page.getByRole('button', { name: /Reveal Tier 1 Hint/ }).click();
  const hintDialog = page.getByRole('dialog');
  await page.keyboard.press('2');
  await expect(hintDialog).toBeVisible();
  await expect(page.getByTestId('hud-dock-accuse')).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('Escape');
  await expect(hintDialog).toBeHidden();

  await page.getByRole('button', { name: 'Save', exact: true }).click();
  const saves = page.getByRole('dialog', { name: 'Save Slots' });
  await expect(saves).toBeVisible();
  await page.keyboard.press('Shift+Tab');
  expect(await saves.evaluate((node) => node.contains(document.activeElement))).toBe(true);
  await saves
    .getByTestId('manual-save-slot-1')
    .getByRole('button', { name: 'Save', exact: true })
    .click();
  await page.keyboard.press('Escape');
  await expect(saves).toBeHidden();
  await page.reload();
  await page.getByTestId('hud-dock-accuse').click();
  await expect(page.getByLabel('Select accused culprit')).toHaveValue('char_julian_knox');
  await expect(page.getByLabel('Final case explanation')).toHaveValue(
    'The relay call conflicts with the damaged clock.',
  );
  await page.getByRole('button', { name: /^Hint/ }).click();
  await expect(page.getByRole('dialog')).toContainText('Tier 1 · General Direction');
});

test('downloads a real scene photograph with WebGL disabled', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type: string, ...args: unknown[]) {
      if (type === 'webgl2' || type === 'webgl' || type === 'experimental-webgl') return null;
      return Reflect.apply(original, this, [type, ...args]);
    } as typeof original;
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Begin Investigation', exact: true }).first().click();
  await page.getByRole('button', { name: 'Enter Crime Scene', exact: true }).click();
  await expect(page.getByTestId('scene-viewport')).toHaveAttribute('data-render-mode', '2d');
  await page.getByRole('button', { name: 'Photo', exact: true }).click();
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Capture Frame', exact: true }).first().click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^paradox-.*\.png$/);
  const data = await readFile((await download.path())!);
  expect(data.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  expect(data.length).toBeGreaterThan(1500);
  await expect(
    page.getByRole('status').filter({ hasText: 'Scene photograph saved.' }),
  ).toBeVisible();
});
