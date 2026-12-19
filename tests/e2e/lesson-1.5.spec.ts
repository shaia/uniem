import { expect, test, type Locator, type Page } from '@playwright/test';
import { freezeSteps, inked, progress } from './helpers';

// Lesson 1.5, a charge in an electric field: the cathode-ray tube (1.5א), the pair of opposite charges (1.5ב), the
// predict flap, a <Check> question and the six worked examples. Expected readouts recomputed by
// .scratch/ch1/1-5/lesson.ts: electron 2·10⁷ m/s in 5·10³ N/C → Y = 1.98 cm; proton 10⁶ m/s → 0.431 cm;
// electron 10⁶ m/s hits the plate; pair (3 nC, 8 cm) in 2·10⁴ N/C at 90° → |τ| = 4.8·10⁻⁶ N·m.
const LESSON = '/lessons/1-5/';
const FIGS = ['fig-1-5a', 'fig-1-5b'];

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

test.describe('the cathode-ray tube (1.5א)', () => {
  test('an electron lands 1.98 cm up; a proton at 10⁶ m/s 0.431 cm down; an electron at that speed hits the plate', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    const fig = await openFigure(page, 'fig-1-5a');
    const readout = fig.locator('.sim-readout');
    await expect.poll(() => inked(fig.locator('canvas'))).toBeGreaterThan(200);
    await expect(readout).toContainText('Y = 1.98 cm למעלה');
    // a proton, 10⁶ m/s (slider 1 is the speed; SPEEDS[2] = 1)
    await fig.getByRole('button', { name: 'פרוטון' }).click();
    await setRange(page, 'fig-1-5a', 1, 2);
    await expect(readout).toContainText('Y = 0.431 cm למטה');
    // the same speed for an electron: it hits the top plate, and the task ticks
    await fig.getByRole('button', { name: 'אלקטרון' }).click();
    await expect(readout).toContainText('הקרן פגעה בלוח העליון');
    await expect.poll(async () => (await progress(page)).tasks['fig-1-5a:same-speed']).toBeTruthy();
    await expect.poll(async () => (await progress(page)).tasks['fig-1-5a:hit-plate']).toBeTruthy();
    expect(errors).toEqual([]);
  });
});

test.describe('a pair of opposite charges (1.5ב)', () => {
  test('the torque is largest at 90°, the net force is zero, and turning there ticks the task', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    const fig = await openFigure(page, 'fig-1-5b');
    const readout = fig.locator('.sim-readout');
    await expect.poll(() => inked(fig.locator('canvas'))).toBeGreaterThan(200);
    await setRange(page, 'fig-1-5b', 0, 90);
    await expect(readout).toContainText('4.8·10⁻⁶ N·m');
    await expect(readout).toContainText('עם כיוון השעון');
    await setRange(page, 'fig-1-5b', 0, 0);
    await expect(readout).toContainText('אין סיבוב');
    expect((await progress(page)).tasks['fig-1-5b:max-torque']).toBeTruthy();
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
    const predict = page.locator('[data-predict-id="pred-1-5"]');
    await predict.scrollIntoViewIfNeeded();
    await expect(predict).not.toHaveClass(/is-open/);
    const commit = predict.getByRole('button', { name: 'זה החיזוי שלי' });
    await expect(async () => {
      await predict.locator('label.q-choice').nth(0).click({ timeout: 2000 });
      await expect(commit).toBeEnabled({ timeout: 1000 });
    }).toPass({ timeout: 15000 });
    await commit.click();
    await expect(predict).toHaveClass(/is-open/);
    expect((await progress(page)).predictions['pred-1-5'].choice).toBe('0');
  });

  test('a check question: the proton mass gets targeted feedback and its misconception', async ({ page }) => {
    await page.goto(LESSON);
    const q = page.locator('[data-qid="Q-1.5-transit"]');
    await q.scrollIntoViewIfNeeded();
    const check = q.getByRole('button', { name: 'בדיקה · בטוחים', exact: true });
    await expect(async () => {
      await q.locator('input[type=text]').fill('9.58e-4', { timeout: 2000 });
      await expect(check).toBeEnabled({ timeout: 1000 });
    }).toPass({ timeout: 15000 });
    await check.click();
    await expect(q.locator('.q-feedback')).toContainText('מסת הפרוטון');
    expect((await progress(page)).attempts.at(-1)).toMatchObject({
      qid: 'Q-1.5-transit',
      correct: false,
      misconception: 'MC-1-same-force-same-acceleration',
      lesson: '1.5',
    });
  });

  test('six worked examples, the remedy anchors, and the workbook link', async ({ page }) => {
    await page.goto(LESSON);
    await expect(page.locator('[id^="ex-1-5-"]')).toHaveCount(6);
    for (const anchor of ['same-force', 'pair-torque', 'couple']) await expect(page.locator(`#${anchor}`)).toHaveCount(1);
    await expect(page.locator('a[href$="/workbook/1-5/"]').first()).toBeVisible();
  });
});
