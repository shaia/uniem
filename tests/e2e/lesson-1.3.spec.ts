import { expect, test, type Locator, type Page } from '@playwright/test';
import { freezeSteps, inked, progress } from './helpers';

// Lesson 1.3, the electric field and field lines: the test-charge figure (1.3א), the field-line figure (1.3ב) with its
// null point, far view and released charge, the predict flap, a <Check> question, the notebook links and the six
// worked examples.
const LESSON = '/lessons/1-3/';
const FIGS = ['fig-1-3a', 'fig-1-3b'];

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

test.describe('a test charge measures the field (1.3א)', () => {
  test('doubling q₀ doubles F and leaves E; a negative q₀ flips F', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    const fig = await openFigure(page, 'fig-1-3a');
    const readout = fig.locator('.sim-readout');
    await expect.poll(() => inked(fig.locator('canvas'))).toBeGreaterThan(200);
    // +2 μC at (−25, 0) cm, the probe at (35, 30) cm: E = 4.00·10⁴ N/C, F on 1 nC = 4.00·10⁻⁵ N
    await expect(readout).toContainText('4·10⁴ N/C');
    await expect(readout).toContainText('4·10⁻⁵ N');
    // the q₀ slider runs over −4…−1, +1…+4 nC; index 5 is +2 nC
    await setRange(page, 'fig-1-3a', 0, 5);
    await expect(readout).toContainText('7.99·10⁻⁵ N');
    await expect(readout).toContainText('4·10⁴ N/C');
    // index 2 is −2 nC
    await setRange(page, 'fig-1-3a', 0, 2);
    await expect.poll(async () => (await progress(page)).tasks['fig-1-3a:negative-q0']).toBeTruthy();
    expect((await progress(page)).tasks['fig-1-3a:double-q0']).toBeTruthy();
    expect(errors).toEqual([]);
  });
});

test.describe('field lines (1.3ב)', () => {
  test('line counts follow the charge; the null point of +2 and −1 lies beyond the −1', async ({ page }) => {
    const fig = await openFigure(page, 'fig-1-3b');
    const readout = fig.locator('.sim-readout');
    await expect.poll(() => inked(fig.locator('canvas'))).toBeGreaterThan(200);
    await expect(readout).toContainText('+2 μC: 12');
    await fig.getByRole('button', { name: '+2 ו־−1' }).click();
    await expect(readout).toContainText('−1 μC: 6');
    // the probe starts at (20, 40) cm; the null point is at (49.5, 0) cm: move it there with the keyboard
    await fig.getByRole('button', { name: 'מטען בוחן' }).click();
    const canvas = fig.locator('canvas');
    await canvas.focus();
    await page.keyboard.press('Space'); // selects the probe
    for (let i = 0; i < 3; i++) await page.keyboard.press('Shift+ArrowRight');
    for (let i = 0; i < 4; i++) await page.keyboard.press('Shift+ArrowDown');
    await expect.poll(async () => (await progress(page)).tasks['fig-1-3b:find-null']).toBeTruthy();
  });

  test('a charge released on a curved line leaves it; the far view counts', async ({ page }) => {
    const fig = await openFigure(page, 'fig-1-3b');
    await fig.getByRole('button', { name: 'זוג מנוגד' }).click();
    await fig.getByRole('button', { name: 'מטען בוחן' }).click();
    await fig.getByRole('button', { name: 'שחררו מטען חיובי ממנוחה' }).click();
    await expect(fig.locator('.sim-readout')).toContainText('מתרחקים עד');
    await fig.getByRole('button', { name: 'החזירו את מטען הבוחן' }).click();
    await fig.getByRole('button', { name: 'שני מטענים זהים' }).click();
    await fig.getByRole('button', { name: 'מבט מרחוק' }).click();
    await expect.poll(() => inked(fig.locator('canvas'))).toBeGreaterThan(200);
    await expect.poll(async () => (await progress(page)).tasks['fig-1-3b:release']).toBeTruthy();
    await expect.poll(async () => (await progress(page)).tasks['fig-1-3b:zoom-out']).toBeTruthy();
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
    const predict = page.locator('[data-predict-id="pred-1-3"]');
    await predict.scrollIntoViewIfNeeded();
    await expect(predict).not.toHaveClass(/is-open/);
    const commit = predict.getByRole('button', { name: 'זה החיזוי שלי' });
    await expect(async () => {
      await predict.locator('label.q-choice').nth(0).click({ timeout: 2000 });
      await expect(commit).toBeEnabled({ timeout: 1000 });
    }).toPass({ timeout: 15000 });
    await commit.click();
    await expect(predict).toHaveClass(/is-open/);
    expect((await progress(page)).predictions['pred-1-3'].choice).toBe('0');
  });

  test('a check question: a null point between opposite charges gets targeted feedback and its misconception', async ({ page }) => {
    await page.goto(LESSON);
    const q = page.locator('[data-qid="Q-1.3-null-point"]');
    await q.scrollIntoViewIfNeeded();
    const check = q.getByRole('button', { name: 'בדיקה · בטוחים', exact: true });
    await expect(async () => {
      await q.locator('input[type=text]').fill('6.67', { timeout: 2000 });
      await expect(check).toBeEnabled({ timeout: 1000 });
    }).toPass({ timeout: 15000 });
    await check.click();
    await expect(q.locator('.q-feedback')).toContainText('פתרתם את השוויון בין המטענים');
    expect((await progress(page)).attempts.at(-1)).toMatchObject({
      qid: 'Q-1.3-null-point',
      correct: false,
      misconception: 'MC-1-null-point-between',
      lesson: '1.3',
    });
  });

  test('six worked examples, the notebook links, and the workbook link', async ({ page }) => {
    await page.goto(LESSON);
    await expect(page.locator('[id^="ex-1-3-"]')).toHaveCount(6);
    const nb = page.locator('#notebook-1-3');
    await expect(nb.getByRole('link', { name: 'הורדת המחברת' })).toHaveAttribute('href', /notebooks\/ch1\/1-3-field-lines\.ipynb$/);
    await expect(nb.getByRole('link', { name: 'פתיחה ב־Colab' })).toHaveAttribute(
      'href',
      'https://colab.research.google.com/github/shaia/uniem/blob/master/public/notebooks/ch1/1-3-field-lines.ipynb',
    );
    const res = await page.request.get((await nb.getByRole('link', { name: 'הורדת המחברת' }).getAttribute('href')) ?? '');
    expect(res.status()).toBe(200);
    expect((await res.json()).nbformat).toBe(4);
    await expect(page.locator('a[href$="/workbook/1-3/"]').first()).toBeVisible();
  });
});
