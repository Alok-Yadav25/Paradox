import { expect, test, type Locator, type Page } from '@playwright/test';

function attachErrorGuards(page: Page) {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const failedRequests: string[] = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });

  page.on('pageerror', (err) => {
    pageErrors.push(err.message);
  });

  page.on('requestfailed', (req) => {
    // Aborted requests during client navigation or asset preload shouldn't count unless unexpected
    const failureText = req.failure()?.errorText ?? 'failed';
    if (!failureText.includes('ERR_ABORTED')) {
      failedRequests.push(`${req.method()} ${req.url()} -> ${failureText}`);
    }
  });

  return {
    assertZeroErrors: () => {
      expect(consoleErrors, `Unexpected console errors:\n${consoleErrors.join('\n')}`).toEqual([]);
      expect(pageErrors, `Unexpected page errors:\n${pageErrors.join('\n')}`).toEqual([]);
      expect(failedRequests, `Unexpected failed requests:\n${failedRequests.join('\n')}`).toEqual(
        [],
      );
    },
  };
}

async function discoverAndInspectHotspot(page: Page, hotspotRegex: RegExp, detailRegex?: RegExp) {
  const hotspotRegion = page.getByRole('region', { name: /Scene Interactive Hotspots/i });
  await hotspotRegion.getByRole('button', { name: hotspotRegex }).click();

  const inspector = page.getByTestId('evidence-inspector-3d');
  await expect(inspector).toBeVisible();

  await inspector.getByRole('button', { name: /Rotate Right/i }).click();
  await inspector.getByRole('button', { name: /Zoom In/i }).click();

  if (detailRegex) {
    await inspector.getByRole('button', { name: detailRegex }).last().click();
  }

  await inspector.getByRole('button', { name: /Close evidence inspector/i }).click();
  await expect(inspector).toBeHidden();
}

async function setRangeValue(slider: Locator, targetValue: number) {
  await slider.fill(String(targetValue));
}

test.describe('PARADOX Complete Investigation Loop & Shell E2E', () => {
  test('executes full Chapter I investigation from Landing CTA through Accusation Outcome and Save/Restore with zero console errors', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);

    // 1. Landing CTA -> /play
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('PARADOX');
    await expect(page.getByText(/Every lie leaves a trace\./i)).toBeVisible();

    await page
      .getByRole('button', { name: /Begin Investigation/i })
      .first()
      .click();
    await expect(page).toHaveURL(/\/play$/);

    // 2. Case Briefing -> Enter Crime Scene
    const briefingDialog = page.getByRole('dialog');
    await expect(briefingDialog).toBeVisible();
    await expect(briefingDialog).toContainText('Chapter I — The Midnight Caller');
    await expect(briefingDialog).toContainText('Arthur Vance');
    await briefingDialog.getByRole('button', { name: /Enter Crime Scene/i }).click();
    await expect(briefingDialog).toBeHidden();

    // 3. Crime Scene Exploration + 4. Evidence Discovery & Inspection
    const viewport = page.getByTestId('scene-viewport');
    await expect(viewport).toBeVisible();
    await expect(viewport).toHaveAttribute('data-scene-id', 'mansion_study');

    const observeBtn = page.getByRole('button', { name: /Observe/i });
    await observeBtn.click();
    await expect(observeBtn).toHaveAttribute('aria-pressed', 'true');

    // Study evidence
    await discoverAndInspectHotspot(page, /Shattered Grandfather Pendulum/i, /Forced Minute Hand/i);
    await discoverAndInspectHotspot(page, /Conservatory Night Latch Key/i, /Engraved Tag/i);

    // Navigate to Horology Workshop
    const locationsNav = page.getByRole('navigation', { name: 'Scene locations' });
    await locationsNav.getByRole('button', { name: 'Horology Workshop' }).click();
    await expect(page.getByTestId('scene-viewport')).toHaveAttribute(
      'data-scene-id',
      'city_location',
    );
    await discoverAndInspectHotspot(page, /UV-Marked Workshop Ledger/i, /Hidden UV Entries/i);

    // Navigate to unlocked Rain-Swept Conservatory
    const conservatoryBtn = locationsNav.getByRole('button', { name: 'Rain-Swept Conservatory' });
    await expect(conservatoryBtn).toBeEnabled();
    await conservatoryBtn.click();
    await discoverAndInspectHotspot(
      page,
      /Oil-Stained Gear Cufflink/i,
      /Clock Oil & Blood Smudge/i,
    );
    await discoverAndInspectHotspot(page, /Muddy Conservatory Bootprint/i, /Dry Crust Rim/i);

    // Verify Evidence Collection Drawer & Flag Misleading red herring
    await expect(page.getByText(/EVIDENCE COLLECTION \(5\/5\)/i)).toBeVisible();
    const bootprintCard = page.getByTestId('evidence-card-ev_muddy_bootprint');
    await bootprintCard.getByRole('button', { name: /Flag Misleading/i }).click();
    await expect(bootprintCard.getByText('Misleading', { exact: true })).toBeVisible();

    // 5. Suspect Interrogation & Contradiction
    await page.getByTestId('hud-dock-interrogate').click();
    await expect(page.getByText('INTERROGATION CHAMBER')).toBeVisible();
    await expect(page.getByTestId('ai-mode-indicator')).toContainText('Offline Engine');

    const suspectTabs = page.getByRole('tablist', { name: 'Suspect selector' });
    await suspectTabs.getByRole('tab', { name: /Julian Knox/i }).click();
    await page
      .getByRole('tablist', { name: 'Question topics' })
      .getByRole('tab', { name: 'Alibi' })
      .click();

    const evidenceSelect = page.getByLabel('Select evidence to present');
    await evidenceSelect.selectOption('ev_embezzlement_ledger');
    await page.getByRole('button', { name: /Present Evidence/i }).click();
    await expect(page.getByTestId('interrogation-transcript')).toContainText(
      'fact_uv_ledger_forgeries',
    );

    await evidenceSelect.selectOption('ev_shattered_pendulum');
    await page.getByRole('button', { name: /Challenge Contradiction/i }).click();
    await expect(page.getByTestId('interrogation-transcript')).toContainText('22:45');

    await page.getByRole('button', { name: /Compare Alibis/i }).click();
    await expect(page.getByLabel('Compare Alibis Drawer')).toContainText('Conflict');

    // Interrogate Elena & Helena to unlock remaining disclosure facts for decisive deductions
    await suspectTabs.getByRole('tab', { name: /Elena Rostova/i }).click();
    await page.getByRole('button', { name: /Verify Alibi & Timeline/i }).click();
    await expect(page.getByTestId('interrogation-transcript')).toContainText(
      'fact_clock_stopped_early',
    );

    await suspectTabs.getByRole('tab', { name: /Helena Vane/i }).click();
    await page.getByRole('button', { name: /Verify Alibi & Timeline/i }).click();
    await expect(page.getByTestId('interrogation-transcript')).toContainText(
      'fact_switchboard_hiss',
    );

    // 6. Evidence Board
    await page.getByTestId('hud-dock-board').click();
    const boardSection = page.getByLabel('Evidence Corkboard');
    await expect(boardSection).toBeVisible();

    await boardSection.getByRole('button', { name: 'Add Julian Knox to board' }).click();
    await boardSection
      .getByRole('button', { name: 'Add Shattered Grandfather Pendulum to board' })
      .click();

    await boardSection.getByRole('button', { name: /^Contradiction$/i }).click();
    await boardSection
      .getByLabel('Source board card')
      .selectOption({ label: 'Shattered Grandfather Pendulum' });
    await boardSection.getByLabel('Target board card').selectOption({ label: 'Julian Knox' });
    await boardSection.getByLabel('Connection label').fill('22:18 stop refutes 22:45 chime');
    await boardSection.getByRole('button', { name: /Connect \(Contradiction\)/i }).click();

    await expect(boardSection).toContainText('1 links');
    await expect(boardSection).toContainText('1 corroborated contradiction');

    await boardSection.getByRole('button', { name: /Undo board action/i }).click();
    await expect(boardSection).toContainText('0 links');
    await boardSection.getByRole('button', { name: /Redo board action/i }).click();
    await expect(boardSection).toContainText('1 links');

    // 7. Timeline Reconstruction
    await page.getByTestId('hud-dock-timeline').click();
    const timelineSection = page.getByLabel('Timeline Reconstructor');
    await expect(timelineSection).toBeVisible();
    await expect(timelineSection.getByText('Fatal Study Confrontation')).toHaveCount(0);

    await timelineSection
      .getByRole('button', { name: /Move Body Discovered in Study up/i })
      .click();
    await timelineSection.getByRole('button', { name: /Validate Sequence/i }).click();
    await expect(timelineSection.getByRole('status')).toContainText(/ordering conflict/i);

    await timelineSection.getByRole('button', { name: /Sort by Time/i }).click();
    await timelineSection.getByRole('button', { name: /Validate Sequence/i }).click();
    await expect(timelineSection.getByRole('status')).toContainText(
      /consistent chronological order/i,
    );

    await timelineSection
      .getByRole('button', { name: /Plot Claim on Timeline/i })
      .first()
      .click();
    await expect(timelineSection).toContainText(/Claim \(22:00–23:00\)/i);

    // 8. Forensic Lab
    await page.getByTestId('hud-dock-forensics').click();
    const labSection = page.getByLabel('Forensic Laboratory');
    await expect(labSection).toBeVisible();

    const forensicTabs = labSection.getByRole('tablist', { name: 'Discovered forensic exhibits' });
    await forensicTabs.getByRole('tab', { name: /UV-Marked Workshop Ledger/i }).click();

    const uvZones = labSection.getByRole('button', { name: /Inspect UV zone/i });
    const zoneCount = await uvZones.count();
    expect(zoneCount).toBe(3);
    for (let i = 0; i < zoneCount; i += 1) {
      await uvZones.nth(i).click();
    }
    await labSection.getByRole('button', { name: /Log UV Findings/i }).click();
    await expect(labSection.getByTestId('forensic-findings-panel')).toContainText('JK-07');

    // Solve Shattered Grandfather Pendulum mechanical alignment
    await forensicTabs.getByRole('tab', { name: /Shattered Grandfather Pendulum/i }).click();
    const labText = await labSection.innerText();
    const targetMatches = Array.from(labText.matchAll(/Target (\d+)/g)).map((m) => Number(m[1]));
    expect(targetMatches).toHaveLength(3);
    await setRangeValue(labSection.getByLabel('Primary Escapement Notch'), targetMatches[0]!);
    await setRangeValue(labSection.getByLabel('Pendulum Shear Angle'), targetMatches[1]!);
    await setRangeValue(labSection.getByLabel('Minute Hand Force'), targetMatches[2]!);
    await labSection.getByRole('button', { name: /Confirm Mechanical Alignment/i }).click();
    await expect(labSection.getByTestId('forensic-findings-panel')).toContainText('22:18');

    // 9. Save & Restore across full browser reload
    await page
      .getByRole('banner')
      .getByRole('button', { name: /^Save$/i })
      .click();
    const saveDialog = page.getByRole('dialog', { name: 'Save Slots' });
    await expect(saveDialog).toBeVisible();
    const slot1 = saveDialog.getByTestId('manual-save-slot-1');
    await slot1.getByRole('button', { name: /^Save$/i }).click();
    await expect(slot1).toContainText('Chapter I — The Midnight Caller');
    await expect(slot1).toContainText('5 clues');
    await saveDialog.getByRole('button', { name: /Close save slots dialog/i }).click();

    await page.locator('header button[title="Pause & Settings (Esc)"]').click();
    const pauseDialog = page.getByRole('dialog', { name: 'Investigation Paused' });
    await expect(pauseDialog).toBeVisible();
    await pauseDialog.getByRole('button', { name: /Return to Main Menu/i }).click();
    await expect(page).toHaveURL(/\/menu$/);

    // Reload browser completely to wipe in-memory Zustand state, then restore from IndexedDB
    await page.reload();
    const continueBtn = page.getByRole('button', { name: /Continue Investigation/i });
    await expect(continueBtn).toContainText('Chapter I — The Midnight Caller');
    await continueBtn.click();
    await expect(page).toHaveURL(/\/play$/);
    await expect(page.getByText(/5\/5 Clues/i)).toBeVisible();

    // Verify Evidence Board persisted across reload
    await page.getByTestId('hud-dock-board').click();
    await expect(page.getByLabel('Evidence Corkboard')).toContainText('2 pinned cards · 1 links');

    // 10. Final Accusation & Outcome
    await page.getByTestId('hud-dock-accuse').click();
    const accuseSection = page.getByLabel('Formal Accusation Workbench');
    await expect(accuseSection).toContainText('2/2 Deductions Ready');

    await accuseSection.getByLabel('Select accused culprit').selectOption('char_julian_knox');
    await accuseSection.getByLabel('Select motive').selectOption('mot_embezzlement_coverup');
    await accuseSection.getByLabel('Select opportunity event').selectOption('evt_study_assault');

    await accuseSection.getByLabel(/Shattered Grandfather Pendulum/i).check();
    await accuseSection.getByLabel(/UV-Marked Workshop Ledger/i).check();
    await accuseSection.getByLabel(/Oil-Stained Gear Cufflink/i).check();
    await accuseSection.getByLabel(/Julian Knox.*22:00–23:00/i).check();
    await accuseSection.getByLabel(/22:18 — Critical Window/i).check();
    await accuseSection.getByLabel(/22:24 — Critical Window/i).check();

    await accuseSection
      .getByLabel('Final case explanation')
      .fill(
        'Julian Knox embezzled workshop escapements, struck Arthur at 22:18, and rigged the 22:45 telephone relay.',
      );

    await accuseSection.getByRole('button', { name: /Submit Formal Accusation/i }).click();

    const outcomeDialog = page.getByRole('dialog');
    await expect(outcomeDialog).toBeVisible();
    await expect(outcomeDialog).toContainText('CASE CLOSED — VERIFIED CONVICTION');
    await expect(outcomeDialog).toContainText('Score: 100/100');
    await expect(outcomeDialog).toContainText('True Culprit: Julian Knox');

    await outcomeDialog.getByRole('button', { name: /Skip to Verdict/i }).click();
    await expect(outcomeDialog).toContainText('Truth Unmasked: Julian Knox');

    await outcomeDialog.getByRole('button', { name: /Share Spoiler-Free Report/i }).click();
    await expect(outcomeDialog).toContainText(
      /Spoiler-Free Report Copied|Clipboard unavailable\. Select and copy your report below\./,
    );

    // Resolved checkpoints must restore the verdict rather than reopening an empty session.
    await page.reload();
    await expect(page.getByRole('dialog')).toContainText('CASE CLOSED — VERIFIED CONVICTION');
    await expect(page.getByRole('dialog')).toContainText('Score: 100/100');

    guards.assertZeroErrors();
  });

  test('navigates all routes cleanly on desktop & mobile without horizontal overflow or console errors', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);

    for (const route of [
      '/',
      '/menu',
      '/cases',
      '/sandbox',
      '/profile',
      '/settings',
      '/credits',
      '/help',
    ]) {
      await page.goto(route);
      await expect(page.locator('main, [role="main"], h1').first()).toBeVisible();

      const overflowPx = await page.evaluate(() => {
        return Math.max(0, document.documentElement.scrollWidth - window.innerWidth);
      });
      expect(overflowPx, `Horizontal overflow on ${route}`).toBeLessThanOrEqual(2);
    }

    // Exercise low-quality mode toggle + theme preset on /settings
    await page.goto('/settings');
    await page
      .getByRole('group', { name: 'Render quality presets' })
      .getByRole('button', { name: /^Low\b/i })
      .click();
    await page.getByRole('button', { name: /Crimson Incident/i }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'crimson-incident');

    guards.assertZeroErrors();
  });
});
