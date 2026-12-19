import { expect, test, type Locator, type Page } from '@playwright/test';
import { freezeSteps, inked, progress } from './helpers';

// Lesson 2.1, electric flux: the window in a uniform field (2.1א), the closed cube patch by patch (2.1ב), the
// predict flap, a <Check> question, the six worked examples and the workbook link.
const LESSON = '/lessons/2-1/';
const FIGS = ['fig-2-1a', 'fig-2-1b'];

const setRange = (page: Page, fig: string, index: number, value: number) =>
  page.locator(`#${fig} input[type=range]`).nth(index).evaluate((el: HTMLInputElement, v) => {
    el.value = String(v);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, value);

/** Open the figure with the text steps frozen, and put it back to its first state. */
async function openFigure(page: Page, id: string): Promise<Locator> {
  await page.goto(LESSON);
  const fig = page.locator(`#${id}`);
  await fig.scrollIntoViewIfNeeded();
  await expect(fig.locator('xpath=ancestor-or-self::astro-island[1] | .//astro-island').first()).not.toHaveAttribute('ssr');
  await freezeSteps(page);
  const reset = fig.getByRole('button', { name: 'איפוס' });
  if (await reset.count()) await reset.click();
  return fig;
}

test.describe('a window in a uniform field (2.1א)', () => {
  test('the flux follows cos θ, vanishes edge-on, and changes sign past 90° and with the normal flipped', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    const fig = await openFigure(page, 'fig-2-1a');
    const readout = fig.locator('.sim-readout');
    await expect.poll(() => inked(fig.locator('canvas'))).toBeGreaterThan(200);
    // E = 2000 N/C, A = 0.5 m², facing the field: 4 lines, 1000
    await expect(readout).toContainText('= 1000 N·m²/C');
    // the prediction: tilted to 60°, half
    await setRange(page, 'fig-2-1a', 0, 60);
    await expect(readout).toContainText('= 500 N·m²/C');
    // edge-on
    await setRange(page, 'fig-2-1a', 0, 90);
    await expect(readout).toContainText('Φ = 0 N·m²/C');
    await expect.poll(async () => (await progress(page)).tasks['fig-2-1a:edge-on']).toBeTruthy();
    // flipping the normal of the window at 60° gives 120° and the opposite sign
    await setRange(page, 'fig-2-1a', 0, 60);
    await fig.getByRole('button', { name: 'הפכו את הנורמל' }).click();
    await expect(readout).toContainText('θ = 120°');
    await expect(readout).toContainText('−500 N·m²/C');
    await expect.poll(async () => (await progress(page)).tasks['fig-2-1a:reverse']).toBeTruthy();
    // twice the length, facing the field: twice the flux
    await setRange(page, 'fig-2-1a', 0, 0);
    await setRange(page, 'fig-2-1a', 2, 1);
    await expect(readout).toContainText('= 2000 N·m²/C');
    await expect.poll(async () => (await progress(page)).tasks['fig-2-1a:double-A']).toBeTruthy();
    expect(errors).toEqual([]);
  });
});

test.describe('a closed cube, patch by patch (2.1ב)', () => {
  test('the patch sum converges; a charge outside gives zero net; a negative charge inside gives a negative net', async ({ page }) => {
    const fig = await openFigure(page, 'fig-2-1b');
    const readout = fig.locator('.sim-readout');
    await expect.poll(() => inked(fig.locator('canvas'))).toBeGreaterThan(200);
    // one patch per face: 216, against the exact 113
    await expect(readout).toContainText('ΣE·ΔA = 216 N·m²/C');
    await expect(readout).toContainText('נטו Φ = 113 N·m²/C');
    await setRange(page, 'fig-2-1b', 0, 16);
    await expect(readout).toContainText('ΣE·ΔA = 113 N·m²/C');
    await expect.poll(async () => (await progress(page)).tasks['fig-2-1b:refine']).toBeTruthy();
    // move the charge out through the right face with the keyboard: 6 steps of 5 cm
    const canvas = fig.locator('canvas');
    await canvas.focus();
    for (let i = 0; i < 6; i++) await canvas.press('Shift+ArrowRight');
    await expect(readout).toContainText('המטען בחוץ');
    await expect(readout).toContainText('נטו Φ = 0 N·m²/C');
    await expect.poll(async () => (await progress(page)).tasks['fig-2-1b:outside']).toBeTruthy();
    // a negative charge at the centre
    await fig.getByRole('button', { name: 'המטען למרכז' }).click();
    await fig.getByRole('button', { name: 'הפכו את סימן המטען' }).click();
    await expect(readout).toContainText('נטו Φ = −113 N·m²/C');
    await expect.poll(async () => (await progress(page)).tasks['fig-2-1b:negative']).toBeTruthy();
  });
});

test.describe('the lesson page', () => {
  test('scrolling through the text never ticks a task: only the learner does', async ({ page }) => {
    test.slow();
    await page.goto(LESSON);
    await page.evaluate(async () => {
      for (let y = 0; y < document.body.scrollHeight; y += 300) {
        window.scrollTo(0, y);
        await new Promise((r) => setTimeout(r, 120));
      }
    });
    await page.waitForTimeout(500);
    const tasks = Object.keys(((await progress(page)) ?? { tasks: {} }).tasks ?? {});
    expect(tasks.filter((k) => FIGS.some((f) => k.startsWith(f + ':')))).toEqual([]);
  });

  test('the predict flap opens only after committing', async ({ page }) => {
    await page.goto(LESSON);
    const predict = page.locator('[data-predict-id="pred-2-1"]');
    await predict.scrollIntoViewIfNeeded();
    await expect(predict).not.toHaveClass(/is-open/);
    const commit = predict.getByRole('button', { name: 'זה החיזוי שלי' });
    await expect(async () => {
      await predict.locator('label.q-choice').nth(1).click({ timeout: 2000 });
      await expect(commit).toBeEnabled({ timeout: 1000 });
    }).toPass({ timeout: 15000 });
    await commit.click();
    await expect(predict).toHaveClass(/is-open/);
    expect((await progress(page)).predictions['pred-2-1'].choice).toBe('1');
  });

  test('a check question: the angle measured from the plane gets targeted feedback and its misconception', async ({ page }) => {
    await page.goto(LESSON);
    const q = page.locator('[data-qid="Q-2.1-tilted-square"]');
    await q.scrollIntoViewIfNeeded();
    const check = q.getByRole('button', { name: 'בדיקה · בטוחים', exact: true });
    await expect(async () => {
      await q.locator('input[type=text]').fill('17.3', { timeout: 2000 });
      await expect(check).toBeEnabled({ timeout: 1000 });
    }).toPass({ timeout: 15000 });
    await check.click();
    await expect(q.locator('.q-feedback')).toContainText('מדדתם את הזווית מהמישור');
    expect((await progress(page)).attempts.at(-1)).toMatchObject({
      qid: 'Q-2.1-tilted-square',
      correct: false,
      misconception: 'MC-2-angle-to-surface',
      lesson: '2.1',
    });
  });

  test('six worked examples and the workbook link', async ({ page }) => {
    await page.goto(LESSON);
    await expect(page.locator('[id^="ex-2-1-"]')).toHaveCount(6);
    await expect(page.locator('a[href$="/workbook/2-1/"]').first()).toBeVisible();
  });
});
