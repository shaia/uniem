import { expect, test, type Locator, type Page } from '@playwright/test';
import { freezeSteps, inked, progress } from './helpers';

// Lesson 1.2, superposition: the three-charge figure (1.2א), the predict flap, a <Check> question, the six worked
// examples and the workbook link. Readout numbers come from .scratch/ch1/1-2/lesson.ts (K = 8.99e9).
const LESSON = '/lessons/1-2/';
const FIGS = ['fig-1-2a'];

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

test.describe('three charges, two forces, one sum (1.2א)', () => {
  test('the right triangle: 0.150 N and 0.112 N at right angles give 0.187 N, not their sum', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    const fig = await openFigure(page, 'fig-1-2a');
    const readout = fig.locator('.sim-readout');
    await expect.poll(() => inked(fig.locator('canvas'))).toBeGreaterThan(200);
    await expect(readout).toContainText('= 0.150 N');
    await expect(readout).toContainText('= 0.112 N');
    await expect(readout).toContainText('F = 0.187 N');
    await fig.getByRole('button', { name: 'חיבור ראש לזנב' }).click();
    await expect(fig.locator('.sim-tasks li').nth(1)).toHaveClass(/done/);
    expect((await progress(page)).tasks['fig-1-2a:tip-to-tail']).toBeTruthy();
    expect(errors).toEqual([]);
  });

  test('a symmetric pair: F_x is zero; flipping one charge zeroes F_y instead', async ({ page }) => {
    const fig = await openFigure(page, 'fig-1-2a');
    const readout = fig.locator('.sim-readout');
    await fig.getByRole('button', { name: 'זוג סימטרי' }).click();
    await expect(readout).toContainText('Fx = 0 N');
    await expect(readout).toContainText('F = 0.129 N');
    // select C with the keyboard (space cycles A → B → C), then set its charge to −3 μC
    const canvas = fig.locator('canvas');
    await canvas.focus();
    for (let i = 0; i < 3; i++) await canvas.press(' ');
    const slider = fig.locator('input[type=range]');
    await slider.evaluate((el: HTMLInputElement) => {
      el.value = '2';
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await expect(readout).toContainText('Fy = 0 N');
    await expect(readout).toContainText('F = 0.173 N');
    expect((await progress(page)).tasks['fig-1-2a:mirror-flip']).toBeTruthy();
  });

  test('on one line the forces on B subtract', async ({ page }) => {
    const fig = await openFigure(page, 'fig-1-2a');
    await fig.getByRole('button', { name: 'על קו אחד' }).click();
    const readout = fig.locator('.sim-readout');
    await expect(readout).toContainText('= 0.0892 N');
    await expect(readout).toContainText('= 0.0297 N');
    await expect(readout).toContainText('F = 0.0594 N');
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
    const predict = page.locator('[data-predict-id="pred-1-2"]');
    await predict.scrollIntoViewIfNeeded();
    await expect(predict).not.toHaveClass(/is-open/);
    const commit = predict.getByRole('button', { name: 'זה החיזוי שלי' });
    await expect(async () => {
      await predict.locator('label.q-choice').nth(3).click({ timeout: 2000 });
      await expect(commit).toBeEnabled({ timeout: 1000 });
    }).toPass({ timeout: 15000 });
    await commit.click();
    await expect(predict).toHaveClass(/is-open/);
    expect((await progress(page)).predictions['pred-1-2'].choice).toBe('3');
  });

  test('a check question: adding the magnitudes gets targeted feedback and its misconception', async ({ page }) => {
    await page.goto(LESSON);
    const q = page.locator('[data-qid="Q-1.2-line-three"]');
    await q.scrollIntoViewIfNeeded();
    const check = q.getByRole('button', { name: 'בדיקה · בטוחים', exact: true });
    await expect(async () => {
      await q.locator('input[type=text]').fill('3.15', { timeout: 2000 });
      await expect(check).toBeEnabled({ timeout: 1000 });
    }).toPass({ timeout: 15000 });
    await check.click();
    await expect(q.locator('.q-feedback')).toContainText('חיברתם את הגדלים');
    expect((await progress(page)).attempts.at(-1)).toMatchObject({
      qid: 'Q-1.2-line-three',
      correct: false,
      misconception: 'MC-1-scalar-superposition',
      lesson: '1.2',
    });
  });

  test('six worked examples and the workbook link', async ({ page }) => {
    await page.goto(LESSON);
    await expect(page.locator('[id^="ex-1-2-"]')).toHaveCount(6);
    await expect(page.locator('a[href$="/workbook/1-2/"]').first()).toBeVisible();
  });
});
