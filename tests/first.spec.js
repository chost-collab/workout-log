// The first screen: one place at a time, the workout picked for it, and this week.
const { test, expect } = require('@playwright/test');
const { toPlace } = require('./places');

test.use({ viewport: { width: 412, height: 891 }, isMobile: true, hasTouch: true });
let errors;
test.beforeEach(async ({ page }) => { errors = []; page.on('pageerror', e => errors.push(e.message)); await page.clock.install({ time: new Date(2026, 5, 5, 18, 0) }); await page.goto('./'); });
test.afterEach(() => expect(errors).toEqual([]));

const tap = async (page, s) => { await page.locator(s).first().tap(); await page.clock.runFor(900); await page.evaluate(() => { guard = null; }); };
const X = ['push-up', 'biceps-curl', 'lateral-raise', 'dumbbell-row', 'goblet-squat', 'plank', 'sit-up', 'overhead-press'].map(i => 'x-' + i);
const seed = async (page, prefs = {}, more = {}) => {
  const at = +new Date(2026, 5, 2, 18), day = {}; X.forEach((ex, i) => { for (let k = 0; k < 3; k++) day[`s${i}${k}`] = { p: 'h', s: 'w1', ex, n: ex, w: 0, r: 10, u: 'kg', t: at + (i * 3 + k) * 6e4 }; });
  await page.evaluate(o => { for (const k in o) localStorage.setItem('workoutlog.' + k, JSON.stringify(o[k])); }, { collections: { h: { name: 'Home', items: X, at: 2, seen: 99, kit: { u: 'kg', w: { dumbbell: [5, 10] }, has: [], mid: 1 } }, g: { name: 'Gym', items: ['x-leg-press', 'x-lat-pulldown', 'x-chest-press-machine'], at: 1, seen: 99 } }, prefs: { main: { unit: 'kg', place: 'h', rest: 90, mins: 45, ...prefs } }, workouts: { w1: { p: 'h', n: 'Home', at, end: at + 36e5 } }, 'day.2026-06-02': day, plans: { q: { n: 'Quick arms', p: 'h', list: [{ ex: X[1], sets: 3 }], areas: ['Arms'], bench: '', pairs: [], at: 1, used: 1 } }, ...more }); await page.reload(); };

test('shows one place, remembers it, and keeps everything under it for that place', async ({ page }) => {
  await seed(page); await expect(page.locator('#at-h')).toHaveAttribute('aria-pressed', 'true'); await expect(page.locator('#rec-h')).toBeVisible(); await expect(page.locator('#rec-g')).toHaveCount(0); await expect(page.locator('#sv-q')).toBeVisible();
  await tap(page, '#at-g'); await expect(page.locator('#rec-g')).toBeVisible(); await expect(page.locator('#sv-q')).toHaveCount(0); await expect(page.locator('.setup')).toContainText('Gym set-up'); await page.reload(); await expect(page.locator('#rec-g')).toBeVisible();
  await tap(page, '#go-g'); expect(await page.evaluate(() => cur().p)).toBe('g');
});

test('Start is on the screen without scrolling, and starts exactly what is shown', async ({ page }) => {
  await seed(page, { fail: 1 }); const b = await page.locator('#rs-h').boundingBox(), t = await page.locator('.tabs').boundingBox(); expect(b.y + b.height).toBeLessThan(t.y);
  const max = await page.locator('#maxp').textContent(), names = await page.locator('#ro-h').getAttribute('aria-label'); await tap(page, '#rs-h');
  const p = await page.evaluate(() => [nameOf(cur().plan.fail), listOf(cur().plan.list.map(q => nameOf(q.ex)))]); expect(max).toBe(p[0] + ' goes until failure'); expect(names).toBe('See the exercises: ' + p[1]);
});

test('time and rest open one at a time, close once picked, and are remembered', async ({ page }) => {
  await seed(page); await expect(page.locator('.optl')).toHaveCount(0); await tap(page, '#oc-mins'); await expect(page.locator('#mi-45')).toHaveAttribute('aria-pressed', 'true'); await tap(page, '#oc-rest'); await expect(page.locator('.optl')).toHaveCount(1);
  await tap(page, '#rl-120'); await expect(page.locator('.optl')).toHaveCount(0); await expect(page.locator('#oc-rest')).toContainText('2 min rest'); await tap(page, '#oc-mins'); await tap(page, '#mi-0'); await expect(page.locator('#oc-mins')).toContainText('Any length');
  await tap(page, '#oc-rest'); await tap(page, '#t-settings'); await tap(page, '#t-home'); await expect(page.locator('.optl')).toHaveCount(0);
});

test('this week: the days, the goal and the closest challenge, and nothing before the first workout', async ({ page }) => {
  await seed(page, { goal: 3 }); await expect(page.locator('#wkd h2')).toHaveText('1 of 3 days this week'); await expect(page.locator('.dots .on')).toHaveText(['✓T']); await expect(page.locator('.dots .now')).toHaveText(['F']); await expect(page.locator('#wkc')).toContainText('+100');
  await tap(page, '#wkc'); await expect(page.locator('#aw-challenges')).toHaveAttribute('aria-pressed', 'true'); await tap(page, '#t-home'); await tap(page, '#wkd'); await expect(page.locator('h1')).toHaveText('History');
  await seed(page, { goal: 1 }); await page.evaluate(() => go('')); await expect(page.locator('#wkd h2')).toHaveText('Goal met this week');
  await page.evaluate(() => { localStorage.removeItem('workoutlog.day.2026-06-02'); localStorage.setItem('workoutlog.workouts', '{}'); }); await page.reload(); await expect(page.locator('#rec-h')).toBeVisible(); await expect(page.locator('#week1')).toHaveCount(0);
});

test('many places and long names fit the width', async ({ page }) => {
  await seed(page, {}, { collections: Object.fromEntries(['Home', 'Gym', 'A place with a long name', 'Hotel', 'Parents', 'Park'].map((name, i) => ['p' + i, { name, items: X, at: i, seen: 99 }])) });
  await expect(page.locator('.places button')).toHaveCount(7); expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0); await toPlace(page, 'Park'); await expect(page.locator('.setup')).toContainText('Park set-up');
});
