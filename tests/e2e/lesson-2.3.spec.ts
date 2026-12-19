import { expect, test, type Locator, type Page } from '@playwright/test';
import { freezeSteps, inked, progress } from './helpers';

// Lesson 2.3, Gauss's law with symmetry: the charged shell (2.3א), the ball, cylinder and slab (2.3ב), the predict
// flap, a <Check> question and the six worked examples. Readout numbers: .scratch/ch2/2-3/lesson.ts.
const LESSON = '/lessons/2-3/';
const FIGS = ['fig-2-3a', 'fig-2-3b'];

const setRange = (page: Page, fig: string, index: number, value: number) =>
  page.locator(`#${fig} input[type=range]`).nth(index).evaluate((el: HTMLInputElement, v) => {
    el.value = String(v);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, value);

const taskDone = (page: Page, key: string) => expect.poll(async () => (await progress(page))?.tasks?.[key]).toBeTruthy();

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

test.describe('the charged shell (2.3א)', () => {
  test('outside like a point charge, zero inside, a quarter at twice the radius, inward for a negative shell', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    const fig = await openFigure(page, 'fig-2-3a');
    const readout = fig.locator('.sim-readout');
    await expect.poll(() => inked(fig.locator('canvas'))).toBeGreaterThan(200);
    await expect(readout).toContainText('+2 μC');
    await expect(readout).toContainText('3.67·10⁴ N/C');
    await expect(readout).toContainText('(החוצה)');
    await setRange(page, 'fig-2-3a', 0, 0.25);
    await expect(readout).toContainText('|E| = 0 N/C');
    await taskDone(page, 'fig-2-3a:inside-zero');
    await setRange(page, 'fig-2-3a', 0, 0.8);
    await expect(readout).toContainText('2.81·10⁴ N/C');
    await taskDone(page, 'fig-2-3a:quarter-field');
    await setRange(page, 'fig-2-3a', 1, -2);
    await setRange(page, 'fig-2-3a', 0, 0.7);
    await expect(readout).toContainText('(פנימה)');
    await taskDone(page, 'fig-2-3a:negative-shell');
    expect(errors).toEqual([]);
  });
});

test.describe('ball, cylinder and slab (2.3ב)', () => {
  test('half the surface field at R/2, the profiles agree outside, 1/r for the cylinder, flat for the slab', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    const fig = await openFigure(page, 'fig-2-3b');
    const readout = fig.locator('.sim-readout');
    await expect.poll(() => inked(fig.locator('canvas'))).toBeGreaterThan(200);
    // the prediction: a uniform ball at R/2
    await setRange(page, 'fig-2-3b', 0, 0.1);
    await expect(readout).toContainText('2.25·10⁴ N/C');
    await expect(readout).toContainText('בתוך הגוף');
    // outside, every profile gives the same field
    await setRange(page, 'fig-2-3b', 0, 0.3);
    await expect(readout).toContainText('E = 2·10⁴ N/C');
    await fig.getByRole('button', { name: 'ρ ∝ r' }).click();
    await expect(readout).toContainText('E = 2·10⁴ N/C');
    await taskDone(page, 'fig-2-3b:same-outside');
    // the cylinder: 1/r outside
    await fig.getByRole('button', { name: 'אחידה' }).click();
    await fig.getByRole('button', { name: 'גליל אינסופי' }).click();
    await setRange(page, 'fig-2-3b', 0, 0.2);
    await expect(readout).toContainText('E = 3.6·10⁴ N/C');
    await setRange(page, 'fig-2-3b', 0, 0.4);
    await expect(readout).toContainText('E = 1.8·10⁴ N/C');
    await setRange(page, 'fig-2-3b', 0, 0.1);
    await taskDone(page, 'fig-2-3b:cyl-inside');
    // the slab: the same field at every distance outside, and no 1/|z| profile
    await fig.getByRole('button', { name: 'לוח עבה' }).click();
    await expect(fig.getByRole('button', { name: 'ρ ∝ 1/r' })).toHaveCount(0);
    await setRange(page, 'fig-2-3b', 0, 0.3);
    await expect(readout).toContainText('E = 2.82·10⁴ N/C');
    await setRange(page, 'fig-2-3b', 0, 0.5);
    await expect(readout).toContainText('E = 2.82·10⁴ N/C');
    await expect(readout).toContainText('קופסת גאוס');
    await taskDone(page, 'fig-2-3b:slab-outside');
    expect(errors).toEqual([]);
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
    const predict = page.locator('[data-predict-id="pred-2-3"]');
    await predict.scrollIntoViewIfNeeded();
    await expect(predict).not.toHaveClass(/is-open/);
    const commit = predict.getByRole('button', { name: 'זה החיזוי שלי' });
    await expect(async () => {
      await predict.locator('label.q-choice').nth(1).click({ timeout: 2000 });
      await expect(commit).toBeEnabled({ timeout: 1000 });
    }).toPass({ timeout: 15000 });
    await commit.click();
    await expect(predict).toHaveClass(/is-open/);
    expect((await progress(page)).predictions['pred-2-3'].choice).toBe('1');
  });

  test('a check question: the line field taken as 1/r² gets targeted feedback and its misconception', async ({ page }) => {
    await page.goto(LESSON);
    const q = page.locator('[data-qid="Q-2.3-line-field"]');
    await q.scrollIntoViewIfNeeded();
    const check = q.getByRole('button', { name: 'בדיקה · בטוחים', exact: true });
    await expect(async () => {
      await q.locator('input[type=text]').fill('899', { timeout: 2000 });
      await expect(check).toBeEnabled({ timeout: 1000 });
    }).toPass({ timeout: 15000 });
    await check.click();
    await expect(q.locator('.q-feedback')).toContainText('כאילו התיל הוא מטען נקודתי');
    expect((await progress(page)).attempts.at(-1)).toMatchObject({
      qid: 'Q-2.3-line-field',
      correct: false,
      misconception: 'MC-2-line-field-inverse-square',
      lesson: '2.3',
    });
  });

  test('six worked examples and the workbook link', async ({ page }) => {
    await page.goto(LESSON);
    await expect(page.locator('[id^="ex-2-3-"]')).toHaveCount(6);
    await expect(page.locator('a[href$="/workbook/2-3/"]').first()).toBeVisible();
  });
});
