import { expect, test, type Locator, type Page } from '@playwright/test';
import { freezeSteps, inked, progress } from './helpers';

// Lesson 1.1, Coulomb's law, units and dimensions: the two-charge figure (1.1א), the dimensional-analysis
// balance (1.1ב), the predict flap, a <Check> question, the six worked examples and the workbook link.
// Numbers: .scratch/ch1/1-1/lesson.ts and sci.ts (K = 8.99e9).
const LESSON = '/lessons/1-1/';
const FIGS = ['fig-1-1a', 'fig-1-1b'];
// CoulombExplorer's charge sliders step through these values (μC); the slider holds the index
const Q_STEPS = [-4, -3, -2, -1, 1, 2, 3, 4];
const qi = (q: number) => Q_STEPS.indexOf(q);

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

test.describe('two point charges (1.1א)', () => {
  test('equal forces on both charges, 1/r², and the sign of the product sets attraction', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    const fig = await openFigure(page, 'fig-1-1a');
    await expect.poll(() => inked(fig.locator('canvas'))).toBeGreaterThan(200);
    const f12 = fig.locator('[data-readout="f2"]');
    const f21 = fig.locator('[data-readout="f1"]');
    // +2 μC and +2 μC at 20 cm
    await expect(f12).toContainText('0.899 N');
    await expect(fig.locator('[data-readout="kind"]')).toContainText('דוחים');
    // double the distance: a quarter
    await setRange(page, 'fig-1-1a', 2, 40);
    await expect(f12).toContainText('0.225 N');
    expect((await progress(page)).tasks['fig-1-1a:double-r']).toBeTruthy();
    // the prediction: double one charge as well, the force halves; both charges feel the same
    await setRange(page, 'fig-1-1a', 0, qi(4));
    await expect(f12).toContainText('0.449 N');
    await expect(f21).toContainText('0.449 N');
    expect((await progress(page)).tasks['fig-1-1a:unequal']).toBeTruthy();
    // opposite signs: attraction, 1.35 N at 20 cm for +2 and −3 μC
    await setRange(page, 'fig-1-1a', 0, qi(2));
    await setRange(page, 'fig-1-1a', 1, qi(-3));
    await setRange(page, 'fig-1-1a', 2, 20);
    await expect(f12).toContainText('1.35 N');
    await expect(fig.locator('[data-readout="kind"]')).toContainText('מושכים');
    expect(errors).toEqual([]);
  });

  test('tilted by 30°, the components of F₁₂ are F cos θ and F sin θ, pointing at q₁', async ({ page }) => {
    const fig = await openFigure(page, 'fig-1-1a');
    await setRange(page, 'fig-1-1a', 1, qi(-3));
    await setRange(page, 'fig-1-1a', 3, 30);
    await fig.getByRole('button', { name: 'רכיבים' }).click();
    const comps = fig.locator('[data-readout="components"]');
    await expect(comps).toContainText('−1.17 N');
    await expect(comps).toContainText('−0.674 N');
    expect((await progress(page)).tasks['fig-1-1a:components']).toBeTruthy();
  });
});

test.describe('dimensional analysis (1.1ב)', () => {
  test('k q² / r² balances all four rows; a wrong power of r does not', async ({ page }) => {
    const fig = await openFigure(page, 'fig-1-1b');
    await expect.poll(() => inked(fig.locator('canvas'))).toBeGreaterThan(200);
    const status = fig.locator('[data-readout="status"]');
    await expect(status).toContainText('לא מאוזן');
    await setRange(page, 'fig-1-1b', 0, 1);
    await setRange(page, 'fig-1-1b', 1, 2);
    await setRange(page, 'fig-1-1b', 2, -1);
    await expect(status).toContainText('לא מאוזן');
    await setRange(page, 'fig-1-1b', 2, -2);
    await expect(status).toContainText('מאוזן: לביטוי יש הממד של כוח');
    expect((await progress(page)).tasks['fig-1-1b:coulomb-balance']).toBeTruthy();
  });

  test('the estimate: an excess of one electron in 10¹³ gives the weight of a person', async ({ page }) => {
    await page.goto(LESSON);
    // the estimate mode is reached through its text step. Hydrate the figure first (at 390 px the figure and the
    // step are not on screen together), then announce the step, bring the figure back and freeze the steps.
    const fig = page.locator('#fig-1-1b');
    await fig.scrollIntoViewIfNeeded();
    await expect(fig.locator('xpath=ancestor-or-self::astro-island[1] | .//astro-island').first()).not.toHaveAttribute('ssr');
    const step = page.locator('[data-step="estimate"]');
    await step.scrollIntoViewIfNeeded();
    await step.click();
    await fig.scrollIntoViewIfNeeded();
    await expect(fig.locator('[data-readout="estimate"]')).toBeVisible();
    await freezeSteps(page);
    await fig.getByRole('button', { name: 'f = 10⁻²' }).click();
    await expect(fig.locator('[data-readout="order"]')).toContainText('סדר גודל אחר');
    await fig.getByRole('button', { name: 'f = 10⁻¹³' }).click();
    await expect(fig.locator('[data-readout="order"]')).toContainText('אותו סדר גודל');
    expect((await progress(page)).tasks['fig-1-1b:neutral-order']).toBeTruthy();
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
    const predict = page.locator('[data-predict-id="pred-1-1"]');
    await predict.scrollIntoViewIfNeeded();
    await expect(predict).not.toHaveClass(/is-open/);
    const commit = predict.getByRole('button', { name: 'זה החיזוי שלי' });
    await expect(async () => {
      await predict.locator('label.q-choice').nth(0).click({ timeout: 2000 });
      await expect(commit).toBeEnabled({ timeout: 1000 });
    }).toPass({ timeout: 15000 });
    await commit.click();
    await expect(predict).toHaveClass(/is-open/);
    expect((await progress(page)).predictions['pred-1-1'].choice).toBe('0');
  });

  test('a check question: the force with the wrong sign gets targeted feedback', async ({ page }) => {
    await page.goto(LESSON);
    const q = page.locator('[data-qid="Q-1.1-vector-component"]');
    await q.scrollIntoViewIfNeeded();
    const check = q.getByRole('button', { name: 'בדיקה · בטוחים', exact: true });
    await expect(async () => {
      await q.locator('input[type=text]').fill('17.3', { timeout: 2000 });
      await expect(check).toBeEnabled({ timeout: 1000 });
    }).toPass({ timeout: 15000 });
    await check.click();
    await expect(q.locator('.q-feedback')).toContainText('הכיוון הפוך');
    expect((await progress(page)).attempts.at(-1)).toMatchObject({
      qid: 'Q-1.1-vector-component',
      correct: false,
      lesson: '1.1',
    });
  });

  test('six worked examples and the workbook link', async ({ page }) => {
    await page.goto(LESSON);
    await expect(page.locator('[id^="ex-1-1-"]')).toHaveCount(6);
    await expect(page.locator('a[href$="/workbook/1-1/"]').first()).toBeVisible();
  });
});
