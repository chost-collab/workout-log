// The page for one exercise: the moving picture first, straight under the name.
const { test, expect } = require('@playwright/test');

test.use({ viewport: { width: 412, height: 891 }, isMobile: true, hasTouch: true });
let errors;
test.beforeEach(async ({ page }) => { errors = []; page.on('pageerror', e => errors.push(e.message)); await page.clock.install({ time: new Date(2026, 5, 5, 18, 0) }); await page.goto('./'); });
test.afterEach(() => expect(errors).toEqual([]));

const seed = async (page, more = {}) => { await page.evaluate(more => { const o = { collections: { h: { name: 'Home', items: ['x-bent-over-row', 'x-push-up', 'mine'], kit: { u: 'kg', w: { dumbbell: [5, 10] }, has: [] }, at: 1, seen: 99 } }, prefs: { main: { unit: 'kg', place: 'h' } }, exercises: { mine: { name: 'My move', body: 0, kit: '', inc: 2.5 } }, ...more }; for (const k in o) localStorage.setItem('workoutlog.' + k, JSON.stringify(o[k])); }, more); await page.reload(); };
const open = (page, id) => page.evaluate(id => go('ex/' + id), id);
// The ids in the order they are on the page.
const order = (page, ...ids) => page.evaluate(ids => ids.map(i => [i, document.querySelector(i)?.getBoundingClientRect().top]).filter(q => q[1] != null).sort((a, b) => a[1] - b[1]).map(q => q[0]), ids);

test('the moving picture is straight under the name, then the steps, then everything else', async ({ page }) => {
  await seed(page); await open(page, 'x-bent-over-row'); const all = ['h1', '#fig', '#play', '.ex ol', '.avoid', '#find', '#failrow', '#fb', '#yt'];
  const seen = await order(page, ...all); expect(seen.slice(0, 5)).toEqual(all.slice(0, 5)); expect(seen.at(-1)).toBe('#yt'); expect(seen).toContain('#fb');
  await expect(page.locator('#fig .v')).toHaveCount(2); const b = await page.locator('#play').boundingBox(); expect(b.y + b.height).toBeLessThan(500); // the picture and its buttons, with no scrolling
  const f = await page.locator('#fb').boundingBox(), n = await page.locator('#note').boundingBox(); expect(f.y).toBe(n.y); expect(Math.abs(f.width - n.width)).toBeLessThan(2);
});

test('a saved note is right under the moving picture, and the star still works', async ({ page }) => {
  await seed(page, { notes: { 'x-push-up': { h: 'Hands on the blue mat' } } }); await open(page, 'x-push-up'); await expect(page.locator('#note')).toContainText('Hands on the blue mat'); await expect(page.locator('#note')).toHaveCount(1);
  expect(await order(page, '#play', '#note', '.ex ol', '#fb')).toEqual(['#play', '#note', '.ex ol', '#fb']);
  await expect(page.locator('#fb')).toHaveAttribute('aria-pressed', 'false'); await page.locator('#fb').tap(); await expect(page.locator('#fb')).toHaveAttribute('aria-pressed', 'true'); expect(await page.evaluate(() => isFav('x-push-up'))).toBe(true);
});

test('one of your own has its picture first too', async ({ page }) => { await seed(page); await open(page, 'mine'); expect(await order(page, '#fb', '.mv', 'h1')).toEqual(['h1', '.mv', '#fb']); });
