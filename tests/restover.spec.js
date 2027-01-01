// When the rest is over: the time past it keeps counting, with what comes next beside it.
const { test, expect } = require('@playwright/test');
test.use({ viewport: { width: 412, height: 891 }, isMobile: true, hasTouch: true });
let errors;
const NOW = new Date(2026, 5, 5, 10).getTime(), G = 'x-goblet-squat', R = 'x-dumbbell-row', P = 'x-plank', B = 'x-push-up', LONG = 'x-single-leg-romanian-deadlift';
test.beforeEach(async ({ page }) => { errors = []; page.on('pageerror', e => errors.push(e.message)); await page.clock.install({ time: NOW }); await page.goto('./'); });
test.afterEach(() => expect(errors).toEqual([]));

const seed = async (page, prefs = {}) => { await page.evaluate(o => { for (const k in o) localStorage.setItem('workoutlog.' + k, JSON.stringify(o[k])); }, { collections: { h: { name: 'Home', items: [G, R, P, B, LONG], kit: null, at: 1 } }, prefs: { main: { unit: 'kg', place: 'h', rest: 60, ...prefs } } }); await page.reload(); };
const start = (page, ids) => page.evaluate(ids => { const l = ids?.map(i => planItem(i, 2)); begin(here(), l && { areas: ['Legs'], limit: 0, list: l, start: l, swaps: [], log: [] }); show(); }, ids);
const set = (page, id, r, w) => page.evaluate(([id, r, w]) => { addSet(id, r, w); noMoment(); render(); }, [id, r, w]);
const name = page => page.locator('#restnext b'), what = page => page.locator('#restnext span'), num = page => page.locator('#restleft'), over = page => page.clock.runFor(72000);

test('the next set is named once the rest is over, and the time carries on', async ({ page }) => {
  await seed(page); await start(page, [G, R]); await set(page, G, 12, 16); await page.clock.runFor(1000); await expect(page.locator('#restnext')).toBeHidden(); await expect(num(page)).toHaveText(/^(1:00|0:5\d)$/);
  await over(page); await expect(name(page)).toHaveText('Goblet squat'); await expect(what(page)).toHaveText(/^Set 2 of \d, 16 kg × \d+$/); await expect(num(page)).toHaveText(/^\+0:1\d$/); await expect(page.locator('#restskip')).toBeHidden();
  const box = await page.locator('.box.next').textContent(); expect(box).toContain((await what(page).textContent()).split(', ')[1]); // the same target as on the box
  await page.clock.runFor(60000); await expect(num(page)).toHaveText(/^\+1:1\d$/); await page.reload(); await expect(name(page)).toHaveText('Goblet squat');
  await page.evaluate(() => { const w = cur(); setPlan(w.id, { ...w.plan, list: w.plan.list.slice(1) }); render(); }); await expect(name(page)).toHaveText('Dumbbell row'); await expect(what(page)).toHaveText(/^Set 1 of/);
  await page.tap('#setgo'); await expect(page.locator('#restsay')).toHaveText('Timing your set');
});

test('no plan: the last exercise again, with holds in seconds and body weight in reps', async ({ page }) => {
  await seed(page); await start(page); await set(page, G, 12, 16); await over(page); await expect(name(page)).toHaveText('Goblet squat'); await expect(what(page)).toHaveText('Set 2, 16 kg × 12');
  await set(page, P, 30, 0); await expect(page.locator('#restnext')).toBeHidden(); await over(page); await expect(name(page)).toHaveText('Plank'); await expect(what(page)).toHaveText(/^Set 2, .*30/);
  await set(page, B, 9, 0); await over(page); await expect(what(page)).toHaveText('Set 2, 9 reps');
});

test('a finished plan says so, and an until failure set is named', async ({ page }) => {
  await seed(page); await start(page, [G]); const n = await page.evaluate(() => going().left[0].sets);
  await page.evaluate(() => { const w = cur(); setPlan(w.id, { ...w.plan, fail: 'x-goblet-squat' }); }); for (let i = 1; i < n; i++) await set(page, G, 12, 16);
  await over(page); await expect(what(page)).toHaveText(`Set ${n} of ${n}, until failure`); await set(page, G, 12, 16); await over(page);
  if (await page.locator('#resting').isVisible()) { await expect(name(page)).toHaveText('Plan done'); await expect(what(page)).toHaveText('Finish, or add another'); }
});

test('Count up never shows it or a plus', async ({ page }) => {
  await seed(page, { rest: 0 }); await start(page, [G, R]); await set(page, G, 12, 16); await page.clock.runFor(200000); await expect(page.locator('#restnext')).toBeHidden(); await expect(num(page)).toHaveText(/^3:/); await expect(page.locator('#resting')).not.toHaveClass(/over/);
});

test('a long name fits beside a long count, on a narrow screen or with large text', async ({ page }) => {
  await seed(page); await start(page, [LONG, G]); await set(page, LONG, 12, 16); await page.clock.fastForward(10 * 6e4); await page.clock.runFor(1500); await expect(name(page)).toHaveText(/Single-leg/);
  for (const [w, big] of [[412, 100], [330, 100], [412, 150], [340, 130]]) {
    await page.setViewportSize({ width: w, height: 800 }); await page.addStyleTag({ content: `html{-webkit-text-size-adjust:${big}%!important}` });
    const r = await page.evaluate(() => { const b = e => $(e).getBoundingClientRect(), [a, n, h] = [b('restleft'), b('restnext'), b('setgo')]; return [a.right <= n.left, n.right <= h.left, h.right <= innerWidth, n.width > 60, $('restleft').scrollWidth <= $('restleft').clientWidth + 1, document.documentElement.scrollWidth <= innerWidth]; });
    expect(r, `${w} ${big}`).toEqual(Array(6).fill(true));
  }
});
