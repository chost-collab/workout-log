// The moving pictures after the coach's review: moves that never stop, and how they are timed.
const { test, expect } = require('@playwright/test');

test.beforeEach(async ({ page }) => { page.on('pageerror', e => { throw e }); await page.goto('./'); });

test('moves that go round end where they began', async ({ page }) => {
  const r = await page.evaluate(() => Object.keys(P).filter(k => drawn(k) && movePace(k)?.[0] === 'round').map(k => [k, Object.values(moveViews(k)).every(v => drawMove(k, 0, v) === drawMove(k, 1, v))]));
  expect(r.map(x => x[0]).sort()).toEqual(['burpee', 'pi-hundred', 'sled-push']);
  for (const [k, same] of r) expect(same, k).toBe(true);
});

test('a swing keeps moving and a sled only goes forwards; other moves still hold and return', async ({ page }) => {
  const at = (id, l) => page.evaluate(([id, l]) => l.map(clock => stepOf({ id, clock })), [id, l]);
  expect(await at('kettlebell-swing', [0, 600, 1800, 3000])).toEqual([0, 0, 1, expect.closeTo(0, 5)]);
  const sled = await at('sled-push', [600, 1000, 1400, 1800, 2200]); expect(sled).toEqual([...sled].sort((a, b) => a - b));
  expect(await at('push-up', [0, 500, 2100, 2700])).toEqual([0, 0, 1, 1]);
  expect(await at('st-calf', [4500])).toEqual([1]);
});
