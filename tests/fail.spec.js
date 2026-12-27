// Until failure: the random pick in plans, high scores, medals and how these sets fit in with everything else.
const { test, expect } = require('@playwright/test');
const { toPlace } = require('./places');

test.use({ viewport: { width: 412, height: 891 }, isMobile: true, hasTouch: true });
let errors;
test.beforeEach(async ({ page }) => { errors = []; page.on('pageerror', e => errors.push(e.message)); await page.clock.install({ time: new Date(2026, 5, 5, 18, 0) }); await page.goto('./'); });
test.afterEach(() => expect(errors).toEqual([]));

const tap = async (page, s) => { await page.locator(s).first().tap(); await page.clock.runFor(900); await page.evaluate(() => { guard = null; }); };
const NAMES = ['biceps-curl', 'lateral-raise', 'push-up', 'overhead-press', 'dumbbell-row', 'plank', 'hammer-curl', 'incline-dumbbell-press'];
const set = (ex, w, r, t, more) => ({ p: 'h', s: 'w1', ex: 'x-' + ex, n: ex, w, r, u: 'kg', t, ...more });
// Home with some dumbbells, and one workout two days ago with 3 sets of most things.
const seed = async (page, prefs = {}, more = {}) => {
  const at = +new Date(2026, 5, 3, 18, 0), old = {}; NAMES.slice(0, 6).forEach((n, i) => { for (let k = 0; k < 3; k++) old[`o${i}${k}`] = set(n, n === 'push-up' || n === 'plank' ? 0 : 10, n === 'plank' ? 30 : 10, at + (i * 3 + k) * 6e4); });
  await page.evaluate(o => { for (const k in o) localStorage.setItem('workoutlog.' + k, JSON.stringify(o[k])); }, { collections: { h: { name: 'Home', items: NAMES.map(n => 'x-' + n), at: 2, seen: 99, kit: { u: 'kg', w: { dumbbell: [5, 10, 16] }, has: ['bench', 'bench-flat', 'bench-mid'], mid: 1 } } }, prefs: { main: { unit: 'kg', place: 'h', rest: 90, ...prefs } }, workouts: { w1: { p: 'h', n: 'Home', at, end: at + 36e5 } }, 'day.2026-06-03': old, ...more }); await page.reload(); };
const plan = (page, ...ids) => page.evaluate(ids => { S.plan = { p: 'h', areas: ['Arms'], limit: 0, swaps: [], pairs: [], list: ids.map(i => planItem('x-' + i, 3)) }; go('plan/list'); }, ids);
const start = async (page, fail, ...ids) => { await plan(page, ...ids); await tap(page, '#startplan'); if (fail) await page.evaluate(f => { setPlan(cur().id, { ...cur().plan, fail: 'x-' + f }); render(); }, fail); };
const today = page => page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('workoutlog.day.2026-06-05') || '{}')).sort((a, b) => a.t - b.t).map(s => [s.ex.slice(2), s.w, s.r, s.f || 0, s.m ?? -1]));
const picked = page => page.evaluate(() => cur().plan.fail);

test('off by default; once on, a plan picks one safe exercise, which stays after a reload', async ({ page }) => {
  await seed(page); await plan(page, 'biceps-curl', 'overhead-press', 'push-up'); await expect(page.locator('#flcard')).toHaveCount(0); await page.evaluate(() => go('settings'));
  await expect(page.locator('#failset')).toHaveAttribute('aria-checked', 'false'); await tap(page, '#failset'); await expect(page.locator('#failset')).toHaveAttribute('aria-checked', 'true');
  await plan(page, 'biceps-curl', 'overhead-press', 'push-up', 'hammer-curl'); const name = () => page.locator('#flcard b').textContent(), a = await name();
  await page.reload(); expect(await name()).toBe(a); await tap(page, '#failagain'); const b = await name(); expect(b).not.toBe(a);
  await tap(page, '#failagain'); expect(await name()).toBe(a); // overhead press isn't safe to fail on, hammer curl has never been done
  await tap(page, '#failnot'); expect(await name()).toBe('No failure set today'); await tap(page, '#failnot'); expect(await name()).toBe(a);
  await tap(page, '#startplan'); const p = await picked(page); expect(a).toContain(p === 'x-push-up' ? 'Push-up' : 'Biceps curl'); await page.reload(); expect(await picked(page)).toBe(p);
});

test('every pick is safe to fail on alone, and what isn’t gets a warning', async ({ page }) => {
  await seed(page); const bad = await page.evaluate(() => SAFE.filter(i => !LIB.some(x => bare(x.id) === i) || /barbell|bench-press|squat-rack|lunge|deadlift|overhead/.test(i))); expect(bad).toEqual([]);
  expect(await page.evaluate(() => LIB.filter(x => !safeToFail(x.id) && !careFor(x.id)).map(x => x.id))).toEqual([]);
  await page.evaluate(() => go('fail/x-incline-dumbbell-press')); await expect(page.locator('#care')).toContainText('The weight is above you'); await page.evaluate(() => go('fail/x-push-up')); await expect(page.locator('#care')).toHaveCount(0);
});

test('the last set of the pick goes until failure, counts in the plan and wins a medal', async ({ page }) => {
  await seed(page, { fail: 1 }, { me: { main: { h: 175, w: 78, u: 'kg', y: 1990, sex: 'm' } } }); await start(page, 'biceps-curl', 'biceps-curl', 'push-up');
  await page.evaluate(() => { addSet('x-biceps-curl', 11, 10); addSet('x-biceps-curl', 11, 10); }); await page.clock.runFor(900);
  await expect(page.locator('#b-x-biceps-curl .flt')).toHaveText('Until failure'); await expect(page.locator('.flt')).toHaveCount(1); await tap(page, '#b-x-biceps-curl');
  await page.locator('#flr').fill('14'); await expect(page.locator('#flmed .on')).toHaveCount(2); await page.reload(); await expect(page.locator('#flr')).toHaveValue('14'); await tap(page, '#failsave');
  await expect(page.locator('.tag2')).toHaveText('Bronze medal'); await expect(page.locator('.failed h1')).toHaveText('10 kg × 14'); expect((await today(page)).at(-1)).toEqual(['biceps-curl', 10, 14, 1, 1]);
  await tap(page, '#failundo'); expect((await today(page)).length).toBe(2); await tap(page, '#flm'); await tap(page, '#failsave'); expect((await today(page)).at(-1)).toEqual(['biceps-curl', 10, 13, 1, 1]);
  await tap(page, '#failon'); await expect(page.locator('#today')).toContainText('3 of 6 sets'); await expect(page.locator('.box.next')).toContainText('Push-up'); await expect(page.locator('#resting')).toBeVisible();
  await tap(page, '#today'); await expect(page.locator('.fmax')).toHaveCount(1);
  await page.evaluate(() => { S.awtab = 'scores'; go('awards'); }); await expect(page.locator('#hs-x-biceps-curl')).toContainText('10 kg × 13'); await page.evaluate(() => go('ex/x-biceps-curl')); await expect(page.locator('#failrow')).toContainText('Bronze medal');
});

test('a normal set can be done instead, and two hard sets never drop the failure set', async ({ page }) => {
  await seed(page, { fail: 1 }); await start(page, 'biceps-curl', 'biceps-curl', 'push-up');
  await page.evaluate(() => { addSet('x-biceps-curl', 4, 10); addSet('x-biceps-curl', 4, 10); }); await page.clock.runFor(900); expect(await page.evaluate(() => going().list.find(q => q.ex === 'x-biceps-curl').sets)).toBe(3);
  await tap(page, '#b-x-biceps-curl'); await tap(page, '#failskip'); await expect(page.locator('.box.ask')).toBeVisible(); await expect(page.locator('.flt')).toHaveCount(0); await expect(page.locator('#failskip')).toHaveCount(0);
});

test('swapping the pick moves it, and undo puts it back', async ({ page }) => {
  await seed(page, { fail: 1 }); await start(page, 'biceps-curl', 'biceps-curl', 'overhead-press', 'push-up'); const swapTo = async to => { await page.evaluate(() => go('swap/x-biceps-curl')); await page.evaluate(to => A.swapto({ from: 'x-biceps-curl', id: to }), to); await page.clock.runFor(900); };
  await swapTo('x-lateral-raise'); expect(await picked(page)).toBe('x-lateral-raise'); await page.evaluate(() => A.undo()); expect(await picked(page)).toBe('x-biceps-curl');
  await swapTo('x-incline-dumbbell-press'); expect(await picked(page)).toBe('x-push-up'); await page.evaluate(() => A.undo()); await swapTo(''); expect(await picked(page)).toBe('x-push-up');
});

test('failure sets don’t make the next suggestions too hard', async ({ page }) => {
  await seed(page); await page.evaluate(([a, b]) => { putWorkout('w2', { p: 'h', n: 'Home', at: a.t, end: a.t + 6e5, plan: { areas: [], limit: 0, list: [{ ex: 'x-push-up', sets: 3, first: 3, w: null, u: 'kg', aim: 10, why: 'same' }], start: [], swaps: [], log: [] } }); putSet('2026-06-04', 'a', { ...a, r: 11 }); putSet('2026-06-04', 'a2', { ...a, r: 11, t: a.t + 1 }); putSet('2026-06-04', 'b', b); putSet('2026-06-04', 'c', { ...b, ex: 'x-hammer-curl', w: 10, r: 20 }); },
    [set('push-up', 0, 11, +new Date(2026, 5, 4, 18), { s: 'w2' }), set('push-up', 0, 40, +new Date(2026, 5, 4, 18, 5), { s: 'w2', f: 1, m: 4 })]);
  const at = id => page.evaluate(id => { const q = planItem('x-' + id, 3); return [q.aim, q.sets, base('x-' + id).r]; }, id); expect(await at('push-up')).toEqual([12, 3, 11]);
  const [aim, sets, r] = await at('hammer-curl'); expect(r).toBe(15); expect(aim).toBeLessThanOrEqual(16); expect(sets).toBe(3);
  // In the middle of a plan the aim stays as it was.
  await start(page, '', 'biceps-curl'); const was = await page.evaluate(() => going().list[0].aim); await page.evaluate(() => go('fail/x-biceps-curl')); await page.locator('#flr').fill('25'); await tap(page, '#failsave'); expect(await page.evaluate(() => { const q = going().list[0]; return [q.aim, q.w, q.sets, q.done]; })).toEqual([was, 10, 3, 1]);
});

test('levels: fitted to the person, harder each time, and none for a heavy single', async ({ page }) => {
  await seed(page); const t = (id, w, who) => page.evaluate(([id, w, who]) => targets('x-' + id, w, who)?.n, [id, w, who]), man = { sex: 0, kg: 77, age: 35 }, woman = { sex: 1, kg: 62, age: 35 };
  expect(await t('push-up', 0, man)).toEqual([15, 20, 25, 34, 41]); expect(await t('push-up', 0, { ...man, age: 65 })).toEqual([6, 11, 17, 24, 30]); expect(await t('pull-up', 0, woman)).toEqual([1, 2, 6, 12, 19]);
  expect((await t('biceps-curl', 10, woman))[2]).toBeLessThan((await t('biceps-curl', 10, man))[2] || 99); expect(await page.evaluate(() => [medalFor('x-biceps-curl', 16, 4), medalFor('x-biceps-curl', 16, 5) >= 0])).toEqual([-1, true]);
  const wrong = await page.evaluate(() => [-1, 0, 1].flatMap(sex => LIB.flatMap(x => (x.body || holds(x.id) ? [0] : [2, 5, 10, 25, 60, 120]).map(w => [x.id, w, targets(x.id, w, { sex, kg: sex < 0 ? 0 : 90, age: 50 })]))).filter(([, , t]) => t && (t.n.length !== 5 || t.n.some((n, i) => i && n && n < t.n[i - 1] || i && !t.n[i - 1] && n || !(n >= 0)))).map(q => q.slice(0, 2))); expect(wrong).toEqual([]);
});

test('a hold is timed after 5 seconds to get ready, and survives a reload', async ({ page }) => {
  await seed(page); await toPlace(page, 'h'); await tap(page, '#go-h'); await page.evaluate(() => go('fail/x-plank')); await tap(page, '#failtime'); await expect(page.locator('#flsay')).toHaveText('Get ready'); await tap(page, '#failstop'); await expect(page.locator('#flr')).toHaveValue('30'); expect(await today(page)).toEqual([]);
  await tap(page, '#failtime'); await page.clock.runFor(34200); await page.reload(); await page.clock.runFor(30000); await expect(page.locator('#flsay')).toHaveText('Hold on'); await expect(page.locator('#flclock')).toHaveText(/^1:0\d$/); await expect(page.locator('#flmed .on').first()).toBeVisible();
  await tap(page, '#failstop'); expect(+await page.locator('#flr').inputValue()).toBeGreaterThan(59); await tap(page, '#failsave'); expect((await today(page))[0][3]).toBe(1);
  await page.evaluate(() => go('fail/x-plank')); await tap(page, '#failtime'); await tap(page, '#back'); expect(await page.evaluate(() => [S.fail, timing()])).toEqual([null, false]);
});

test('works outside a workout, editing a set works its medal out again, and a warm-up has none', async ({ page }) => {
  await seed(page); await page.evaluate(() => go('ex/x-push-up')); await tap(page, '#failrow'); await expect(page.locator('#failsave')).toHaveText('Start a workout and save it'); await page.locator('#flr').fill(''); await tap(page, '#failsave'); expect(await today(page)).toEqual([]);
  await page.locator('#flr').fill('60'); await tap(page, '#failsave'); expect(await today(page)).toEqual([['push-up', 0, 60, 1, 4]]);
  const edit = (r, wu) => page.evaluate(([r, wu]) => { const id = Object.keys(setsOf(dayId()))[0]; A.editset({ d: dayId(), id }); S.sheet.v.r = r; if (wu) S.sheet.wu = true; A.saveset(); }, [r, wu]);
  await edit(2); expect((await today(page))[0]).toEqual(['push-up', 0, 2, 1, -1]); await edit(60); expect((await today(page))[0][4]).toBe(4); await edit(60, 1); expect((await today(page))[0]).toEqual(['push-up', 0, 60, 0, -1]);
});

test('each medal pays once, with the levels below it, and shows after Finish', async ({ page }) => {
  await seed(page); const pts = await page.evaluate(() => { const D = (d, m) => ({ t: +new Date(2026, 5, d, 18), day: '2026-06-0' + d, p: 'h', mins: 20, sets: [{ id: 'x-push-up', w: 0, r: 10, ...(m >= 0 ? { m } : {}) }] }), a = awards([D(1, 2), D(2, 1), D(3, 3), D(4, 3)], +new Date(2026, 5, 5)), b = awards([D(1), D(2), D(3), D(4)], +new Date(2026, 5, 5)); return [a.medals.map(q => [q.m, q.pts]), a.points - b.points]; });
  expect(pts).toEqual([[[2, 70], [3, 80]], 150]);
  await page.evaluate(() => go('fail/x-push-up')); await page.locator('#flr').fill('60'); await tap(page, '#failsave'); await tap(page, '#failon'); await page.evaluate(() => A.finish()); await page.clock.runFor(1500); await expect(page.locator('#emed')).toContainText('Neon, elite level'); await expect(page.locator('#emed')).toContainText('+310');
});

test('a backup keeps the setting, the pick, the mark and the medal, and drops nonsense', async ({ page }) => {
  await seed(page, { fail: 1 }); await start(page, 'push-up', 'push-up', 'biceps-curl'); await page.evaluate(() => go('fail/x-push-up')); await page.locator('#flr').fill('60'); await tap(page, '#failsave');
  const b = await page.evaluate(() => { const b = readBackup(backupText()), w = Object.values(b.workouts).find(w => w.plan), s = Object.values(b.days['2026-06-05'])[0]; const o = JSON.parse(backupText()); o.prefs.main.fail = 'yes'; for (const w of Object.values(o.workouts)) if (w.plan) w.plan.fail = '<b>'; for (const s of Object.values(o.days['2026-06-05'])) s.m = 9; const x = readBackup(JSON.stringify(o)); return [b.prefs.main.fail, w.plan.fail, s.f, s.m, x.prefs.main.fail ?? null, Object.values(x.workouts).find(w => w.plan).plan.fail ?? null, Object.values(x.days['2026-06-05'])[0].m ?? null]; });
  expect(b).toEqual([1, 'x-push-up', 1, 4, null, null, null]);
});
