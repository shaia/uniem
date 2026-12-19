import { expect, test } from '@playwright/test';

// The cover is emlab's static drawing: the field lines of a dipole, traced at build time by src/physics/electrostatics.
test.describe('the cover and the contents', () => {
  test('the cover draws a dipole, and the contents list every chapter of the course map', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto('/');
    const art = page.locator('.cover-figure svg.cover-art');
    await expect(art).toBeVisible();
    // one positive and one negative charge, and field lines between them
    await expect(art.locator('g.pos')).toHaveCount(1);
    await expect(art.locator('g.neg')).toHaveCount(1);
    expect(await art.locator('.lines path').count()).toBeGreaterThan(8);
    await expect(page.locator('h1')).toHaveText('חשמל ומגנטיות');
    // chapters 0-13: the introduction, then the 77102 syllabus items merged into thirteen chapters
    await expect(page.locator('.chapters > li.chapter')).toHaveCount(14);
    await expect(page.locator('.chapters [data-lesson-id]')).toHaveCount(80);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    expect(errors).toEqual([]);
  });

  test('still mode draws every field line at once', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('uniem:settings', JSON.stringify({ still: true, theme: 'auto' })));
    await page.goto('/');
    const last = page.locator('svg.cover-art .lines path').last();
    await expect(last).toBeVisible();
    // a line that draws itself in animates its dash offset; in still mode it is drawn in full from the start
    expect(await last.evaluate((el) => getComputedStyle(el).strokeDashoffset)).toMatch(/^0(px)?$/);
  });
});
