import { expect, test, type Locator, type Page } from '@playwright/test';
import { freezeSteps, inked, progress } from './helpers';

// Lesson 2.4, a charged sheet and the jump of the field: one sheet in an external field (2.4א), two and three plates
// (2.4ב), the predict flap, a <Check> question and the six worked examples.
const LESSON = '/lessons/2-4/';
const FIGS = ['fig-2-4a', 'fig-2-4b'];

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

test.describe('one sheet in an external field (2.4א)', () => {
  // sliders of 2.4א, in order: σ, E₀, the angle of E₀, the probe
  test('the normal component jumps by σ/ε₀ whatever the external field; the parallel one does not jump', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    const fig = await openFigure(page, 'fig-2-4a');
    const readout = fig.locator('.sim-readout');
    await expect.poll(() => inked(fig.locator('canvas'))).toBeGreaterThan(200);
    await expect(readout).toContainText('E⊥ = 1.13·10⁵ N/C');
    await fig.getByRole('button', { name: 'קופסת גאוס' }).click();
    await expect(readout).toContainText('ΔE⊥ = 2.26·10⁵ N/C');
    await expect(readout).toContainText('σ/ε₀ = 2.26·10⁵ N/C');
    // an external field normal to the sheet: the two sides differ, the jump does not
    await setRange(page, 'fig-2-4a', 1, 200000);
    await expect(readout).toContainText('E⊥ = 3.13·10⁵ N/C');
    await expect(readout).toContainText('ΔE⊥ = 2.26·10⁵ N/C');
    await expect.poll(async () => (await progress(page)).tasks['fig-2-4a:jump-external']).toBeTruthy();
    // tilted: the parallel component is the same on both sides
    await setRange(page, 'fig-2-4a', 2, 45);
    await expect(readout).toContainText('E∥ = 1.41·10⁵ N/C');
    await expect(readout).toContainText('E⊥ = 2.54·10⁵ N/C');
    await setRange(page, 'fig-2-4a', 3, -0.45);
    await expect(readout).toContainText('E⊥ = 2.84·10⁴ N/C');
    await expect(readout).toContainText('E∥ = 1.41·10⁵ N/C');
    await expect.poll(async () => (await progress(page)).tasks['fig-2-4a:cross-tilted']).toBeTruthy();
    // a negative sheet: the jump takes the sign of σ
    await setRange(page, 'fig-2-4a', 0, -3);
    await expect(readout).toContainText('ΔE⊥ = -3.39·10⁵ N/C');
    await expect.poll(async () => (await progress(page)).tasks['fig-2-4a:jump-sigma']).toBeTruthy();
    expect(errors).toEqual([]);
  });

  test('a probe on the sheet itself reads no value', async ({ page }) => {
    const fig = await openFigure(page, 'fig-2-4a');
    await setRange(page, 'fig-2-4a', 3, 0);
    await expect(fig.locator('.sim-readout')).toContainText('על הלוח');
  });
});

test.describe('two plates, three regions (2.4ב)', () => {
  // sliders of 2.4ב, in order: σ₁, σ₂, the probe
  test('opposite plates: field only between; equal plates: field only outside', async ({ page }) => {
    const fig = await openFigure(page, 'fig-2-4b');
    const readout = fig.locator('.sim-readout');
    await expect.poll(() => inked(fig.locator('canvas'))).toBeGreaterThan(200);
    await expect(readout).toContainText('בין הלוחות: E⊥ = 2.26·10⁵ N/C');
    await expect(readout).toContainText('מימין ללוחות: E⊥ = 0');
    await setRange(page, 'fig-2-4b', 2, -0.6);
    await expect.poll(async () => (await progress(page)).tasks['fig-2-4b:outside-zero']).toBeTruthy();
    // unequal plates: a field outside, from the total charge
    await setRange(page, 'fig-2-4b', 1, -1);
    await expect(readout).toContainText('משמאל ללוחות: E⊥ = 5.65·10⁴ N/C');
    await expect.poll(async () => (await progress(page)).tasks['fig-2-4b:outside-nonzero']).toBeTruthy();
    // equal and positive: nothing between
    await setRange(page, 'fig-2-4b', 1, 2);
    await setRange(page, 'fig-2-4b', 2, 0);
    await expect(readout).toContainText('בין הלוחות: E⊥ = 0');
    await expect(readout).toContainText('מימין ללוחות: E⊥ = 2.26·10⁵ N/C');
    await expect.poll(async () => (await progress(page)).tasks['fig-2-4b:same-between']).toBeTruthy();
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
    const predict = page.locator('[data-predict-id="pred-2-4"]');
    await predict.scrollIntoViewIfNeeded();
    await expect(predict).not.toHaveClass(/is-open/);
    const commit = predict.getByRole('button', { name: 'זה החיזוי שלי' });
    await expect(async () => {
      await predict.locator('label.q-choice').nth(2).click({ timeout: 2000 });
      await expect(commit).toBeEnabled({ timeout: 1000 });
    }).toPass({ timeout: 15000 });
    await commit.click();
    await expect(predict).toHaveClass(/is-open/);
    expect((await progress(page)).predictions['pred-2-4'].choice).toBe('2');
  });

  test('a check question: zero outside unequal plates gets targeted feedback and its misconception', async ({ page }) => {
    await page.goto(LESSON);
    const q = page.locator('[data-qid="Q-2.4-unequal-plates"]');
    await q.scrollIntoViewIfNeeded();
    const check = q.getByRole('button', { name: 'בדיקה · בטוחים', exact: true });
    await expect(async () => {
      await q.locator('input[type=text]').fill('0', { timeout: 2000 });
      await expect(check).toBeEnabled({ timeout: 1000 });
    }).toPass({ timeout: 15000 });
    await check.click();
    await expect(q.locator('.q-feedback')).toContainText('שווים ומנוגדים');
    expect((await progress(page)).attempts.at(-1)).toMatchObject({
      qid: 'Q-2.4-unequal-plates',
      correct: false,
      misconception: 'MC-2-plates-outside-always-zero',
      lesson: '2.4',
    });
  });

  test('six worked examples and the workbook link', async ({ page }) => {
    await page.goto(LESSON);
    await expect(page.locator('[id^="ex-2-4-"]')).toHaveCount(6);
    await expect(page.locator('a[href$="/workbook/2-4/"]').first()).toBeVisible();
  });
});
