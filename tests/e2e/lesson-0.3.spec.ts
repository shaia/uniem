import { expect, test, type Locator, type Page } from '@playwright/test';
import { freezeSteps, progress } from './helpers';

// Lesson 0.3, line, surface and volume integrals: the area and volume elements (0.3א, ElementBuilder), the line
// integral along a path (0.3ב, WorkPath in its 'line' flavour), the predict flap, a <Check> question, the six worked
// examples, the anchors later lessons link to and the workbook link. Numbers: .scratch/ch0/0-3/lesson.ts.
const LESSON = '/lessons/0-3/';
const FIGS = ['fig-0-3b', 'fig-0-3a'];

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

const task = (page: Page, key: string) => expect.poll(async () => ((await progress(page)) ?? { tasks: {} }).tasks?.[key]);

test.describe('the line integral (0.3ב)', () => {
  test('the chord sum converges to the integral, and the straight line between the same ends gives zero', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    const fig = await openFigure(page, 'fig-0-3b');
    const r = (k: string) => fig.locator(`[data-readout="${k}"]`);
    // F = (y, 2x) on the curve with its handle at (0, 1.2): I = −2.40; the straight line from A to B: 0
    await expect(r('W')).toContainText('−2.40');
    await expect(r('Wline')).toContainText('0.00');
    // 64 chords: −2.399, within 0.05% of the integral
    await setRange(page, 'fig-0-3b', 0, 64);
    await expect(r('sum')).toContainText('−2.40');
    await task(page, 'fig-0-3b:segments').toBeTruthy();
    // the straight path between the same ends
    await fig.getByRole('button', { name: 'קטע ישר' }).click();
    await expect(r('W')).toContainText('0.00');
    expect(errors).toEqual([]);
  });
});

test.describe('area and volume elements (0.3א)', () => {
  test('the disc patch: s ds dφ is the area, ds dφ is not', async ({ page }) => {
    const fig = await openFigure(page, 'fig-0-3a');
    const r = (k: string) => fig.locator(`[data-readout="${k}"]`);
    await expect(r('exact')).toContainText('0.0445');
    await expect(r('element')).toContainText('0.0367');
    await expect(r('nojac')).toContainText('0.105');
  });

  test('the prediction: the band between 60° and 120° is half the sphere, a third of the angles', async ({ page }) => {
    const fig = await openFigure(page, 'fig-0-3a');
    await fig.getByRole('button', { name: 'פני כדור' }).click();
    await setRange(page, 'fig-0-3a', 0, 60);
    await setRange(page, 'fig-0-3a', 1, 120);
    await expect(fig.locator('[data-readout="fraction"]')).toContainText('0.500');
    await expect(fig.locator('[data-readout="angle"]')).toContainText('0.333');
    await task(page, 'fig-0-3a:tropics').toBeTruthy();
    // 20 strips or more
    await setRange(page, 'fig-0-3a', 2, 20);
    await task(page, 'fig-0-3a:strips').toBeTruthy();
  });

  test('the spherical box: the smallest box is within 4% of r² sin θ dr dθ dφ; the cylinder box grows with s', async ({ page }) => {
    const fig = await openFigure(page, 'fig-0-3a');
    await fig.getByRole('button', { name: 'כדור מלא' }).click();
    await expect(fig.locator('[data-readout="exact"]')).toContainText('1.56');
    await setRange(page, 'fig-0-3a', 2, 0.02);
    await expect(fig.locator('[data-readout="exact"]')).toContainText('1.03');
    await task(page, 'fig-0-3a:small').toBeTruthy();
    await setRange(page, 'fig-0-3a', 1, 10);
    await task(page, 'fig-0-3a:pole').toBeTruthy();
    // the box stops at θ = 180° − d instead of folding over the south pole: the ratio stays near 1
    await setRange(page, 'fig-0-3a', 1, 175);
    await expect(fig.locator('[data-readout="exact"]')).not.toContainText('−');
    // the small box reads as a small number, never as 0
    await expect(fig.locator('[data-readout="dV"]')).not.toContainText('= 0 ');
    // the box size is shared by both scenes: back to its starting size before the cylinder
    await setRange(page, 'fig-0-3a', 2, 0.3);
    await fig.getByRole('button', { name: 'גליל' }).click();
    await expect(fig.locator('[data-readout="dV"]')).toContainText('0.0135');
    await setRange(page, 'fig-0-3a', 0, 1.0);
    await expect(fig.locator('[data-readout="dV"]')).toContainText('0.027');
    await task(page, 'fig-0-3a:cyl-far').toBeTruthy();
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
    const predict = page.locator('[data-predict-id="pred-0-3"]');
    await predict.scrollIntoViewIfNeeded();
    await expect(predict).not.toHaveClass(/is-open/);
    const commit = predict.getByRole('button', { name: 'זה החיזוי שלי' });
    await expect(async () => {
      await predict.locator('label.q-choice').nth(0).click({ timeout: 2000 });
      await expect(commit).toBeEnabled({ timeout: 1000 });
    }).toPass({ timeout: 15000 });
    await commit.click();
    await expect(predict).toHaveClass(/is-open/);
    expect((await progress(page)).predictions['pred-0-3'].choice).toBe('0');
  });

  test('a check question: dropping r² from the volume element gets targeted feedback and its misconception', async ({ page }) => {
    await page.goto(LESSON);
    const q = page.locator('[data-qid="Q-0.3-nonuniform-ball"]');
    await q.scrollIntoViewIfNeeded();
    const check = q.getByRole('button', { name: 'בדיקה · בטוחים', exact: true });
    await expect(async () => {
      await q.locator('input[type=text]').fill('1885', { timeout: 2000 });
      await expect(check).toBeEnabled({ timeout: 1000 });
    }).toPass({ timeout: 15000 });
    await check.click();
    await expect(q.locator('.q-feedback')).toContainText('אינו נפח');
    expect((await progress(page)).attempts.at(-1)).toMatchObject({
      qid: 'Q-0.3-nonuniform-ball',
      correct: false,
      misconception: 'MC-0-area-element-no-jacobian',
      lesson: '0.3',
    });
  });

  test('six worked examples, the anchors later lessons link to, and the workbook link', async ({ page }) => {
    await page.goto(LESSON);
    await expect(page.locator('[id^="ex-0-3-"]')).toHaveCount(6);
    for (const id of [
      'line-integral',
      'parametrization',
      'path-dependence',
      'scalar-line',
      'area-element',
      'iterated',
      'surface-integral',
      'volume-element',
      'volume-integral',
      'dot-product',
      'path-not-ends',
      'no-bare-angles',
    ]) {
      await expect(page.locator(`[id="${id}"]`)).toHaveCount(1);
    }
    await expect(page.locator('a[href$="/workbook/0-3/"]').first()).toBeVisible();
  });
});
