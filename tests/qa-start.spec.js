// QA checks on Find your start, shopping advice and what plan boxes suggest. Made-up places and workouts.
const { test, expect } = require('@playwright/test');

test.use({ viewport: { width: 412, height: 891 }, isMobile: true, hasTouch: true });
let errors;
test.beforeEach(async ({ page }) => { errors = []; page.on('pageerror', e => errors.push(e.message)); await page.clock.install({ time: new Date(2026, 5, 26, 18, 0) }); await page.goto('./'); });
test.afterEach(() => expect(errors).toEqual([]));

const tap = async (page, s) => { await page.locator(s).first().tap(); await page.clock.runFor(900); await page.evaluate(() => { guard = null; }); };
// past: [exercise, weight, reps], three sets of each two days ago.
const seed = async (page, place, unit = 'kg', past = []) => {
  await page.evaluate(([place, unit, past]) => {
    const s = (k, v) => localStorage.setItem('workoutlog.' + k, JSON.stringify(v)), kit = { u: 'kg', w: { dumbbell: [1, 4.5, 10, 15] }, has: ['bench', 'bench-flat', 'bench-low', 'bench-mid'] }, at = +new Date(2026, 5, 24, 17), D = {};
    s('collections', { h: { name: 'Home', items: LIB.filter(x => canDo(x, kit)).map(x => x.id), kit, at: 1, seen: 99 }, g: { name: 'Gym', items: ['x-assisted-pull-up', 'x-bench-press', 'x-leg-press', 'x-lat-pulldown'], at: 2, seen: 99 } }); s('prefs', { main: { unit, place, rest: 90 } });
    past.forEach(([ex, w, r], j) => { for (let q = 0; q < 3; q++) D[`s${j}${q}`] = { p: place, s: 'w', ex: 'x-' + ex, n: ex, w, r, u: unit, t: at + (j * 3 + q) * 6e4 }; }); if (past.length) { s('day.2026-06-24', D); s('workouts', { w: { p: place, n: 'Home', at, end: at + 27e5 } }); }
  }, [place, unit, past]);
  await page.reload();
};
const plan = (page, ...ids) => page.evaluate(ids => { const list = ids.map(i => planItem('x-' + i, 3)); begin(here(), { areas: ['Chest'], limit: 0, list, start: list, swaps: [], log: [] }); show(); }, ids);
const today = page => page.evaluate(() => Object.values(setsOf(dayId())).map(s => [s.w, s.r]));

test('when only the test was done, the next workout still starts where the test said', async ({ page }) => {
  await seed(page, 'h'); await plan(page, 'lateral-raise'); await tap(page, '#findcardgo'); await tap(page, '#findgo'); await tap(page, '#finddid'); await tap(page, '#ff-5'); await tap(page, '#findgo'); await tap(page, '#finddid'); await tap(page, '#ff-0');
  await expect(page.locator('.fgot')).toContainText('4.5 kg'); await tap(page, '#findon'); await page.evaluate(() => A.finish()); await page.clock.fastForward(3 * 864e5); await page.reload();
  expect(await page.evaluate(() => planItem('x-lateral-raise', 3).w)).toBe(4.5);
});

test('Back in the middle of a test does not lose the sets already done', async ({ page }) => {
  await seed(page, 'h'); await plan(page, 'lateral-raise'); await tap(page, '#findcardgo'); await tap(page, '#findgo'); await tap(page, '#finddid'); await tap(page, '#ff-5'); await page.goBack(); await page.clock.runFor(900);
  if (!(await today(page)).length) { await tap(page, '#findcardgo'); await expect(page.locator('.tries')).toContainText('4.5 kg × 8'); }
});

test('a hold that is left alone does not become a ten minute record', async ({ page }) => {
  await seed(page, 'h'); await plan(page, 'plank'); await tap(page, '#findcardgo'); await tap(page, '#findgo'); await page.clock.fastForward(45 * 6e4); await page.clock.runFor(1000);
  if (await page.locator('#findstop').count()) await tap(page, '#findstop'); for (const [, r] of await today(page)) expect(r).toBeLessThanOrEqual(300);
});

test('reaching your limit on the assisted pull-up starts you with more help, not the same', async ({ page }) => {
  await seed(page, 'g'); await plan(page, 'assisted-pull-up'); await tap(page, '#findcardgo'); await tap(page, '#findgo'); for (let i = 0; i < 4; i++) await tap(page, '#frm'); await tap(page, '#finddid');
  const s = await page.evaluate(() => startOfEx('x-assisted-pull-up')); expect(s.w).toBeGreaterThan(40); expect(s.r).toBeGreaterThanOrEqual(5);
});

test('the first weight is never well above the light one it aims for', async ({ page }) => {
  await seed(page, 'h'); expect(await page.evaluate(() => ['overhead-press', 'incline-dumbbell-press', 'lateral-raise'].map(i => firstTry('x-' + i).w))).toEqual([4.5, 4.5, 4.5]);
});

test('a plan box always says what tapping it offers, after every set', async ({ page }) => {
  for (const [place, unit, past] of [['h', 'kg', [['biceps-curl', 10, 12], ['lateral-raise', 4.5, 15], ['push-up', 0, 12], ['plank', 0, 40]]], ['g', 'lb', [['bench-press', 95, 10], ['leg-press', 180, 12], ['assisted-pull-up', 60, 8]]]]) {
    await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('workoutlog.')) localStorage.removeItem(k); }); await seed(page, place, unit, past); await plan(page, ...past.map(p => p[0]));
    for (const [id] of past) for (let i = 0; i < 3; i++) {
      const [box, offer] = await page.evaluate(([e, i]) => {
        history.replaceState(history.state, '', '#'); S.part = 'plan'; S.pick = null; render(); const same = () => document.querySelector('.box.ask .o.same'), box = document.getElementById('b-' + e).querySelector('.aim').textContent;
        S.pick = { id: e }; render(); const r = +same().dataset.n, text = same().textContent; let w = ''; if (!holds(e) && !ex(e).body) { S.pick = { id: e, r }; render(); w = same().textContent; } S.pick = null; addSet(e, r + i - 1, parseFloat(w) || 0); noMoment();
        return [box, 'Try ' + (w ? w + ' × ' + r : text)];
      }, ['x-' + id, i]);
      expect(box).toBe(offer);
    }
  }
});

test('buying something can be undone, also in a workout, and what was hidden stays hidden after a restore', async ({ page }) => {
  await seed(page, 'h', 'kg', [['goblet-squat', 15, 12]]); await plan(page, 'goblet-squat'); const kit = () => page.evaluate(() => { const c = all('collections').h; return JSON.stringify([c.kit, c.items]); }), was = await kit();
  await page.evaluate(() => A.shop({ id: 'h' })); await tap(page, '#bought'); expect(await kit()).not.toBe(was); await tap(page, '#toast button'); expect(await kit()).toBe(was); expect(await page.evaluate(() => !!cur())).toBe(true);
  await tap(page, '#notbuy'); const hid = await page.evaluate(() => all('collections').h.skip); expect(hid.length).toBe(1); expect(await page.evaluate(() => { const t = backupText(); put('collections', 'h', null); restore(readBackup(t)); return all('collections').h.skip; })).toEqual(hid);
});

const testLimit = async page => { await tap(page, '#findcardgo'); for (const felt of [5, 0]) { await tap(page, '#findgo'); await tap(page, '#finddid'); await tap(page, '#ff-' + felt); } await tap(page, '#findon'); };
const nextDay = async (page, place) => { await page.evaluate(() => A.finish()); await page.clock.fastForward(864e5); await page.evaluate(place => setPref({ place }), place); await page.reload(); };
test('a test that reached the limit at home does not start you at that limit after a day at the gym', async ({ page }) => {
  await seed(page, 'h'); await page.evaluate(() => { const c = all('collections').g; put('collections', 'g', { ...c, items: [...c.items, 'x-lateral-raise'] }); });
  await plan(page, 'lateral-raise'); await testLimit(page); await nextDay(page, 'g');
  await plan(page, 'lateral-raise'); await page.evaluate(() => { for (let i = 0; i < 3; i++) addSet('x-lateral-raise', 12, 6); noMoment(); }); await page.clock.runFor(900); await nextDay(page, 'h');
  expect(await page.evaluate(() => planItem('x-lateral-raise', 3).w)).toBe(4.5);
});

for (const back of [true, false]) test(`a workout that ends by itself keeps the sets of a half done test${back ? ', also after Back' : ''}`, async ({ page }) => {
  await seed(page, 'h'); await plan(page, 'lateral-raise'); await tap(page, '#findcardgo'); await tap(page, '#findgo'); await tap(page, '#finddid'); await tap(page, '#ff-5');
  if (back) { await page.goBack(); await page.clock.runFor(900); }
  await page.clock.fastForward(5 * 36e5); await page.reload(); await page.clock.runFor(900);
  expect(await page.evaluate(() => [!!cur(), Object.values(all('workouts')).length, days().flatMap(d => Object.values(setsOf(d)).map(s => [s.w, s.r]))])).toEqual([false, 1, [[4.5, 8]]]);
});
