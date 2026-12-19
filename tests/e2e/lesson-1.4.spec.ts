import { expect, test, type Locator, type Page } from '@playwright/test';
import { freezeSteps, inked, progress } from './helpers';

// Lesson 1.4, continuous charge distributions: the rod/ring/disc figure (1.4א), the predict flap, a <Check> question,
// the notebook links and the six worked examples. Numbers: .scratch/ch1/1-4/lesson.ts.
const LESSON = '/lessons/1-4/';
const FIG = 'fig-1-4a';

const setRange = (page: Page, index: number, value: number) =>
  page.locator(`#${FIG} input[type=range]`).nth(index).evaluate((el: HTMLInputElement, v) => {
    el.value = String(v);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, value);

/** Open the figure with the text steps frozen, and put it back to its first state. */
async function openFigure(page: Page): Promise<Locator> {
  await page.goto(LESSON);
  const fig = page.locator(`#${FIG}`);
  await fig.scrollIntoViewIfNeeded();
  await expect(fig.locator('xpath=ancestor-or-self::astro-island[1] | .//astro-island').first()).not.toHaveAttribute('ssr');
  await freezeSteps(page);
  await fig.getByRole('button', { name: 'איפוס' }).click();
  return fig;
}

test.describe('a body cut into pieces (1.4א)', () => {
  test('the rod: 4 pieces miss the integral, the point charge overshoots it 5 times, and more pieces converge', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    const fig = await openFigure(page);
    const readout = fig.locator('.sim-readout');
    await expect.poll(() => inked(fig.locator('canvas'))).toBeGreaterThan(200);
    // the prediction: P on the bisector at L/10 = 4 cm
    await expect(readout).toContainText('N = 4');
    await expect(readout).toContainText('E = 4410 N/C');
    await expect(readout).toContainText('2.25·10⁴ N/C');
    // P down to 3 cm from the rod, then 20 pieces: the sum is within 1% of the integral
    await fig.locator('canvas').focus();
    await page.keyboard.press('ArrowDown');
    await setRange(page, 0, 20);
    await expect(readout).toContainText('N = 20');
    await expect.poll(async () => (await progress(page))?.tasks?.[`${FIG}:rod-converge`]).toBeTruthy();
    expect(errors).toEqual([]);
  });

  test('the ring: no field across the axis; the disc: 30 rings reach the integral', async ({ page }) => {
    const fig = await openFigure(page);
    const readout = fig.locator('.sim-readout');
    await fig.getByRole('button', { name: 'טבעת' }).click();
    await expect(readout).toContainText('E = 921 N/C');
    await expect(readout).toContainText('ניצב לציר: 0 N/C');
    await fig.getByRole('button', { name: 'דסקה' }).click();
    await expect(readout).toContainText('E = 3980 N/C');
    await expect(readout).toContainText('7190 N/C');
    await setRange(page, 0, 30);
    await expect(readout).toContainText('פחות מ-0.1%');
    expect((await progress(page)).tasks[`${FIG}:disc-converge`]).toBeTruthy();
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
    expect(tasks.filter((k) => k.startsWith(FIG + ':'))).toEqual([]);
  });

  test('the predict flap opens only after committing', async ({ page }) => {
    await page.goto(LESSON);
    const predict = page.locator('[data-predict-id="pred-1-4"]');
    await predict.scrollIntoViewIfNeeded();
    await expect(predict).not.toHaveClass(/is-open/);
    const commit = predict.getByRole('button', { name: 'זה החיזוי שלי' });
    await expect(async () => {
      await predict.locator('label.q-choice').nth(2).click({ timeout: 2000 });
      await expect(commit).toBeEnabled({ timeout: 1000 });
    }).toPass({ timeout: 15000 });
    await commit.click();
    await expect(predict).toHaveClass(/is-open/);
    expect((await progress(page)).predictions['pred-1-4'].choice).toBe('2');
  });

  test('a check question: adding the magnitudes on the ring gets targeted feedback and its misconception', async ({ page }) => {
    await page.goto(LESSON);
    const q = page.locator('[data-qid="Q-1.4-ring-axis"]');
    await q.scrollIntoViewIfNeeded();
    const check = q.getByRole('button', { name: 'בדיקה · בטוחים', exact: true });
    await expect(async () => {
      await q.locator('input[type=text]').fill('18000', { timeout: 2000 });
      await expect(check).toBeEnabled({ timeout: 1000 });
    }).toPass({ timeout: 15000 });
    await check.click();
    await expect(q.locator('.q-feedback')).toContainText('סכום הגדלים');
    expect((await progress(page)).attempts.at(-1)).toMatchObject({
      qid: 'Q-1.4-ring-axis',
      correct: false,
      misconception: 'MC-1-integrate-magnitudes',
      lesson: '1.4',
    });
  });

  test('six worked examples, the notebook links, and the workbook link', async ({ page }) => {
    await page.goto(LESSON);
    await expect(page.locator('[id^="ex-1-4-"]')).toHaveCount(6);
    const nb = page.locator('#notebook-1-4');
    await expect(nb.getByRole('link', { name: 'הורדת המחברת' })).toHaveAttribute('href', /notebooks\/ch1\/1-4-ring-disc-field\.ipynb$/);
    await expect(nb.getByRole('link', { name: 'פתיחה ב־Colab' })).toHaveAttribute(
      'href',
      'https://colab.research.google.com/github/shaia/uniem/blob/master/public/notebooks/ch1/1-4-ring-disc-field.ipynb',
    );
    const res = await page.request.get((await nb.getByRole('link', { name: 'הורדת המחברת' }).getAttribute('href')) ?? '');
    expect(res.status()).toBe(200);
    expect((await res.json()).nbformat).toBe(4);
    await expect(page.locator('a[href$="/workbook/1-4/"]').first()).toBeVisible();
  });
});
