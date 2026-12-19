import { expect, test, type Locator, type Page } from '@playwright/test';
import { freezeSteps, inked, progress } from './helpers';

// Lesson 2.6, Gauss's law in differential form: the probe box with ε₀Φ/V against ρ (2.6א), the predict flap, a
// <Check> question, the six worked examples and the workbook link.
const LESSON = '/lessons/2-6/';
const FIGS = ['fig-2-6a'];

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

const task = async (page: Page, key: string) => ((await progress(page)) ?? { tasks: {} }).tasks?.[key];

/** Tap the middle of the figure: the box jumps to the origin, the axis of every source. */
async function tapCentre(fig: Locator) {
  const canvas = fig.locator('canvas');
  const box = await canvas.boundingBox();
  if (!box) throw new Error('no canvas box');
  await canvas.click({ position: { x: box.width / 2, y: box.height / 2 } });
}

test.describe('ε₀Φ/V and ρ (2.6א)', () => {
  test('ε₀Φ/V is the charge density inside the rod, even on its axis; beside the line it is zero', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    const fig = await openFigure(page, 'fig-2-6a');
    const readout = fig.locator('.sim-readout');
    await expect.poll(() => inked(fig.locator('canvas'))).toBeGreaterThan(200);
    await expect(readout).toContainText('ε₀·Φ/V = 1·10⁻⁶ C/m³');
    await expect(readout).toContainText('ρ = 1·10⁻⁶ C/m³');
    // on the axis the field is zero and the density is not
    await tapCentre(fig);
    await expect(readout).toContainText('ε₀·Φ/V = 1·10⁻⁶ C/m³');
    await expect.poll(() => task(page, 'fig-2-6a:rod-centre')).toBeTruthy();
    expect(errors).toEqual([]);
  });

  test('the line charge: zero beside it, no limit around it', async ({ page }) => {
    const fig = await openFigure(page, 'fig-2-6a');
    const readout = fig.locator('.sim-readout');
    // the box of the reset state, 1.8 cm from the line and not around it: the prediction
    await fig.getByRole('button', { name: 'קו טעון' }).click();
    await expect(readout).toContainText('ρ = 0 C/m³');
    await expect.poll(() => task(page, 'fig-2-6a:line-outside')).toBeTruthy();
    await tapCentre(fig);
    await expect(readout).toContainText('הקו הטעון עובר בתוך התיבה');
    await setRange(page, 'fig-2-6a', 0, 0.02);
    await expect.poll(() => task(page, 'fig-2-6a:line-around')).toBeTruthy();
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
    const predict = page.locator('[data-predict-id="pred-2-6"]');
    await predict.scrollIntoViewIfNeeded();
    await expect(predict).not.toHaveClass(/is-open/);
    const commit = predict.getByRole('button', { name: 'זה החיזוי שלי' });
    await expect(async () => {
      await predict.locator('label.q-choice').nth(2).click({ timeout: 2000 });
      await expect(commit).toBeEnabled({ timeout: 1000 });
    }).toPass({ timeout: 15000 });
    await commit.click();
    await expect(predict).toHaveClass(/is-open/);
    expect((await progress(page)).predictions['pred-2-6'].choice).toBe('2');
  });

  test('a check question: spreading lines read as a source get targeted feedback and their misconception', async ({ page }) => {
    await page.goto(LESSON);
    const q = page.locator('[data-qid="Q-2.6-empty-region"]');
    await q.scrollIntoViewIfNeeded();
    const check = q.getByRole('button', { name: 'בדיקה · בטוחים', exact: true });
    await expect(async () => {
      await q.locator('label.q-choice', { hasText: 'קווי השדה מתרחקים' }).click({ timeout: 2000 });
      await expect(check).toBeEnabled({ timeout: 1000 });
    }).toPass({ timeout: 15000 });
    await check.click();
    await expect(q.locator('.q-feedback')).toContainText('אף קו לא מתחיל באזור');
    expect((await progress(page)).attempts.at(-1)).toMatchObject({
      qid: 'Q-2.6-empty-region',
      correct: false,
      misconception: 'MC-2-spreading-means-divergence',
      lesson: '2.6',
    });
  });

  test('six worked examples and the workbook link', async ({ page }) => {
    await page.goto(LESSON);
    await expect(page.locator('[id^="ex-2-6-"]')).toHaveCount(6);
    await expect(page.locator('a[href$="/workbook/2-6/"]').first()).toBeVisible();
  });
});
