// QA's checks of the moving pictures after the coach's review.
const { test, expect } = require('@playwright/test');

test.use({ viewport: { width: 412, height: 891 }, isMobile: true, hasTouch: true });
let errors;
test.beforeEach(async ({ page }) => { errors = []; page.on('pageerror', e => errors.push(e.message)); await page.clock.install({ time: new Date(2026, 5, 5, 18, 0) }); await page.goto('./'); });
test.afterEach(() => expect(errors).toEqual([]));

test('the dumbbell of an overhead triceps extension is behind the head, not in front of the face', async ({ page }) => {
  const r = await page.evaluate(() => { const at = (t, v) => { const s = drawMove('overhead-triceps-extension', t, v), skin = [...s.matchAll(/#f1f2f4/g)].at(-1).index, hot = s.lastIndexOf('var(--hot)'); return hot > skin; }; return { front: [0, 0.3, 0.6, 1].map(t => at(t, [90, 8])), back: [0, 0.3, 0.6, 1].map(t => at(t, [250, 8])), views: Object.keys(moveViews('overhead-triceps-extension')) }; });
  expect(r).toEqual({ front: [false, false, false, false], back: [true, true, true, true], views: ['Side', 'Back'] });
});

test('a limb seen almost end on has no stray ball beside it', async ({ page }) => {
  // How far the drawing of the legs reaches to the sides, half way down a bench dip seen from the front
  const wide = await page.evaluate(() => { const s = document.body.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'svg')); s.setAttribute('viewBox', '0 0 100 100'); s.style.cssText = 'width:100px;height:100px'; s.innerHTML = drawMove('bench-dip', 0.6, moveViews('bench-dip').Front); const l = [...s.querySelectorAll('path[fill="#f1f2f4"]')].map(e => e.getBBox()).filter(b => b.y > 52); s.remove(); return [Math.min(...l.map(b => b.x)), Math.max(...l.map(b => b.x + b.width))]; });
  expect(wide[1] - wide[0]).toBeLessThan(24);
});

for (const id of ['x-kettlebell-swing', 'u-wall-ball', 'u-sled-push', 'x-burpee', 'x-pi-hundred']) test(`${id} keeps going, and can be paused, played and turned`, async ({ page }) => {
  await page.evaluate(id => go('ex/' + id), id); const t = () => page.evaluate(() => FIG.t), picture = () => page.locator('#fig svg').first().innerHTML(), arrows = async () => page.evaluate(() => { const f = FIG, V = Object.values(moveViews(f.id))[0]; const e = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); e.innerHTML = drawMove(f.id, 0, V, { arrows: true }); return document.querySelector('#fig svg').innerHTML === e.innerHTML; });
  expect(await t()).toBe(0); expect(await arrows()).toBe(true);
  // it never stands still once it has begun
  await page.clock.runFor(900); let was = await t(), still = 0, most = 0; for (let i = 0; i < 70; i++) { await page.clock.runFor(99); const now = await t(); still = now === was ? still + 1 : 0; most = Math.max(most, still); was = now; } expect(most).toBeLessThan(2);
  await page.locator('#play').tap(); const held = await t(), drawn = await picture(); await page.clock.runFor(1500); expect(await t()).toBe(held); expect(await picture()).toBe(drawn);
  if (await page.locator('.vbar button').count() > 1) await page.locator('.vbar button').nth(1).tap();
  await page.locator('#fig .v').focus(); await page.keyboard.press('ArrowRight'); await expect(page.locator('#fig .v span')).toHaveText('Turned'); expect(await t()).toBe(held); expect(await picture()).not.toBe(drawn);
  await page.locator('#play').tap(); await page.clock.runFor(300); expect(await t()).not.toBe(held); await expect(page.locator('#fig .v span')).toHaveText('Turned');
});
