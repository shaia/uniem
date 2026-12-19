import { expect, test, type Locator, type Page } from '@playwright/test';
import { freezeSteps, inked, progress } from './helpers';

// Lesson 0.2, scalar and vector fields and coordinates: the field slice (0.2א), the top view of ŝ and φ̂ (0.2ב),
// the point in space (0.2ג), the predict flap, a <Check> question and the six worked examples.
const LESSON = '/lessons/0-2/';
const FIGS = ['fig-0-2a', 'fig-0-2b', 'fig-0-2c'];

const setRange = (page: Page, fig: string, index: number, value: number) =>
  page.locator(`#${fig} input[type=range]`).nth(index).evaluate((el: HTMLInputElement, v) => {
    el.value = String(v);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, value);

const taskDone = (page: Page, key: string) => expect.poll(async () => Boolean((await progress(page))?.tasks?.[key])).toBe(true);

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

test.describe('the field slice (0.2א)', () => {
  test('the pipe: the temperature depends on s only, the prediction and the level walk', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    const fig = await openFigure(page, 'fig-0-2a');
    const readout = fig.locator('.sim-readout');
    await expect.poll(() => inked(fig.locator('canvas'))).toBeGreaterThan(200);
    // A = (1, 0, 0) m
    await expect(fig.locator('[data-readout="value"]')).toContainText('32.6');
    // C = (−1, 0, 1.5) m: the same s, the same temperature; the walk along the pipe ticks the task
    await setRange(page, 'fig-0-2a', 1, 1.5);
    await expect(fig.locator('[data-readout="value"]')).toContainText('32.6');
    await taskDone(page, 'fig-0-2a:level-walk');
    await setRange(page, 'fig-0-2a', 0, -1);
    await expect(fig.locator('[data-readout="value"]')).toContainText('32.6');
    await expect(readout.locator('[data-readout="cyl"]')).toContainText('180°');
    // B = (0, 0, 1) m: on the pipe
    await setRange(page, 'fig-0-2a', 0, 0);
    await setRange(page, 'fig-0-2a', 1, 1);
    await expect(fig.locator('[data-readout="value"]')).toContainText('80');
    expect(errors).toEqual([]);
  });

  test('the point charge has one component in spherical coordinates; the uniform field loses E_r on the equator', async ({ page }) => {
    const fig = await openFigure(page, 'fig-0-2a');
    const comp = fig.locator('[data-readout="comp"]');
    await fig.getByRole('button', { name: 'מטען נקודתי' }).click();
    await setRange(page, 'fig-0-2a', 0, 1.2);
    await setRange(page, 'fig-0-2a', 1, 0.8);
    await expect(comp).toContainText('(3.6, 0, 2.4)');
    await expect(fig.locator('[data-readout="mag"]')).toContainText('4.32');
    await fig.getByRole('button', { name: 'כדוריות' }).click();
    await expect(comp).toContainText('(4.32, 0, 0)');
    await taskDone(page, 'fig-0-2a:one-component');
    await fig.getByRole('button', { name: 'שדה אחיד' }).click();
    await expect(comp).toContainText('(2.77, −4.16, 0)');
    await setRange(page, 'fig-0-2a', 1, 0);
    await expect(comp).toContainText('(0, −5, 0)');
    await taskDone(page, 'fig-0-2a:er-zero');
  });
});

test.describe('ŝ and φ̂ in the xy plane (0.2ב)', () => {
  test('φ̂ points down at φ = 180°, and the unit vectors do not change along a ray', async ({ page }) => {
    const fig = await openFigure(page, 'fig-0-2b');
    await expect.poll(() => inked(fig.locator('canvas'))).toBeGreaterThan(200);
    await expect(fig.locator('[data-readout="polar"]')).toContainText('s = 1.5 m');
    await setRange(page, 'fig-0-2b', 1, 180);
    await taskDone(page, 'fig-0-2b:theta-down');
    await setRange(page, 'fig-0-2b', 0, 0.6);
    await setRange(page, 'fig-0-2b', 0, 1.5);
    await taskDone(page, 'fig-0-2b:ray');
  });
});

test.describe('a point in space (0.2ג)', () => {
  test('the equator ticks θ = 90°, and s, z set to the spherical point tick the same point', async ({ page }) => {
    const fig = await openFigure(page, 'fig-0-2c');
    await expect.poll(() => inked(fig.locator('canvas'))).toBeGreaterThan(200);
    await expect(fig.locator('[data-readout="sph"]')).toContainText('(r, θ, φ) = (1.4 m, 55°, 40°)');
    await setRange(page, 'fig-0-2c', 1, 90);
    await taskDone(page, 'fig-0-2c:theta-equator');
    // back to θ = 55°: s = 1.4 sin 55° = 1.15 m, z = 1.4 cos 55° = 0.80 m
    await setRange(page, 'fig-0-2c', 1, 55);
    await fig.getByRole('button', { name: 'גליליות' }).click();
    await setRange(page, 'fig-0-2c', 0, 1.15);
    await setRange(page, 'fig-0-2c', 1, 0.8);
    await taskDone(page, 'fig-0-2c:same-point');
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
    const predict = page.locator('[data-predict-id="pred-0-2"]');
    await predict.scrollIntoViewIfNeeded();
    await expect(predict).not.toHaveClass(/is-open/);
    const commit = predict.getByRole('button', { name: 'זה החיזוי שלי' });
    await expect(async () => {
      await predict.locator('label.q-choice').nth(0).click({ timeout: 2000 });
      await expect(commit).toBeEnabled({ timeout: 1000 });
    }).toPass({ timeout: 15000 });
    await commit.click();
    await expect(predict).toHaveClass(/is-open/);
    expect((await progress(page)).predictions['pred-0-2'].choice).toBe('0');
  });

  test('a check question: θ measured from the equator gets targeted feedback and its misconception', async ({ page }) => {
    await page.goto(LESSON);
    const q = page.locator('[data-qid="Q-0.2-spherical-theta"]');
    await q.scrollIntoViewIfNeeded();
    const check = q.getByRole('button', { name: 'בדיקה · בטוחים', exact: true });
    await expect(async () => {
      await q.locator('input[type=text]').fill('67.4', { timeout: 2000 });
      await expect(check).toBeEnabled({ timeout: 1000 });
    }).toPass({ timeout: 15000 });
    await check.click();
    await expect(q.locator('.q-feedback')).toContainText('כמו קו רוחב');
    expect((await progress(page)).attempts.at(-1)).toMatchObject({
      qid: 'Q-0.2-spherical-theta',
      correct: false,
      misconception: 'MC-0-theta-from-equator',
      lesson: '0.2',
    });
  });

  test('six worked examples, the anchors later lessons link to, and the workbook link', async ({ page }) => {
    await page.goto(LESSON);
    await expect(page.locator('[id^="ex-0-2-"]')).toHaveCount(6);
    for (const id of ['scalar-field', 'vector-field', 'cylindrical', 'spherical', 'unit-vectors', 'components', 'symmetry']) {
      await expect(page.locator(`#${id}`)).toHaveCount(1);
    }
    await expect(page.locator('a[href$="/workbook/0-2/"]').first()).toBeVisible();
  });
});
