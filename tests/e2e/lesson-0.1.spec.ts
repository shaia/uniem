import { expect, test, type Locator, type Page } from '@playwright/test';
import { freezeSteps, progress } from './helpers';

// Lesson 0.1, the forces of nature and electric charge: the force-scale plot (0.1א), rubbing (0.1ב), the electroscope
// (0.1ג), the predict flap, a <Check> question and the six worked examples.
const LESSON = '/lessons/0-1/';
const FIGS = ['fig-0-1a', 'fig-0-1b', 'fig-0-1c'];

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

test.describe('electricity and gravity across distances (0.1א)', () => {
  test('the ratio is the same at every distance, and the learner ticks the sweep and the pairs', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    const fig = await openFigure(page, 'fig-0-1a');
    const readout = fig.locator('.sim-readout');
    await expect(readout).toContainText('F_e/F_g = 1.24·10³⁶');
    await expect(readout).toContainText('F_e = 230 N');
    for (const v of [-10, 0, 10, 20]) {
      await setRange(page, 'fig-0-1a', 0, v);
      await expect(readout).toContainText('F_e/F_g = 1.24·10³⁶');
    }
    await expect.poll(async () => (await progress(page)).tasks['fig-0-1a:sweep']).toBeTruthy();
    await fig.getByRole('button', { name: 'אלקטרון ופרוטון' }).click();
    await expect(readout).toContainText('F_e/F_g = 2.27·10³⁹');
    await fig.getByRole('button', { name: 'שני אלקטרונים' }).click();
    await expect(readout).toContainText('F_e/F_g = 4.16·10⁴²');
    await expect.poll(async () => (await progress(page)).tasks['fig-0-1a:pairs']).toBeTruthy();
    expect(errors).toEqual([]);
  });

  test('Earth and Moon: the learner finds the balancing excess near f = 1.8·10⁻¹⁸', async ({ page }) => {
    const fig = await openFigure(page, 'fig-0-1a');
    await fig.getByRole('button', { name: 'כדור הארץ והירח' }).click();
    await setRange(page, 'fig-0-1a', 1, -15);
    await expect(fig.locator('.sim-readout')).toContainText('F_e/F_g = 3.09·10⁵');
    await setRange(page, 'fig-0-1a', 1, -17.7);
    await expect.poll(async () => (await progress(page)).tasks['fig-0-1a:balance']).toBeTruthy();
  });
});

test.describe('rubbing (0.1ב)', () => {
  test('three electrons move, the charges are +3e and −3e, and the sum stays zero', async ({ page }) => {
    const fig = await openFigure(page, 'fig-0-1b');
    const readout = fig.locator('.sim-readout');
    const rub = fig.getByRole('button', { name: 'שפשפו: עוד אלקטרון עובר' });
    for (let i = 0; i < 3; i++) await rub.click();
    await expect(readout).toContainText('+3e');
    await expect(readout).toContainText('−3e');
    await expect(readout).toContainText('q₁ + q₂ = 0 C');
    await expect.poll(async () => (await progress(page)).tasks['fig-0-1b:rub-3']).toBeTruthy();
    await fig.getByRole('button', { name: 'PVC וצמר' }).click();
    await rub.click();
    await expect(readout).toContainText('q₁ + q₂ = 0 C');
    await expect.poll(async () => (await progress(page)).tasks['fig-0-1b:both-pairs']).toBeTruthy();
  });
});

test.describe('the electroscope (0.1ג)', () => {
  test('a near rod opens the leaves of a neutral electroscope; contact charges it with the sign of the rod', async ({ page }) => {
    const fig = await openFigure(page, 'fig-0-1c');
    const readout = fig.locator('.sim-readout');
    await setRange(page, 'fig-0-1c', 0, 4);
    await expect(readout).toContainText('מטען כולל של האלקטרוסקופ: q = 0');
    await expect.poll(async () => (await progress(page)).tasks['fig-0-1c:neutral-diverge']).toBeTruthy();
    await fig.getByRole('button', { name: 'געו בכדור' }).click();
    await setRange(page, 'fig-0-1c', 0, 0);
    await expect(readout).toContainText('מטען כולל של האלקטרוסקופ: q = −4e');
    await expect(readout).toContainText('המוט והאלקטרוסקופ יחד: −8e');
    await expect.poll(async () => (await progress(page)).tasks['fig-0-1c:charge-contact']).toBeTruthy();
    // an insulating rod gives up charge only once at the same spot: the touch button waits for a newly charged rod
    await expect(fig.getByRole('button', { name: 'געו בכדור' })).toBeDisabled();
    await fig.getByRole('button', { name: 'מוט שלילי (−)' }).click();
    await expect(fig.getByRole('button', { name: 'געו בכדור' })).toBeEnabled();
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
    const predict = page.locator('[data-predict-id="pred-0-1"]');
    await predict.scrollIntoViewIfNeeded();
    await expect(predict).not.toHaveClass(/is-open/);
    const commit = predict.getByRole('button', { name: 'זה החיזוי שלי' });
    await expect(async () => {
      await predict.locator('label.q-choice').nth(0).click({ timeout: 2000 });
      await expect(commit).toBeEnabled({ timeout: 1000 });
    }).toPass({ timeout: 15000 });
    await commit.click();
    await expect(predict).toHaveClass(/is-open/);
    expect((await progress(page)).predictions['pred-0-1'].choice).toBe('0');
  });

  test('a check question: adding magnitudes gets targeted feedback and its misconception', async ({ page }) => {
    await page.goto(LESSON);
    const q = page.locator('[data-qid="Q-0.1-touching-spheres"]');
    await q.scrollIntoViewIfNeeded();
    const check = q.getByRole('button', { name: 'בדיקה · בטוחים', exact: true });
    await expect(async () => {
      await q.locator('input[type=text]').fill('3.75e10', { timeout: 2000 });
      await expect(check).toBeEnabled({ timeout: 1000 });
    }).toPass({ timeout: 15000 });
    await check.click();
    await expect(q.locator('.q-feedback')).toContainText('חיברתם את הגדלים');
    expect((await progress(page)).attempts.at(-1)).toMatchObject({
      qid: 'Q-0.1-touching-spheres',
      correct: false,
      misconception: 'MC-0-charge-magnitude-only',
      lesson: '0.1',
    });
  });

  test('six worked examples and the workbook link', async ({ page }) => {
    await page.goto(LESSON);
    await expect(page.locator('[id^="ex-0-1-"]')).toHaveCount(6);
    await expect(page.locator('a[href$="/workbook/0-1/"]').first()).toBeVisible();
  });
});
