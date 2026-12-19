import { expect, test, type Locator, type Page } from '@playwright/test';
import { freezeSteps, inked, progress } from './helpers';

// Lesson 2.5, the divergence and the divergence theorem: the probe box (2.5א), the split box (2.5ב), the predict flap,
// a <Check> question, the six worked examples and the workbook link.
const LESSON = '/lessons/2-5/';
const FIGS = ['fig-2-5a', 'fig-2-5b'];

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

test.describe('the probe box (2.5א)', () => {
  test('zero flux in the uniform and shear fields; ρ/ε₀ per volume inside the plate, for every size', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    const fig = await openFigure(page, 'fig-2-5a');
    const readout = fig.locator('.sim-readout');
    await expect.poll(() => inked(fig.locator('canvas'))).toBeGreaterThan(200);
    await fig.getByRole('button', { name: 'שדה אחיד' }).click();
    await expect(readout).toContainText('Φ = 0 N·m²/C');
    await expect.poll(() => task(page, 'fig-2-5a:uniform-zero')).toBeTruthy();
    // the prediction: the shear field, stronger at the top of the box, still gives zero
    await fig.getByRole('button', { name: 'שדה גזירה' }).click();
    await expect(readout).toContainText('Φ = 0 N·m²/C');
    await expect.poll(() => task(page, 'fig-2-5a:shear-zero')).toBeTruthy();
    // the plate: tap the centre of the figure to move the box into the plate, then shrink it
    await fig.getByRole('button', { name: 'לוח טעון עבה' }).click();
    const canvas = fig.locator('canvas');
    const box = await canvas.boundingBox();
    if (!box) throw new Error('no canvas box');
    await canvas.click({ position: { x: box.width / 2, y: box.height / 2 } });
    await expect(readout).toContainText('Φ/V = 1.13·10⁵ N/(C·m)');
    await setRange(page, 'fig-2-5a', 0, 0.01);
    await expect(readout).toContainText('Φ/V = 1.13·10⁵ N/(C·m)');
    await expect.poll(() => task(page, 'fig-2-5a:plate-shrink')).toBeTruthy();
    expect(errors).toEqual([]);
  });
});

test.describe('the split box (2.5ב)', () => {
  test('the small fluxes add up to the big one; across the plate face only the inside counts', async ({ page }) => {
    const fig = await openFigure(page, 'fig-2-5b');
    const readout = fig.locator('.sim-readout');
    await expect.poll(() => inked(fig.locator('canvas'))).toBeGreaterThan(200);
    await expect(readout).toContainText('6.05 N·m²/C');
    await setRange(page, 'fig-2-5b', 1, 3);
    await expect(readout).toContainText('סכום השטפים שלהן: 6.05 N·m²/C · של הגדולה: 6.05 N·m²/C');
    await expect.poll(() => task(page, 'fig-2-5b:split-box')).toBeTruthy();
    await fig.getByRole('button', { name: 'לוח טעון עבה' }).click();
    await expect(readout).toContainText('של הגדולה: 4.52 N·m²/C');
    await expect.poll(() => task(page, 'fig-2-5b:split-face')).toBeTruthy();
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
    const predict = page.locator('[data-predict-id="pred-2-5"]');
    await predict.scrollIntoViewIfNeeded();
    await expect(predict).not.toHaveClass(/is-open/);
    const commit = predict.getByRole('button', { name: 'זה החיזוי שלי' });
    await expect(async () => {
      await predict.locator('label.q-choice').nth(2).click({ timeout: 2000 });
      await expect(commit).toBeEnabled({ timeout: 1000 });
    }).toPass({ timeout: 15000 });
    await commit.click();
    await expect(predict).toHaveClass(/is-open/);
    expect((await progress(page)).predictions['pred-2-5'].choice).toBe('2');
  });

  test('a check question: calling the divergence a vector gets targeted feedback and its misconception', async ({ page }) => {
    await page.goto(LESSON);
    const q = page.locator('[data-qid="Q-2.5-div-scalar"]');
    await q.scrollIntoViewIfNeeded();
    const check = q.getByRole('button', { name: 'בדיקה · בטוחים', exact: true });
    await expect(async () => {
      await q.locator('label.q-choice', { hasText: 'שמצביע לכיוון' }).click({ timeout: 2000 });
      await expect(check).toBeEnabled({ timeout: 1000 });
    }).toPass({ timeout: 15000 });
    await check.click();
    await expect(q.locator('.q-feedback')).toContainText('סכום של שלושה מספרים');
    expect((await progress(page)).attempts.at(-1)).toMatchObject({
      qid: 'Q-2.5-div-scalar',
      correct: false,
      misconception: 'MC-2-divergence-is-vector',
      lesson: '2.5',
    });
  });

  test('six worked examples and the workbook link', async ({ page }) => {
    await page.goto(LESSON);
    await expect(page.locator('[id^="ex-2-5-"]')).toHaveCount(6);
    await expect(page.locator('a[href$="/workbook/2-5/"]').first()).toBeVisible();
  });
});
