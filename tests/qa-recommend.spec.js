// QA checks on the workout recommended for each place. Made-up places and workouts.
const { test, expect } = require('@playwright/test');
const { toPlace } = require('./places');

test.use({ viewport: { width: 412, height: 891 }, isMobile: true, hasTouch: true });
let errors;
test.beforeEach(async ({ page }) => { errors = []; page.on('pageerror', e => errors.push(e.message)); await page.clock.install({ time: new Date(2026, 5, 26, 18, 0) }); await page.goto('./'); });
test.afterEach(() => expect(errors).toEqual([]));

const tap = async (page, s) => { await page.locator(s).first().tap(); await page.clock.runFor(900); await page.evaluate(() => { guard = null; }); };
const NOCORE = ['bench-press', 'incline-dumbbell-press', 'lat-pulldown', 'seated-cable-row', 'leg-press', 'romanian-deadlift', 'leg-curl', 'calf-raise', 'shoulder-press-machine', 'lateral-raise', 'biceps-curl', 'triceps-extension'];
// past: [days ago, exercise, sets, warm-up?], all at 17:00 at the gym.
const seed = async (page, items, past, prefs = {}) => {
  await page.evaluate(([items, past, prefs]) => {
    const s = (k, v) => localStorage.setItem('workoutlog.' + k, JSON.stringify(v)), W = {}, D = {};
    s('collections', { g: { name: 'Gym', items: items.map(i => 'x-' + i), at: 1, seen: 99 } }); s('prefs', { main: { unit: 'kg', place: 'g', rest: 90, ...prefs } });
    past.forEach(([ago, ex, n, wu], i) => { const at = new Date(2026, 5, 26 - ago, 17).getTime() + i * 6e5; W['w' + ago] ??= { p: 'g', n: 'Gym', at }; for (let q = 0; q < n; q++) { const t = at + q * 6e4; (D[dayId(new Date(t))] ??= {})[`s${i}-${q}`] = { p: 'g', s: 'w' + ago, ex: 'x-' + ex, n: ex, w: 20, r: 10, u: 'kg', t, ...(wu ? { wu: 1 } : {}) }; W['w' + ago].end = t + 6e4; } });
    for (const d in D) s('day.' + d, D[d]); s('workouts', W);
  }, [items, past, prefs]);
  await page.reload();
};
const rec = page => page.locator('#rec-g');

test('never says an area is untrained when one of its exercises has been logged', async ({ page }) => {
  await seed(page, [...NOCORE, 'dumbbell-deadlift'], [[4, 'dumbbell-deadlift', 4], [1, 'bench-press', 4]], { goal: 3 });
  await expect(rec(page)).toBeVisible(); await expect(rec(page)).not.toContainText('haven’t trained back');
});

test('the last time counts every exercise in an area, not only those this place has', async ({ page }) => {
  await seed(page, ['bench-press', 'leg-press'], [[12, 'leg-press', 4], [6, 'seated-calf-raise', 4], [1, 'bench-press', 4]], { goal: 3 });
  await expect(rec(page)).toContainText('Legs last trained 6 days ago');
});

test('the day after everything was trained it does not offer all of it again', async ({ page }) => {
  await seed(page, NOCORE, NOCORE.map(e => [1, e, 3]));
  await expect(rec(page)).toContainText('take it easy or rest'); await expect(rec(page)).not.toContainText('Full body');
});

test('Try another does something, or is not there', async ({ page }) => {
  await seed(page, ['bench-press'], []); await toPlace(page, 'g'); await tap(page, '#rv-g'); await expect(page.locator('#startplan')).toBeVisible();
  if (await page.locator('#otherrec').count()) { await tap(page, '#otherrec'); await expect(page.locator('#toast')).toBeVisible(); }
});

test('warm-ups do not count as training, and holds do', async ({ page }) => {
  await seed(page, [...NOCORE, 'plank', 'sit-up'], [[9, 'leg-press', 3], [1, 'bench-press', 5, 1], [1, 'plank', 3]], { goal: 3 });
  await expect(rec(page)).toContainText('You haven’t trained chest yet. Core is still resting.');
});

test('a late workout past midnight still counts as yesterday, and rests until two nights later', async ({ page }) => {
  await seed(page, NOCORE, [[12, 'lat-pulldown', 3], [12, 'seated-cable-row', 3], [0, 'leg-press', 4]], { goal: 3 });
  for (const [h, resting] of [[7, true], [31, true], [50, false]]) { await page.clock.setFixedTime(new Date(new Date(2026, 5, 26, 18).getTime() + h * 36e5)); await page.reload(); await expect(rec(page)).toBeVisible(); expect((await rec(page).textContent()).includes('Legs are still resting')).toBe(resting); }
});
