import { expect, test, type Locator, type Page } from '@playwright/test';
import { freezeSteps, inked, progress } from './helpers';

// Lesson 0.4, the gradient: the contour map (0.4א), the path from A to P (0.4ב), the predict flap, a <Check>
// question, the six worked examples and the workbook link.
const LESSON = '/lessons/0-4/';
const FIGS = ['fig-0-4a', 'fig-0-4b'];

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

test.describe('the contour map (0.4א)', () => {
  test('the hill: ∇h at P from the formula, and turning û onto ∇f ticks max-dir', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    const fig = await openFigure(page, 'fig-0-4a');
    const readout = fig.locator('.sim-readout');
    await expect.poll(() => inked(fig.locator('canvas'))).toBeGreaterThan(200);
    // h = e^{−x²/4 − y²} at (1.5, 0.6): ∇h = (−0.298, −0.477) m/m, at 238° from +x
    await expect(readout).toContainText('∇f = (−0.298, −0.477) m/m');
    await expect(readout).toContainText('בכיוון 238°');
    await expect(readout).toContainText('90°');
    await fig.getByRole('button', { name: /df\/dℓ/ }).click();
    await setRange(page, 'fig-0-4a', 0, 238);
    await expect(readout).toContainText('df/dℓ = 0.563');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-0-4a:max-dir']).toBeTruthy();
    expect(errors).toEqual([]);
  });

  test('a/r: P is kept out of the disc around the singular point, and ∇f points at it', async ({ page }) => {
    const fig = await openFigure(page, 'fig-0-4a');
    await fig.getByRole('button', { name: 'מרחק מנקודה, a/r' }).click();
    const readout = fig.locator('.sim-readout');
    // P = (1.5, 0.6) m: r = 1.616 m, f = 0.619, |∇f| = 1/r² = 0.383 1/m
    await expect(readout).toContainText('f = 0.619');
    await expect(readout).toContainText('|∇f| = 0.383 1/m');
    await expect.poll(() => inked(fig.locator('canvas'))).toBeGreaterThan(200);
  });
});

test.describe('the path from A to P (0.4ב)', () => {
  test('the integral equals f(P) − f(A) on both sides of the singular point; bending ticks the task', async ({ page }) => {
    const fig = await openFigure(page, 'fig-0-4b');
    const integral = fig.locator('[data-readout="integral"]');
    const diff = fig.locator('[data-readout="diff"]');
    await expect(diff).toContainText('f(P) − f(A) = 0.0946');
    await expect(integral).toContainText('= 0.0946');
    await setRange(page, 'fig-0-4b', 0, -1.5);
    await expect(integral).toContainText('= 0.0946');
    // straight through the singular point: not measured
    await setRange(page, 'fig-0-4b', 0, 0);
    await expect(integral).toContainText('קרוב מדי');
    await setRange(page, 'fig-0-4b', 0, 2.5);
    await expect(integral).toContainText('= 0.0946');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-0-4b:bend']).toBeTruthy();
    await fig.getByRole('button', { name: 'שתי גבעות' }).click();
    await expect(integral).toContainText('= 0.137');
    await expect(diff).toContainText('= 0.137');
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
    const predict = page.locator('[data-predict-id="pred-0-4"]');
    await predict.scrollIntoViewIfNeeded();
    await expect(predict).not.toHaveClass(/is-open/);
    const commit = predict.getByRole('button', { name: 'זה החיזוי שלי' });
    await expect(async () => {
      await predict.locator('label.q-choice').nth(0).click({ timeout: 2000 });
      await expect(commit).toBeEnabled({ timeout: 1000 });
    }).toPass({ timeout: 15000 });
    await commit.click();
    await expect(predict).toHaveClass(/is-open/);
    expect((await progress(page)).predictions['pred-0-4'].choice).toBe('0');
  });

  test('a check question: the unnormalized direction gets targeted feedback and its misconception', async ({ page }) => {
    await page.goto(LESSON);
    const q = page.locator('[data-qid="Q-0.4-directional-derivative"]');
    await q.scrollIntoViewIfNeeded();
    const check = q.getByRole('button', { name: 'בדיקה · בטוחים', exact: true });
    await expect(async () => {
      await q.locator('input[type=text]').fill('-100', { timeout: 2000 });
      await expect(check).toBeEnabled({ timeout: 1000 });
    }).toPass({ timeout: 15000 });
    await check.click();
    await expect(q.locator('.q-feedback')).toContainText('וקטור יחידה');
    expect((await progress(page)).attempts.at(-1)).toMatchObject({
      qid: 'Q-0.4-directional-derivative',
      correct: false,
      misconception: 'MC-0-directional-unnormalized',
      lesson: '0.4',
    });
  });

  test('six worked examples and the workbook link', async ({ page }) => {
    await page.goto(LESSON);
    await expect(page.locator('[id^="ex-0-4-"]')).toHaveCount(6);
    await expect(page.locator('a[href$="/workbook/0-4/"]').first()).toBeVisible();
  });
});
