// A month to look back on.
const { test, expect } = require('@playwright/test');

test.use({ viewport: { width: 412, height: 891 }, isMobile: true, hasTouch: true });
let errors;
test.beforeEach(async ({ page }) => { errors = []; page.on('pageerror', e => errors.push(e.message)); });
test.afterEach(() => expect(errors).toEqual([]));

const tap = async (page, s) => { await page.locator(s).first().tap(); await page.clock.runFor(900); await page.evaluate(() => { guard = null; }); };
// days: { '2026-05-04': [[exercise, kg, reps], ...] }, one workout of 40 minutes each.
const open = async (page, now, days) => {
  await page.clock.install({ time: now }); await page.goto('./');
  await page.evaluate(days => {
    const s = (k, v) => localStorage.setItem('workoutlog.' + k, JSON.stringify(v)), W = {};
    s('collections', { g: { name: 'Gym', items: ['x-bench-press', 'x-biceps-curl', 'x-leg-press'], at: 1, seen: 99 } }); s('prefs', { main: { unit: 'kg', place: 'g' } });
    for (const d in days) { const t = +new Date(d + 'T17:00'); W['w' + d] = { p: 'g', n: 'Gym', at: t, end: t + 24e5 }; s('day.' + d, Object.fromEntries(days[d].map(([ex, w, r], i) => ['s' + d + i, { p: 'g', s: 'w' + d, ex: 'x-' + ex, n: ex, w, r, u: 'kg', t: t + (i + 1) * 6e4 }]))); }
    s('workouts', W);
  }, days);
  await page.reload();
};
const bench = (w, r = 10) => ['bench-press', w, r];

test('a month adds up its workouts, lifting, bests and muscles, and compares with the one before', async ({ page }) => {
  await open(page, new Date(2026, 5, 20, 12), { '2026-04-10': [bench(40)], '2026-04-28': [bench(40)], '2026-05-04': [bench(45), bench(45)], '2026-05-20': [bench(50), ['biceps-curl', 10, 10]], '2026-05-31': [bench(50)], '2026-06-02': [bench(50)] });
  await tap(page, '#t-progress'); await expect(page.locator('#recap')).toContainText('June so far'); await tap(page, '#recap'); await tap(page, '#mo-back');
  await expect(page.locator('h1')).toHaveText('May'); await expect(page.locator('#mdays')).toHaveText('3 days trained'); await expect(page.locator('.mcal .on')).toHaveText(['4', '20', '31']);
  await expect(page.locator('.rc .tiles')).toContainText('1 more than April'); await expect(page.locator('.rc .tiles')).toContainText('2 h'); await expect(page.locator('#mlift')).toContainText('2,100 kg');
  await expect(page.locator('#mbests')).toContainText('1 personal best'); await expect(page.locator('#mbests .row')).toContainText('40 kg × 10 before'); await expect(page.locator('.mbv')).toHaveText('50 kg × 10'); await expect(page.locator('#mfresh')).toHaveText('New to you: Biceps curl');
  await expect(page.locator('#mmus')).toContainText('Chest4 sets'); await expect(page.locator('.most')).toContainText('Bench press');
  await tap(page, '#mo-back'); await expect(page.locator('h1')).toHaveText('April'); await expect(page.locator('#mo-back')).toBeDisabled(); await tap(page, '#back'); await expect(page.locator('h1')).toHaveText('Progress');
});

test('a month still going is compared with the same days of the one before', async ({ page }) => {
  await open(page, new Date(2026, 5, 10, 12), { '2026-05-04': [bench(40)], '2026-05-20': [bench(40)], '2026-05-22': [bench(40)], '2026-06-02': [bench(40)], '2026-06-08': [bench(40)] });
  await tap(page, '#t-progress'); await tap(page, '#recap'); await expect(page.locator('h1')).toContainText('so far, against 1 to'); await expect(page.locator('.rc .tiles')).toContainText('1 more than May'); await expect(page.locator('.mcal .later')).toHaveCount(20);
});

test('the start screen offers last month’s recap in the first week, once', async ({ page }) => {
  await open(page, new Date(2026, 5, 3, 12), { '2026-05-04': [bench(40)] }); await expect(page.locator('#recapcard')).toContainText('Your May recap is ready');
  await tap(page, '#seerecap'); await expect(page.locator('h1')).toHaveText('May'); await tap(page, '#back'); await expect(page.locator('#recapcard')).toHaveCount(0); await page.reload(); await expect(page.locator('#recapcard')).toHaveCount(0);
  expect(await page.evaluate(() => readBackup(backupText()).prefs.main.recap)).toBe('2026-05');
});

test('nothing is offered with no workouts, and a made-up month shows none', async ({ page }) => {
  await open(page, new Date(2026, 5, 3, 12), {}); await expect(page.locator('#recapcard')).toHaveCount(0); await page.evaluate(() => go('month/2026-02')); await expect(page.locator('#nomonth')).toBeVisible();
});

test('a workout past midnight on New Year’s Eve belongs to December, and the arrows cross the year', async ({ page }) => {
  await open(page, new Date(2027, 0, 3, 12), { '2026-12-30': [bench(40)], '2027-01-02': [bench(45)] });
  await page.evaluate(() => { const at = +new Date(2026, 11, 31, 23, 40); put('workouts', 'nye', { p: 'g', n: 'Gym', at, end: at + 24e5 }); GROUPS = null; putSet('2027-01-01', 'late', { p: 'g', s: 'nye', ex: 'x-bench-press', n: 'b', w: 42.5, r: 10, u: 'kg', t: at + 18e5 }); render(); });
  await expect(page.locator('#recapcard')).toContainText('Your December recap is ready'); await tap(page, '#seerecap'); await expect(page.locator('h1')).toHaveText('December 2026'); await expect(page.locator('.mcal .on')).toHaveText(['30', '31']);
  await tap(page, '#mo-on'); await expect(page.locator('h1')).toContainText('January'); await expect(page.locator('.mcal .on')).toHaveText(['2']); await expect(page.locator('#mbests .row')).toContainText('42.5 kg × 10 before'); expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});
