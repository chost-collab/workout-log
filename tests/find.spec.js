// Find your start: the short test for an exercise that is new, and what is done with its result.
const { test, expect } = require('@playwright/test');
const { toPlace } = require('./places');

test.use({ viewport: { width: 412, height: 891 }, isMobile: true, hasTouch: true });
let errors;
test.beforeEach(async ({ page }) => { errors = []; page.on('pageerror', e => errors.push(e.message)); await page.clock.install({ time: new Date(2026, 5, 5, 18, 0) }); await page.goto('./'); });
test.afterEach(() => expect(errors).toEqual([]));

const tap = async (page, s) => { await page.locator(s).first().tap(); await page.clock.runFor(900); await page.evaluate(() => { guard = null; }); };
const items = ['incline-dumbbell-press', 'biceps-curl', 'plank', 'dumbbell-hold', 'pull-up', 'inverted-row', 'push-up'].map(i => 'x-' + i);
const seed = async (page, more = {}) => { await page.evaluate(o => { for (const k in o) localStorage.setItem('workoutlog.' + k, JSON.stringify(o[k])); }, { collections: { h: { name: 'Home', items, at: 2, seen: 99, kit: { u: 'kg', w: { dumbbell: [5, 10, 15] }, has: ['bench', 'bench-flat', 'bench-mid', 'bar'], mid: 1 } }, g: { name: 'Gym', items: ['x-leg-press', 'x-assisted-pull-up', 'x-chest-press-machine'], at: 1, seen: 99 } }, prefs: { main: { unit: 'kg', place: 'h', rest: 90 } }, ...more }); await page.reload(); };
const today = page => page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('workoutlog.day.2026-06-05') || '{}')).sort((a, b) => a.t - b.t).map(s => [s.ex.slice(2), s.w, s.r, s.wu || 0]));
const starts = page => page.evaluate(() => JSON.parse(localStorage.getItem('workoutlog.starts') || '{}'));

test('a weight goes up until a set is hard, and the start is used from then on', async ({ page }) => {
  await seed(page); await page.evaluate(() => go('ex/x-incline-dumbbell-press')); await tap(page, '#findrow'); await expect(page.locator('[aria-pressed=true]')).toHaveText('5 kg');
  await tap(page, '#findgo'); await expect(page.locator('h1')).toHaveText('8 reps at 5 kg'); await tap(page, '#finddid'); await tap(page, '#ff-5');
  await expect(page.locator('.find')).toContainText('That’s a big jump'); expect(await today(page)).toEqual([]);
  await page.clock.runFor(60000); await page.reload(); await expect(page.locator('h1')).toHaveText('That was easy, so go up'); await expect(page.locator('#fclock')).toHaveText(/^1:0\d$/); // kept if Android reloads it
  await tap(page, '#findgo'); await tap(page, '#finddid'); await tap(page, '#ff-1');
  await expect(page.locator('.fgot')).toContainText('10 kg'); await expect(page.locator('.fgot')).toContainText('3 sets of 8 reps'); await expect(page.locator('.find')).toContainText('do 15 in every set, 15 kg is next');
  expect(await today(page)).toEqual([['incline-dumbbell-press', 5, 8, 1], ['incline-dumbbell-press', 10, 8, 0]]); expect((await starts(page))['x-incline-dumbbell-press']).toMatchObject({ w: 10, r: 8, u: 'kg' });
  await tap(page, '#findon'); await expect(page.locator('.box .o.same')).toHaveText('8 reps'); await tap(page, '.box .o.same'); await expect(page.locator('.box .o.same')).toHaveText('10 kg');
});

test('the result: never above what was tried, and lighter after a limit', async ({ page }) => {
  await seed(page); const f = (id, l, inc, ...t) => page.evaluate(([id, t, l, inc]) => { const g = startFrom('x-' + id, t.map(([w, r, spare]) => ({ w, r, spare })), l, inc); return [g.w, g.r]; }, [id, t, l, inc]);
  expect(await f('lateral-raise', [4.5, 10, 15], 0, [4.5, 8, 5], [10, 3, 0])).toEqual([4.5, 15]); expect(await f('leg-press', null, 5, [30, 8, 5], [40, 8, 5], [50, 8, 3])).toEqual([50, 8]);
  expect(await f('leg-press', null, 5, [30, 8, 0])).toEqual([25, 12]); expect(await f('biceps-curl', [10], 0, [10, 4, 0])).toEqual([10, 5]);
  expect(await f('assisted-pull-up', null, 5, [40, 8, 5], [30, 8, 1])).toEqual([30, 7]);
  const next = (id, w, l, inc) => page.evaluate(a => nextTry('x-' + a[0], a[1], a[2], a[3]), [id, w, l, inc]);
  expect(await next('leg-press', 40, null, 5)).toBe(50); expect(await next('biceps-curl', 15, [5, 10, 15], 0)).toBe(null); expect(await next('assisted-pull-up', 40, null, 5)).toBe(30); expect(await next('biceps-curl', 1, null, 2.5)).toBe(3.5);
});

test('stopping short counts as the limit, and stopping after an easy set still gives a start', async ({ page }) => {
  await seed(page); await toPlace(page, 'h'); await tap(page, '#go-h'); await page.evaluate(() => go('find/x-biceps-curl')); await tap(page, '#findgo'); for (let i = 0; i < 4; i++) await tap(page, '#frm'); await tap(page, '#finddid');
  await expect(page.locator('h1')).toHaveText('Your start'); expect((await today(page)).length).toBe(1); await tap(page, '#findon');
  await page.evaluate(() => go('find/x-incline-dumbbell-press')); await tap(page, '#fw0'); await tap(page, '#findgo'); await tap(page, '#finddid'); await tap(page, '#ff-5'); await tap(page, '#findend');
  await expect(page.locator('.fgot')).toContainText('5 kg'); await expect(page.locator('.fgot')).toContainText('11 reps');
});

test('holds are timed after 5 seconds to get ready, and body weight moves take one set', async ({ page }) => {
  await seed(page); await page.evaluate(() => go('find/x-plank')); await tap(page, '#findgo'); await expect(page.locator('h1')).toHaveText('Get ready');
  await tap(page, '#findstop'); await expect(page.locator('h1')).toHaveText('Find your start'); expect(await today(page)).toEqual([]); // too soon to be a hold
  await tap(page, '#findgo'); await page.clock.runFor(4600); await expect(page.locator('h1')).toHaveText('Hold it'); await page.clock.runFor(39000); await tap(page, '#findstop');
  await expect(page.locator('.fgot b')).toHaveText('30 sec'); const [[, w, r]] = await today(page); expect(w).toBe(0); expect(r).toBeGreaterThan(37); expect(r).toBeLessThan(42); await tap(page, '#findon');
  await page.evaluate(() => go('find/x-dumbbell-hold')); await tap(page, '#fw2'); await tap(page, '#findgo'); await page.clock.runFor(30000); await tap(page, '#findstop'); await expect(page.locator('.fgot')).toContainText('15 kg'); expect((await starts(page))['x-dumbbell-hold'].w).toBe(15); await tap(page, '#findon');
  await page.evaluate(() => go('find/x-pull-up')); await tap(page, '#findgo'); for (let i = 0; i < 5; i++) await tap(page, '#frm'); await tap(page, '#finddid');
  await expect(page.locator('.fgot b')).toHaveText('3 reps'); await expect(page.locator('.find')).toContainText('inverted row trains the same muscles');
});

test('a plan offers it for a new exercise, counts the last set, and carries on from the result', async ({ page }) => {
  await seed(page); await page.evaluate(() => { begin(here(), { areas: ['Chest'], limit: 0, list: ['x-incline-dumbbell-press', 'x-push-up'].map(i => planItem(i, 3)), start: [], swaps: [], log: [] }); show(); });
  await tap(page, '#findcardgo'); await tap(page, '#findgo'); await tap(page, '#finddid'); await tap(page, '#ff-3'); await expect(page.locator('#findon')).toHaveText('Carry on, 2 sets to go'); await tap(page, '#findon');
  const q = await page.evaluate(() => going().list.find(q => q.ex === 'x-incline-dumbbell-press')); expect([q.w, q.done]).toEqual([5, 1]); await tap(page, '#bk'); await expect(page.locator('#findcard')).toHaveCount(0);
  await page.evaluate(() => { const w = cur(), { id, ...o } = w; putWorkout(id, { ...o, plan: { ...o.plan, list: o.plan.list.toReversed() } }); render(); }); await expect(page.locator('#findcard')).toContainText('Push-up'); await tap(page, '#nofind'); await expect(page.locator('#findcard')).toHaveCount(0);
});

test('only for new exercises, and the result is in a backup', async ({ page }) => {
  await seed(page, { starts: { 'x-biceps-curl': { w: 10, r: 9, u: 'kg', t: 5 } }, 'day.2026-06-01': { a: { p: 'h', ex: 'x-push-up', n: 'Push-up', w: 0, r: 10, u: 'kg', t: +new Date(2026, 5, 1, 18) } } });
  await page.evaluate(() => go('ex/x-push-up')); await expect(page.locator('h1')).toHaveText('Push-up'); await expect(page.locator('#findrow')).toHaveCount(0);
  expect(await page.evaluate(() => { const q = planItem('x-biceps-curl', 3); return [q.w, q.aim, q.why]; })).toEqual([10, 9, 'found']);
  expect(await page.evaluate(() => readBackup(backupText()).starts)).toEqual({ 'x-biceps-curl': { w: 10, r: 9, u: 'kg', t: 5 } });
  await page.evaluate(() => { leave(); }); await page.clock.runFor(300); await toPlace(page, 'h'); await tap(page, '#go-h'); await tap(page, '#pt-all'); await tap(page, '#b-x-incline-dumbbell-press'); await page.tap('#setgo'); await tap(page, '#tst'); await expect(page.locator('h1')).toHaveText('Find your start');
});

test('going back in the middle of a hold test gives it up and lets the screen turn off, and a reload keeps it on', async ({ page }) => {
  await page.addInitScript(() => { window.locks = 0; Object.defineProperty(navigator, 'wakeLock', { value: { request: async () => { locks++; let on = 1; return { release: async () => { if (on) locks--; on = 0; } }; } } }); });
  await seed(page); await toPlace(page, 'h'); await tap(page, '#go-h'); await page.evaluate(() => go('find/x-plank')); await tap(page, '#findgo'); expect(await page.evaluate(() => locks)).toBe(1);
  await page.reload(); await page.clock.runFor(300); await expect(page.locator('#findstop')).toBeVisible(); expect(await page.evaluate(() => locks)).toBe(1);
  await page.goBack(); await page.clock.runFor(1200); expect(await page.evaluate(() => [locks, S.find])).toEqual([0, null]); expect(await today(page)).toEqual([]);
});

test('deleting the test’s sets from a plan goes back to the start it found', async ({ page }) => {
  await seed(page); await page.evaluate(() => { const l = ['x-incline-dumbbell-press', 'x-push-up'].map(i => planItem(i, 3)); begin(here(), { areas: ['Chest'], limit: 0, list: l, start: l, swaps: [], log: [] }); show(); });
  await tap(page, '#findcardgo'); await tap(page, '#findgo'); await tap(page, '#finddid'); await tap(page, '#ff-3'); await tap(page, '#findon');
  expect(await page.evaluate(() => { const was = going().list[0]; for (const s of doneNow()) changeSet(s.d, s.id, null); const q = going().list.find(q => q.ex === was.ex); return [was.w, was.aim].join() === [q.w, q.aim].join() && q.w; })).toBe(5);
});

test('a test left half way is kept over a reload, and wrapped up when the workout ends or another test begins', async ({ page }) => {
  await seed(page); const half = async id => { await page.evaluate(id => A.find({ id }), id); await page.clock.runFor(900); await tap(page, '#findgo'); await tap(page, '#finddid'); await tap(page, '#ff-5'); await page.goBack(); await page.clock.runFor(1200); };
  await toPlace(page, 'h'); await tap(page, '#go-h'); await half('x-incline-dumbbell-press'); await page.reload(); await page.clock.runFor(900); expect(await page.evaluate(() => S.find.tries.length)).toBe(1);
  await half('x-biceps-curl'); expect((await today(page)).map(s => s[0])).toEqual(['incline-dumbbell-press']); await page.evaluate(() => A.finish()); await page.clock.runFor(1200);
  expect((await today(page)).map(s => s[0])).toEqual(['incline-dumbbell-press', 'biceps-curl']); expect(Object.keys(await starts(page)).length).toBe(2); expect(await page.evaluate(() => S.find)).toBe(null);
});

test('on the assisted pull-up, an easy set means less help and a hard one more', async ({ page }) => {
  await seed(page, { prefs: { main: { unit: 'kg', place: 'g' } } }); await page.evaluate(() => A.find({ id: 'x-assisted-pull-up' })); await expect(page.locator('.find')).toContainText('with a bit less help each time');
  await tap(page, '#findgo'); await expect(page.locator('h1')).toHaveText('8 reps at 40 kg of help'); await tap(page, '#finddid'); await tap(page, '#ff-5'); await expect(page.locator('h1')).toHaveText('That was easy, so use less help');
  expect(await page.evaluate(() => [[4, 0], [8, 0], [6, 3]].map(([r, spare]) => startFrom('x-assisted-pull-up', [{ w: 40, r, spare }], [20, 30, 40, 50, 60], 5)))).toEqual([{ w: 60, r: 8 }, { w: 40, r: 6 }, { w: 40, r: 7 }]);
});

test('once a set is logged after the test, that is what counts', async ({ page }) => {
  await seed(page); await toPlace(page, 'h'); await tap(page, '#go-h'); await page.evaluate(() => A.find({ id: 'x-biceps-curl' })); await tap(page, '#findgo'); await tap(page, '#finddid'); await tap(page, '#ff-3'); expect(await page.evaluate(() => !!startNow('x-biceps-curl'))).toBe(true);
  await page.clock.runFor(60000); expect(await page.evaluate(() => { addSet('x-biceps-curl', 9, 10); noMoment(); return startNow('x-biceps-curl'); })).toBe(null);
});

test('what happens next matches what the plans really do, also at the top of the range', async ({ page }) => {
  await seed(page); const say = (id, w, r, kind) => page.evaluate(a => whatNext('x-' + a[0], { w: a[1], r: a[2] }, a[3]), [id, w, r, kind]), then = (id, w, r) => page.evaluate(([id, w, r]) => { const q = startFor('x-' + id, [{ sets: [1, 2, 3].map(() => ({ w, r })) }], stepsAt('x-' + id), 3); return [q.w, q.sets, q.aim]; }, [id, w, r]);
  expect(await say('sit-up', 0, 15, 'body')).toBe('Your workouts start you on 15 reps, the most they ask for. Once you can do that in every set, another set is added if there’s time, up to 4. After that, try a harder exercise.'); expect(await then('sit-up', 0, 15)).toEqual([0, 4, 15]);
  expect(await say('push-up', 0, 14, 'body')).toBe('Your workouts start you on 14 reps and add one at a time. Once you can do 15 in every set, another set is added if there’s time, up to 4. After that, try a harder exercise.'); expect(await then('push-up', 0, 14)).toEqual([0, 3, 15]);
  expect(await say('plank', 0, 60, 'hold')).toContain('1 min, the most they ask for. Once you can do that in every set, another set'); expect(await then('plank', 0, 60)).toEqual([0, 4, 60]);
  expect(await say('dumbbell-hold', 10, 30, 'hold')).toBe('Your workouts start you on 30 sec and add 5 seconds at a time. Once you can hold 1 min in every set, 15 kg is next.'); expect(await then('dumbbell-hold', 10, 60)).toEqual([15, 3, 20]);
  expect(await say('biceps-curl', 15, 15, 'weight')).toBe('Your workouts start you here. 15 kg is the heaviest you have for this, so once you can do 15 in every set, another set is added if there’s time, up to 4.'); expect(await then('biceps-curl', 15, 15)).toEqual([15, 4, 15]);
  expect(await say('biceps-curl', 10, 15, 'weight')).toBe('Your workouts start you here. Once you can do 18 in every set, 15 kg is next.'); expect((await then('biceps-curl', 10, 15))[0]).toBe(10); expect((await then('biceps-curl', 10, 18))[0]).toBe(15);
});
