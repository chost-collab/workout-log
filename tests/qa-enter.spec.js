// QA check: saving a name with the keyboard's Enter closes the sheet for good. Made-up places.
const { test, expect } = require('@playwright/test');
test('renaming a place with Enter does not open the sheet again', async ({ page }) => {
  await page.goto('./'); await page.evaluate(() => { localStorage.setItem('workoutlog.collections', JSON.stringify({ g: { name: 'Gym', items: ['x-leg-press'], at: 1, seen: 99 } })); }); await page.reload();
  await page.evaluate(() => A.editplace({ id: 'g' })); await page.waitForTimeout(900); await page.tap('#rename'); await page.fill('#rname', 'Work gym'); await page.press('#rname', 'Enter');
  await expect(page.locator('h1')).toHaveText('Work gym'); await page.waitForTimeout(300); await expect(page.locator('#dlg')).toBeHidden();
});
