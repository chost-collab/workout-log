// Total lifted on Progress, and the factory reset in Settings.
const { test, expect } = require('@playwright/test');
const { toPlace } = require('./places');
const fs = require('fs');

test.use({ viewport: { width: 412, height: 891 }, isMobile: true, hasTouch: true });
let errors;
const NOW = new Date(2026, 6, 1, 10).getTime(), DAY = 864e5; // a Wednesday
test.beforeEach(async ({ page }) => { errors = []; page.on('pageerror', e => errors.push(e.message)); await page.clock.install({ time: NOW }); await page.goto('./'); });
test.afterEach(() => expect(errors).toEqual([]));

const C = 'x-chest-press-machine', D = 'u-dumbbell-bench-press', R = 'x-dumbbell-row', O = 'x-overhead-press', A = 'x-assisted-pull-up', P = 'x-push-up';
const kit = w => ({ u: 'kg', w, has: [], mid: 1 });
const G = { name: 'Gym', items: [C, D, R, O, A, P], kit: null, at: 1 };
// log: [[days ago, exercise, weight, reps, unit], ...]
const seed = async (page, log, more = {}) => {
  const days = {}; log.forEach(([ago, ex, w, r, u = 'kg'], i) => { const t = NOW - ago * DAY - 36e5 + i * 1e3, d = new Date(t), k = 'day.' + d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, 0) + '-' + String(d.getDate()).padStart(2, 0); (days[k] ??= {})['s' + i] = { t, ex, w, r, u, p: 'g', n: 'Gym' }; });
  await page.evaluate(o => { for (const k in o) localStorage.setItem('workoutlog.' + k, JSON.stringify(o[k])); }, { collections: { g: G }, prefs: { main: { unit: 'kg', place: 'g' } }, ...days, ...more });
  await page.reload();
};
const kg = page => page.locator('#liftkg');

test('the total counts both dumbbells and both sides, and leaves out what is not lifted', async ({ page }) => {
  await seed(page, [[0, C, 40, 10]]); await page.tap('#t-progress'); await expect(kg(page)).toHaveText('400 kg lifted this week');
  await seed(page, [[0, D, 10, 10]]); await expect(kg(page)).toHaveText('200 kg lifted this week');
  await seed(page, [[0, R, 10, 10]]); await expect(kg(page)).toHaveText('200 kg lifted this week');
  await seed(page, [[0, C, 100, 10, 'lb'], [0, A, 30, 8], [0, P, 0, 12]]); await expect(kg(page)).toHaveText('454 kg lifted this week');
  await page.tap('#howlift'); await expect(page.locator('.hl')).toContainText('(12 reps this week)');
});

test('an overhead press counts once with a barbell and twice with dumbbells', async ({ page }) => {
  const at = w => ({ collections: { g: { ...G, kit: kit(w) } } }), log = [[0, O, 20, 10]];
  await seed(page, log, at({ dumbbell: [20], barbell: [40] })); await page.tap('#t-progress'); await expect(kg(page)).toHaveText('400 kg lifted this week');
  await seed(page, log, at({ dumbbell: [10], barbell: [20] })); await expect(kg(page)).toHaveText('200 kg lifted this week');
  await seed(page, log); await expect(kg(page)).toHaveText('400 kg lifted this week'); // unknown: counts as two dumbbells
});

test('each period adds up its own days, and changing it goes back to the heaviest thing', async ({ page }) => {
  await seed(page, [[0, C, 100, 10], [2, C, 100, 5], [3, C, 100, 20], [20, C, 100, 30], [100, C, 100, 40], [300, C, 100, 50]]); await page.tap('#t-progress');
  await expect(kg(page)).toHaveText('1,500 kg lifted this week'); // from Monday
  await page.tap('#per-month'); await expect(kg(page)).toHaveText('1,000 kg lifted this month');
  await page.tap('#per-year'); await expect(kg(page)).toHaveText('10,500 kg lifted this year'); const first = await page.locator('#liftwords').textContent();
  await page.tap('#see-duck'); await expect(page.locator('#liftwords')).toContainText('mallard duck'); await expect(page.locator('.each')).toContainText('Each picture is'); expect(await page.locator('.things > span').count()).toBeLessThanOrEqual(50);
  await page.tap('#per-all'); await expect(kg(page)).toHaveText('15,500 kg lifted since you started'); await expect(page.locator('#see-duck')).toHaveAttribute('aria-pressed', 'false');
  await page.tap('#per-year'); await expect(page.locator('#liftwords')).toHaveText(first); await expect(page.locator('#nextup')).toContainText('kg to go');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(412);
});

test('there are as many pictures as the heading says, and only less than one is part filled', async ({ page }) => {
  const full = page.locator('.things > span'), part = page.locator('.things .hot'), words = page.locator('#liftwords');
  await seed(page, [[0, C, 118, 20]]); await page.tap('#t-progress'); await page.tap('#see-lion'); // 12.4 lions
  await expect(words).toHaveText('About 12 lions'); await expect(full).toHaveCount(12); await expect(part).toHaveCount(0);
  await page.tap('#see-piano'); await expect(words).toHaveText('About 4 grand pianos'); await expect(full).toHaveCount(4);
  await page.tap('#see-car'); await expect(words).toHaveText('About 2 small cars'); await expect(full).toHaveCount(2); await expect(part).toHaveCount(0);
  await page.tap('#see-duck'); await expect(words).toHaveText('About 1,966 mallard ducks'); await expect(page.locator('.each')).toHaveText('Each picture is 50 mallard ducks'); await expect(full).toHaveCount(39); await expect(part).toHaveCount(0);
  await seed(page, [[0, C, 1, 1]]); await expect(words).toHaveText('About 83% of a mallard duck'); await expect(full).toHaveCount(1); await expect(part).toHaveCount(1);
});

test('a week with nothing lifted says so, and lb shows lb', async ({ page }) => {
  await seed(page, [[20, C, 100, 10]], { prefs: { main: { unit: 'lb', place: 'g' } } }); await page.tap('#t-progress');
  await expect(page.locator('#nolift')).toHaveText('Nothing with a weight this week yet. Your next workout starts the count.');
  await page.tap('#per-all'); await expect(kg(page)).toHaveText('2,205 lb lifted since you started');
});

const reset = async page => { await page.tap('#t-settings'); await page.tap('#reset'); await expect(page.locator('h1')).toHaveText('Erase everything?'); };
const mine = page => page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('workoutlog.') && !/^workoutlog\.prefs$/.test(k)));

test('the reset page lists what goes, and keeping or going back changes nothing', async ({ page }) => {
  await seed(page, [[0, C, 40, 10], [3, C, 40, 10]], { favourites: { [C]: { on: 1, u: 1 } } }); const before = await page.evaluate(() => JSON.stringify(localStorage));
  await reset(page); await expect(page.locator('.wipe li').first()).toHaveText('2 workouts, with your progress and bests'); await expect(page.locator('.wipe')).toContainText('1 place, with the equipment and weights you set (Gym)'); await expect(page.locator('#golive')).toHaveCount(0);
  await page.waitForTimeout(900); await page.tap('#keepdata'); await expect(page.locator('#reset')).toBeVisible();
  await page.tap('#reset'); await expect(page.locator('#erase')).toBeVisible(); await page.goBack(); await expect(page.locator('#reset')).toBeVisible();
  expect(await page.evaluate(() => JSON.stringify(localStorage))).toBe(before);
});

test('erasing removes only this app’s data, and it stays gone', async ({ page }) => {
  await seed(page, [[0, C, 40, 10]]);
  await page.evaluate(async () => { localStorage.setItem('cycle.timer', 'keep'); localStorage.setItem('workout', 'keep'); localStorage.setItem('workoutlog.old', '1'); sessionStorage.setItem('cycle.s', 'keep'); await (await caches.open('cycle-v1')).put('/x', new Response('keep')); });
  await page.tap('#t-home'); await toPlace(page, 'g'); await page.tap('#go-g'); await reset(page); // leaves a workout going
  await page.waitForTimeout(900); await page.tap('#erase'); await expect(page.locator('#erased')).toHaveText('Everything has been erased.'); await expect(page.locator('h1')).toHaveText('Where do you train?');
  expect(await mine(page)).toEqual([]);
  expect(await page.evaluate(async () => [localStorage.getItem('cycle.timer'), localStorage.getItem('workout'), sessionStorage.getItem('cycle.s'), await caches.has('cycle-v1')])).toEqual(['keep', 'keep', 'keep', true]);
  await page.goBack().catch(() => {}); await page.goto('./'); await page.reload(); await expect(page.locator('h1')).toHaveText('Where do you train?'); await expect(page.locator('#erased')).toHaveCount(0); expect(await mine(page)).toEqual([]);
});

test('a backup saved from the reset page brings everything back', async ({ page }) => {
  await seed(page, [[0, C, 40, 10]]); await reset(page);
  const [d] = await Promise.all([page.waitForEvent('download'), page.tap('#keepcopy')]); const text = fs.readFileSync(await d.path(), 'utf8');
  await expect(page.locator('#kept')).toContainText('Backup file sent to your Downloads.'); await page.waitForTimeout(900); await page.tap('#erase'); await expect(page.locator('#erased')).toBeVisible();
  await page.locator('input[type=file]').first().setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(text) });
  await page.locator('dialog button').first().waitFor(); await page.getByRole('button', { name: /^Restore/ }).last().tap();
  await expect(page.locator('#go-g')).toBeVisible(); await expect(page.locator('#erased')).toHaveCount(0); await page.tap('#t-progress'); await expect(kg(page)).toHaveText('400 kg lifted this week');
});

test('a link that adds a place does not come back after erasing', async ({ page }) => {
  await seed(page, [[0, C, 40, 10]]);
  // As if the app was opened from the link, with Settings a step further in.
  await page.evaluate(() => { history.replaceState(null, '', '#add=abc'); history.pushState({ d: 1 }, '', '#settings'); dispatchEvent(new PopStateEvent('popstate')); });
  await page.tap('#reset'); await page.waitForTimeout(900); await page.tap('#erase'); await expect(page.locator('#erased')).toBeVisible();
  expect(page.url()).not.toContain('add='); await expect(page.locator('dialog[open]')).toHaveCount(0); await expect(page.locator('#toast')).toBeHidden();
});

test('erasing after the app was opened straight on Settings still shows the first page', async ({ page }) => {
  await seed(page, [[0, C, 40, 10]]); await page.evaluate(() => history.replaceState(null, '', '#settings')); await page.reload();
  await page.tap('#reset'); await page.waitForTimeout(900); await page.tap('#erase'); await expect(page.locator('#erased')).toBeVisible(); await expect(page.locator('h1')).toHaveText('Where do you train?');
});
