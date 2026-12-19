import { expect, test, type Locator, type Page } from '@playwright/test';
import { freezeSteps, inked, progress } from './helpers';

// Lesson 0.5, numerical tools: the stepped proton (0.5א, ODELab mode 'charge'), the Riemann sums of a point charge's
// field (0.5ב), the predict flap, a <Check> question, the six worked examples and the workbook link.
// Numbers: .scratch/ch0/0-5/lesson.ts (sci() formatting: .scratch/ch0/0-5/e2e.ts).
const LESSON = '/lessons/0-5/';
const FIGS = ['fig-0-5a', 'fig-0-5b'];

const setRange = (page: Page, fig: string, index: number, value: number) =>
  page.locator(`#${fig} input[type=range]`).nth(index).evaluate((el: HTMLInputElement, v) => {
    el.value = String(v);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, value);

const task = (page: Page, id: string) => async () => (await progress(page))?.tasks?.[id];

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

test.describe('the stepped proton (0.5א)', () => {
  test('between the plates: Euler lags by 1/N, RK4 is exact even in one step', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    const fig = await openFigure(page, 'fig-0-5a');
    await expect.poll(() => inked(fig.locator('canvas'))).toBeGreaterThan(200);
    // N = 4 across 5 cm at 1.0e5 m/s: Δt = 125 ns; exact deflection −12.0 mm, Euler −8.98 mm (25%)
    await expect(fig.locator('[data-readout="steps"]')).toContainText('N = 4');
    await expect(fig.locator('[data-readout="steps"]')).toContainText('Δt = 125 ns');
    await expect(fig.locator('[data-readout="exact"]')).toContainText('−12 mm');
    await expect(fig.locator('[data-readout="euler"]')).toContainText('y = −8.98 mm');
    await expect(fig.locator('[data-readout="euler"]')).toContainText('25%');
    // doubling twice: 8 then 16 steps (k = 3, 4); the error halves each time
    await setRange(page, 'fig-0-5a', 0, 3);
    await setRange(page, 'fig-0-5a', 0, 4);
    await expect(fig.locator('[data-readout="euler"]')).toContainText('6.3%');
    await expect.poll(task(page, 'fig-0-5a:euler-halve')).toBeTruthy();
    // one step: Euler does not move down at all, RK4 lands on the parabola
    await setRange(page, 'fig-0-5a', 0, 0);
    await expect(fig.locator('[data-readout="euler"]')).toContainText('100%');
    await expect(fig.locator('[data-readout="rk4"]')).toContainText('y = −12 mm');
    await expect.poll(task(page, 'fig-0-5a:rk4-one')).toBeTruthy();
    expect(errors).toEqual([]);
  });

  test('in B: Euler gains energy every step, RK4 converges 16-fold per doubling', async ({ page }) => {
    const fig = await openFigure(page, 'fig-0-5a');
    await fig.getByRole('button', { name: 'שדה מגנטי' }).click();
    // 64 steps a turn, one turn: Euler K/K₀ = 1.85, miss 0.36R; RK4 miss 4.9·10⁻⁶R
    await expect(fig.locator('[data-readout="steps"]')).toContainText('N = 64');
    await expect(fig.locator('[data-readout="steps"]')).toContainText('ωΔt = 0.0982');
    await expect(fig.locator('[data-readout="exact"]')).toContainText('R = 1.04 cm');
    await expect(fig.locator('[data-readout="euler"]')).toContainText('K/K₀ = 1.85');
    await expect(fig.locator('[data-readout="rk4"]')).toContainText('4.9·10⁻⁶R');
    // the scene change alone ticks nothing
    expect(await task(page, 'fig-0-5a:spiral')()).toBeFalsy();
    // 16 then 32 steps a turn (k = 4, 5): RK4 1.2·10⁻³R → 7.8·10⁻⁵R; Euler at 32 steps: K/K₀ = 3.36
    await setRange(page, 'fig-0-5a', 0, 4);
    await expect(fig.locator('[data-readout="rk4"]')).toContainText('1.2·10⁻³R');
    await setRange(page, 'fig-0-5a', 0, 5);
    await expect(fig.locator('[data-readout="rk4"]')).toContainText('7.8·10⁻⁵R');
    await expect(fig.locator('[data-readout="euler"]')).toContainText('K/K₀ = 3.36');
    await expect.poll(task(page, 'fig-0-5a:rk4-sixteen')).toBeTruthy();
    await expect.poll(task(page, 'fig-0-5a:spiral')).toBeTruthy();
    await expect.poll(() => inked(fig.locator('canvas'))).toBeGreaterThan(200);
  });
});

test.describe('the Riemann sums of the field (0.5ב)', () => {
  test('left sums are first order, midpoint sums second order; both tasks tick on the reader’s doublings', async ({ page }) => {
    const fig = await openFigure(page, 'fig-0-5b');
    const sum = fig.locator('[data-readout="sum"]');
    // kq(1/0.1 − 1/0.5) = 71.9; left sum with 8 pieces 97.1 (shown to 3 figures without trailing zeros: 97)
    await expect(fig.locator('[data-readout="exact"]')).toContainText('71.9');
    await expect(sum).toContainText('Σ EΔx = 97');
    await setRange(page, 'fig-0-5b', 0, 16);
    await expect(sum).toContainText('83.6');
    await setRange(page, 'fig-0-5b', 0, 8);
    await expect.poll(task(page, 'fig-0-5b:field-left')).toBeTruthy();
    await fig.getByRole('button', { name: 'באמצע' }).click();
    await expect(sum).toContainText('70.2');
    await setRange(page, 'fig-0-5b', 0, 16);
    await expect(sum).toContainText('71.5');
    await setRange(page, 'fig-0-5b', 0, 8);
    await expect.poll(task(page, 'fig-0-5b:field-mid')).toBeTruthy();
    await fig.getByRole('button', { name: 'טרפז' }).click();
    await expect(sum).toContainText('75.5');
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
    const predict = page.locator('[data-predict-id="pred-0-5"]');
    await predict.scrollIntoViewIfNeeded();
    await expect(predict).not.toHaveClass(/is-open/);
    const commit = predict.getByRole('button', { name: 'זה החיזוי שלי' });
    await expect(async () => {
      await predict.locator('label.q-choice').nth(0).click({ timeout: 2000 });
      await expect(commit).toBeEnabled({ timeout: 1000 });
    }).toPass({ timeout: 15000 });
    await commit.click();
    await expect(predict).toHaveClass(/is-open/);
    expect((await progress(page)).predictions['pred-0-5'].choice).toBe('0');
  });

  test('a check question: dividing by 4 for a second-order method gets targeted feedback and its misconception', async ({ page }) => {
    await page.goto(LESSON);
    const q = page.locator('[data-qid="Q-0.5-central-scaling"]');
    await q.scrollIntoViewIfNeeded();
    const check = q.getByRole('button', { name: 'בדיקה · בטוחים', exact: true });
    await expect(async () => {
      await q.locator('input[type=text]').fill('1.0e-3', { timeout: 2000 });
      await expect(check).toBeEnabled({ timeout: 1000 });
    }).toPass({ timeout: 15000 });
    await check.click();
    await expect(q.locator('.q-feedback')).toContainText('הפרש מרכזי');
    expect((await progress(page)).attempts.at(-1)).toMatchObject({
      qid: 'Q-0.5-central-scaling',
      correct: false,
      misconception: 'MC-0-error-always-linear-in-step',
      lesson: '0.5',
    });
  });

  test('six worked examples, the notebook and the workbook link', async ({ page }) => {
    await page.goto(LESSON);
    await expect(page.locator('[id^="ex-0-5-"]')).toHaveCount(6);
    await expect(page.locator('a[href$="0-5-numerical-tools.ipynb"]').first()).toBeVisible();
    await expect(page.locator('a[href$="/workbook/0-5/"]').first()).toBeVisible();
  });
});
