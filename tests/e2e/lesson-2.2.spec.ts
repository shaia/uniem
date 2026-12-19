import { expect, test, type Locator, type Page } from '@playwright/test';
import { freezeSteps, inked, progress } from './helpers';

// Lesson 2.2, Gauss's law in integral form: the 3D figure (2.2א), the closed surface in a slice (2.2ב), the
// predict flap, a <Check> question, the notebook links and the six worked examples.
const LESSON = '/lessons/2-2/';
const FIGS = ['fig-2-2a', 'fig-2-2b'];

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

test.describe('Gauss in space (2.2א)', () => {
  test('the flux is q/ε₀ wherever the charge is inside, for a sphere of any size and for a cube; zero outside', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    const fig = await openFigure(page, 'fig-2-2a');
    const readout = fig.locator('.sim-readout');
    await expect(fig.locator('canvas')).toHaveAttribute('data-view', '3d');
    await setRange(page, 'fig-2-2a', 1, 0);
    await expect(readout).toContainText('בתוך המשטח');
    await expect(readout).toContainText('יוצאים 72');
    await expect(readout).toContainText('2.26·10⁵');
    // the prediction: off centre, still inside, the same flux
    await setRange(page, 'fig-2-2a', 1, 40);
    await expect(readout).toContainText('בתוך המשטח');
    await expect(readout).toContainText('2.26·10⁵');
    // a bigger and a smaller sphere
    await setRange(page, 'fig-2-2a', 1, 0);
    await setRange(page, 'fig-2-2a', 0, 95);
    await expect(readout).toContainText('2.26·10⁵');
    await setRange(page, 'fig-2-2a', 0, 35);
    await expect(readout).toContainText('2.26·10⁵');
    await expect(fig.locator('.sim-tasks li').first()).toHaveClass(/done/);
    await setRange(page, 'fig-2-2a', 0, 55);
    await fig.getByRole('button', { name: 'קובייה' }).click();
    await expect(readout).toContainText('2.26·10⁵');
    await setRange(page, 'fig-2-2a', 1, 120);
    await expect(readout).toContainText('מחוץ למשטח');
    await expect(readout).toContainText('= 0 N·m²/C');
    expect((await progress(page)).tasks['fig-2-2a:resize']).toBeTruthy();
    expect(errors).toEqual([]);
  });

  test('still mode shows the 2D cross-section with 24 lines', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('uniem:settings', JSON.stringify({ still: true, theme: 'auto' })));
    await page.goto(LESSON);
    const fig = page.locator('#fig-2-2a');
    await fig.scrollIntoViewIfNeeded();
    await expect(fig.locator('canvas')).toHaveAttribute('data-view', '2d');
    await expect.poll(() => inked(fig.locator('canvas'))).toBeGreaterThan(200);
    await freezeSteps(page);
    await setRange(page, 'fig-2-2a', 1, 0);
    await expect(fig.locator('.sim-readout')).toContainText('יוצאים 24');
  });
});

test.describe('a closed surface in a slice (2.2ב)', () => {
  test('the net count follows the enclosed charge: inside, outside, and an opposite pair', async ({ page }) => {
    const fig = await openFigure(page, 'fig-2-2b');
    const readout = fig.locator('.sim-readout');
    await expect.poll(() => inked(fig.locator('canvas'))).toBeGreaterThan(200);
    await fig.getByRole('button', { name: 'מטען אחד' }).click();
    await fig.getByRole('button', { name: 'עיגול' }).click();
    await expect(readout).toContainText('נטו 8');
    await expect(readout).toContainText('= 2.26·10⁵ N');
    await fig.getByRole('button', { name: 'מטען מחוץ למשטח' }).click();
    await expect(readout).toContainText('= 0 N·m²/C');
    await fig.getByRole('button', { name: 'שני מטענים מנוגדים' }).click();
    await expect(readout).toContainText('נטו 0');
    await expect(readout).toContainText('= 0 N·m²/C');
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
    const predict = page.locator('[data-predict-id="pred-2-2"]');
    await predict.scrollIntoViewIfNeeded();
    await expect(predict).not.toHaveClass(/is-open/);
    const commit = predict.getByRole('button', { name: 'זה החיזוי שלי' });
    await expect(async () => {
      await predict.locator('label.q-choice').nth(2).click({ timeout: 2000 });
      await expect(commit).toBeEnabled({ timeout: 1000 });
    }).toPass({ timeout: 15000 });
    await commit.click();
    await expect(predict).toHaveClass(/is-open/);
    expect((await progress(page)).predictions['pred-2-2'].choice).toBe('2');
  });

  test('a check question: counting the whole rod gets targeted feedback and its misconception', async ({ page }) => {
    await page.goto(LESSON);
    const q = page.locator('[data-qid="Q-2.2-rod-through-sphere"]');
    await q.scrollIntoViewIfNeeded();
    const check = q.getByRole('button', { name: 'בדיקה · בטוחים', exact: true });
    await expect(async () => {
      await q.locator('input[type=text]').fill('904', { timeout: 2000 });
      await expect(check).toBeEnabled({ timeout: 1000 });
    }).toPass({ timeout: 15000 });
    await check.click();
    await expect(q.locator('.q-feedback')).toContainText('כאילו כל המוט');
    expect((await progress(page)).attempts.at(-1)).toMatchObject({
      qid: 'Q-2.2-rod-through-sphere',
      correct: false,
      misconception: 'MC-2-enclosed-is-total-charge',
      lesson: '2.2',
    });
  });

  test('six worked examples, the notebook links, and the workbook link', async ({ page }) => {
    await page.goto(LESSON);
    await expect(page.locator('[id^="ex-2-2-"]')).toHaveCount(6);
    const nb = page.locator('#notebook-2-2');
    await expect(nb.getByRole('link', { name: 'הורדת המחברת' })).toHaveAttribute('href', /notebooks\/ch2\/2-2-gauss-flux\.ipynb$/);
    await expect(nb.getByRole('link', { name: 'פתיחה ב־Colab' })).toHaveAttribute(
      'href',
      'https://colab.research.google.com/github/shaia/uniem/blob/master/public/notebooks/ch2/2-2-gauss-flux.ipynb',
    );
    const res = await page.request.get(await nb.getByRole('link', { name: 'הורדת המחברת' }).getAttribute('href') ?? '');
    expect(res.status()).toBe(200);
    expect((await res.json()).nbformat).toBe(4);
    await expect(page.locator('a[href$="/workbook/2-2/"]').first()).toBeVisible();
  });
});
