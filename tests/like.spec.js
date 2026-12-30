// Targets from similar exercises (like.js), and never dropping to a far lighter weight.
const { test, expect } = require('@playwright/test');

test.use({ viewport: { width: 412, height: 891 }, isMobile: true, hasTouch: true });
let errors;
test.beforeEach(async ({ page }) => { errors = []; page.on('pageerror', e => errors.push(e.message)); await page.clock.install({ time: new Date(2026, 5, 5, 18, 0) }); await page.goto('./'); });
test.afterEach(() => expect(errors).toEqual([]));

const tap = async (page, s) => { await page.locator(s).first().tap(); await page.clock.runFor(900); await page.evaluate(() => { guard = null; }); };
const DB = [2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24], HOME = ['overhead-press', 'dumbbell-bench-press', 'incline-dumbbell-press', 'biceps-curl', 'hammer-curl', 'goblet-squat', 'push-up', 'diamond-push-up', 'plank'];
// done: [exercise, days ago, weight, reps, place]. Each is a finished workout of three sets.
const seed = async (page, done, { w = { dumbbell: DB }, more = {} } = {}) => {
  await page.evaluate(([done, items, w, more]) => {
    const put = (k, v) => localStorage.setItem('workoutlog.' + k, JSON.stringify(v)), full = i => i === 'dumbbell-bench-press' ? 'u-' + i : 'x-' + i, days = {}, workouts = {};
    for (const k of Object.keys(localStorage)) if (/^workoutlog\.(day\.|starts)/.test(k)) localStorage.removeItem(k);
    done.forEach(([ex, ago, kg, r, p = 'h'], n) => { const at = Date.now() - ago * 864e5 + n * 1000, d = dayId(new Date(at)); workouts['w' + n] = { p, n: 'Home', at, end: at + 18e5 }; for (const i of [1, 2, 3]) (days[d] ||= {})['s' + n + i] = { p, s: 'w' + n, ex: full(ex), n: '', w: kg, r, u: 'kg', t: at + i * 1000 }; });
    const all = LIB.map(x => x.id);
    put('collections', { h: { name: 'Home', items: items.map(i => all.find(a => a.slice(2) === i) || full(i)), kit: { u: 'kg', w, has: ['bench', 'bench-flat', 'bench-mid'], mid: 1 }, at: 2, seen: 99 }, g: { name: 'Gym', items: ['x-overhead-press'], at: 1, seen: 99 } });
    put('prefs', { main: { unit: 'kg', place: 'h', rest: 90 } }); put('workouts', workouts); for (const d in days) put('day.' + d, days[d]); for (const k in more) put(k, more[k]);
  }, [done, HOME, w, more]); await page.reload();
};
const item = (page, id) => page.evaluate(id => planItem(id, 3), id);
const BENCH = 'u-dumbbell-bench-press';

test('a new exercise starts from similar ones, on the light side', async ({ page }) => {
  await seed(page, [['incline-dumbbell-press', 3, 16, 10]]);
  const q = await item(page, BENCH); expect(q.why).toBe('like'); expect(q.like).toEqual(['x-incline-dumbbell-press']);
  expect(q.w).toBeGreaterThan(8); expect(q.w).toBeLessThanOrEqual(16); expect(q.aim).toBeGreaterThanOrEqual(8); expect(q.sets).toBe(3);
  expect(await page.evaluate(q => whyText(q), q)).toBe('From your incline dumbbell press');
  // Nothing alike, nothing lately, or a hold: as before.
  expect((await item(page, 'x-biceps-curl')).why).toBe('new'); expect((await item(page, 'x-plank')).why).toBe('new'); expect((await item(page, 'x-push-up')).why).toBe('new');
  await seed(page, [['incline-dumbbell-press', 80, 16, 10]]); expect((await item(page, BENCH)).why).toBe('new');
});

test('more similar exercises done heavier give a heavier start, and a test comes first', async ({ page }) => {
  const at = async kg => { await seed(page, [['biceps-curl', 3, kg, 10]]); return item(page, 'x-hammer-curl'); }, a = await at(8), b = await at(16);
  expect(a.w).toBeLessThanOrEqual(8); expect(b.w).toBeGreaterThan(a.w); expect(b.w).toBeLessThanOrEqual(16);
  await seed(page, [['biceps-curl', 3, 16, 10]], { more: { starts: { 'x-hammer-curl': { w: 6, r: 9, u: 'kg', t: 5 } } } }); expect(await item(page, 'x-hammer-curl')).toMatchObject({ w: 6, aim: 9, why: 'found' });
});

test('a body weight move goes by reps on a similar one', async ({ page }) => {
  await seed(page, [['push-up', 2, 0, 14]]); const q = await item(page, 'x-diamond-push-up'); expect([q.w, q.why]).toEqual([null, 'like']); expect(q.aim).toBeLessThan(14); expect(q.aim).toBeGreaterThan(2);
  await page.evaluate(() => { const l = [planItem('x-diamond-push-up', 3)]; begin(here(), { areas: ['Chest'], limit: 0, list: l, start: l, swaps: [], log: [] }); show(); });
  await expect(page.locator('#b-x-diamond-push-up .aim')).toHaveText(`Try ${q.aim} reps`);
});

test('the workout says where the start is from, and the test is still there', async ({ page }) => {
  await seed(page, [['incline-dumbbell-press', 3, 16, 10]]);
  await page.evaluate(id => { const l = [planItem(id, 3), planItem('x-incline-dumbbell-press', 3)]; begin(here(), { areas: ['Chest'], limit: 0, list: l, start: l, swaps: [], log: [] }); show(); }, BENCH);
  await expect(page.locator('#likecard')).toContainText(/New to you: try \d+ kg × \d+/); await expect(page.locator('#likecard')).toContainText('Worked out from your incline dumbbell press');
  const q = await page.evaluate(() => going().list[0]); await expect(page.locator('#b-' + BENCH + ' .aim')).toHaveText(`Try ${q.w} kg × ${q.aim}`);
  // Kept in a backup.
  const back = await page.evaluate(() => { const o = JSON.parse(backupText()); for (const w of Object.values(o.workouts)) if (!w.end) w.end = w.at + 5; return Object.values(readBackup(JSON.stringify(o)).workouts).find(w => w.plan).plan; }); expect(back.list[0]).toMatchObject({ why: 'like', like: ['x-incline-dumbbell-press'] });
  await tap(page, '#findcardgo'); await expect(page.locator('#findgo')).toBeVisible(); await page.goBack(); await page.clock.runFor(900);
  await page.evaluate(id => { const q = going().list[0]; addSet(id, q.aim, q.w); noMoment(); render(); }, BENCH); await expect(page.locator('#likecard')).toHaveCount(0);
});

test('a backup keeps how long ago and which exercises, and cleans what it does not know', async ({ page }) => {
  await seed(page, []);
  const l = await page.evaluate(() => { const q = { ex: 'x-hammer-curl', sets: 3, first: 3, w: 8, u: 'kg', aim: 10 }, o = JSON.parse(backupText()); o.workouts = { a: { p: 'h', n: 'Home', at: 5, end: 9, plan: { areas: ['Arms'], limit: 0, start: [], swaps: [], log: [], list: [{ ...q, why: 'rusty', like: ['x-biceps-curl', '<b>', 7], days: 40, f: .9 }, { ...q, ex: 'x-biceps-curl', why: 'zzz', like: 'no', days: -4, f: 'a' }] } } }; return readBackup(JSON.stringify(o)).workouts.a.plan.list; });
  expect(l[0]).toMatchObject({ why: 'rusty', like: ['x-biceps-curl'], days: 40, f: .9 }); expect(l[1].why).toBe('same'); expect('like' in l[1] || 'days' in l[1]).toBe(false);
  expect(await page.evaluate(() => [whyText({ ex: 'x-hammer-curl', why: 'like' }), whyText({ ex: 'x-hammer-curl', why: 'rusty', w: 8, u: 'kg', aim: 8 })])).toEqual(['From similar exercises', 'Not done for a while, so a bit easier']);
});

test('after weeks away it is a bit easier, unless similar ones went up', async ({ page }) => {
  await seed(page, [['biceps-curl', 14, 16, 10]]); expect((await item(page, 'x-biceps-curl')).why).not.toBe('rusty');
  await seed(page, [['biceps-curl', 49, 16, 10]]); const q = await item(page, 'x-biceps-curl'); expect(q).toMatchObject({ why: 'rusty', days: 49 }); expect(q.w * (1 + q.aim / 30)).toBeLessThan(16 * (1 + 11 / 30)); expect(q.w).toBeGreaterThanOrEqual(12);
  expect(await page.evaluate(q => whyText(q), q)).toBe('Last done 7 weeks ago, so a bit easier');
  await seed(page, [['biceps-curl', 49, 12, 10], ['hammer-curl', 50, 12, 10], ['hammer-curl', 3, 16, 12]]); const up = await item(page, 'x-biceps-curl'); expect(up.why).toBe('rusty'); expect(up.f).toBeGreaterThan(1);
  expect(await page.evaluate(q => whyText(q), up)).toBe('Last done 7 weeks ago. Your hammer curl has gone up since');
  // Done lately somewhere else isn't a break.
  await seed(page, [['overhead-press', 49, 12, 10], ['overhead-press', 4, 12, 10, 'g']]); expect((await item(page, 'x-overhead-press')).why).not.toBe('rusty');
});

test('after weeks away it never drops to a far lighter weight', async ({ page }) => {
  await seed(page, [['biceps-curl', 49, 10, 10]], { w: { dumbbell: [4, 10, 15] } }); const q = await item(page, 'x-biceps-curl'); expect(q.w).toBe(10); expect(q.aim).toBeLessThan(10); expect(q.aim).toBeGreaterThan(3); expect(q.why).toBe('rusty');
});

test('with only a far lighter weight below, the weight and the set stay and reps build up', async ({ page }) => {
  await seed(page, [['biceps-curl', 3, 10, 8]], { w: { dumbbell: [4, 10, 15] } });
  const lo = await page.evaluate(() => rangeFor('x-biceps-curl')[0]); expect(lo).toBe(10);
  expect(await item(page, 'x-biceps-curl')).toMatchObject({ w: 10, aim: 9, sets: 3, why: 'more' });
  const after = (rs, w = 10) => page.evaluate(([rs, w]) => { const q = afterSet('x-biceps-curl', rs.map(r => ({ w, r })), 3, stepsAt('x-biceps-curl')); return [q.w, q.aim, q.drop]; }, [rs, w]);
  expect(await after([8])).toEqual([10, 8, false]); expect(await after([8, 8])).toEqual([10, 8, false]); expect(await after([8, 5])).toEqual([10, 5, true]); // a big fall still ends it sooner
  expect((await after([5], 15))[0]).toBe(10); expect((await after([2]))[0]).toBe(4); // a sensible step down, or a set far too heavy
  // In a workout: two sets of 8 against 10 and the third is still there.
  await page.evaluate(() => { const l = [planItem('x-biceps-curl', 3)]; begin(here(), { areas: ['Arms'], limit: 0, list: l, start: l, swaps: [], log: [] }); show(); for (const i of [1, 2]) { addSet('x-biceps-curl', 8, 10); noMoment(); } });
  await expect(page.locator('#b-x-biceps-curl')).toContainText('Set 3 of 3'); await expect(page.locator('#b-x-biceps-curl .aim')).toHaveText('Try 10 kg × 8');
});

test('a new exercise does not start on a far lighter weight when the next one up can be done for a few reps', async ({ page }) => {
  const w = { dumbbell: [2, 4, 10, 15] };
  await seed(page, [['biceps-curl', 3, 10, 12]], { w }); const q = await item(page, 'x-hammer-curl'); expect(q.why).toBe('like'); expect(q.w).toBe(10); expect(q.aim).toBeGreaterThanOrEqual(4); expect(q.aim).toBeLessThan(12);
  // Not strong enough for 10 kg yet, so the lighter one and more reps.
  await seed(page, [['biceps-curl', 3, 4, 15]], { w }); expect((await item(page, 'x-hammer-curl')).w).toBe(4);
  // With weights close together it is the lighter one, as before.
  await seed(page, [['biceps-curl', 3, 10, 12]]); const near = await item(page, 'x-hammer-curl'); expect(near.w).toBeLessThanOrEqual(10); expect(near.aim).toBeGreaterThanOrEqual(10);
});

/* ---------- easing for tired muscles ---------- */
const OLD = [['overhead-press', 5, 12, 10], ['dumbbell-bench-press', 5, 18, 10], ['goblet-squat', 5, 20, 10], ['biceps-curl', 5, 10, 12]];
const begun = (page, ids = ['x-overhead-press', BENCH, 'x-goblet-squat']) => page.evaluate(ids => { const l = ids.map(i => planItem(i, 3)); begin(here(), { areas: ['Chest'], limit: 0, list: l, start: l, swaps: [], log: [] }); show(); }, ids);
const say = (page, id, ...sets) => page.evaluate(([id, sets]) => { for (const [r, w] of sets) { addSet(id, r, w); noMoment(); } render(); }, [id, sets]);
const at = (page, id) => page.evaluate(id => { const q = going().list.find(q => q.ex === id); return [q.w, q.aim, q.eased || 0, q.sets]; }, id);

test('falling short eases the ones that use the same muscles, and nothing else', async ({ page }) => {
  await seed(page, OLD); await begun(page); expect(await at(page, BENCH)).toEqual([18, 11, 0, 3]); await expect(page.locator('#tired')).toHaveCount(0);
  await say(page, 'x-overhead-press', [8, 12]); expect((await at(page, BENCH))[2]).toBe(0); // one short set is not enough
  await say(page, 'x-overhead-press', [8, 12], [7, 12]); expect(await at(page, BENCH)).toEqual([18, 9, 2, 3]); expect((await at(page, 'x-goblet-squat'))[2]).toBe(0);
  await expect(page.locator('#tired')).toContainText('1 exercise eased'); await expect(page.locator('#tired')).toContainText('about 3 reps a set under on overhead press, so one that uses the same muscles asks for fewer.');
  await expect(page.locator('#b-' + BENCH)).toContainText('3 sets, 2 reps fewer'); await expect(page.locator('#b-' + BENCH + ' .aim')).toHaveText('Try 18 kg × 9'); await expect(page.locator('#b-x-goblet-squat')).not.toContainText('fewer');
  // Kept over a reload, and one tap goes back.
  await page.reload(); await expect(page.locator('#b-' + BENCH + ' .aim')).toHaveText('Try 18 kg × 9');
  await tap(page, '#fulltargets'); await expect(page.locator('#tired')).toHaveCount(0); await expect(page.locator('#b-' + BENCH + ' .aim')).toHaveText('Try 18 kg × 11'); await page.reload(); expect((await at(page, BENCH))[2]).toBe(0);
});

test('normal tiredness, a lighter weight for more reps, or a first try change nothing', async ({ page }) => {
  await seed(page, OLD); await begun(page); await say(page, 'x-overhead-press', [11, 12], [10, 12], [9, 12]); expect((await at(page, BENCH))[2]).toBe(0);
  await seed(page, OLD); await begun(page); await say(page, 'x-overhead-press', [18, 10], [18, 10], [18, 10]); expect((await at(page, BENCH))[2]).toBe(0);
  await seed(page, OLD); await begun(page, ['x-incline-dumbbell-press', BENCH]); await say(page, 'x-incline-dumbbell-press', [4, 14], [4, 14], [4, 14]); expect((await at(page, BENCH))[2]).toBe(0);
});

test('correcting a mistyped set takes the easing away again', async ({ page }) => {
  await seed(page, OLD); await begun(page); await say(page, 'x-overhead-press', [6, 12], [6, 12]); expect((await at(page, BENCH))[2]).toBeGreaterThan(0);
  await page.evaluate(() => { for (const s of doneNow()) { const { id, d, ...o } = s; changeSet(d, id, { ...o, r: 11 }); } render(); }); expect(await at(page, BENCH)).toEqual([18, 11, 0, 3]); await expect(page.locator('#tired')).toHaveCount(0);
});

test('getting the eased reps counts as doing it: same weight, all the sets, and next time is no lower', async ({ page }) => {
  await seed(page, [...OLD.filter(o => o[0] !== 'dumbbell-bench-press'), ['dumbbell-bench-press', 5, 18, 8]]); await begun(page); await say(page, 'x-overhead-press', [6, 12], [6, 12], [6, 12]);
  const [w, aim, by] = await at(page, BENCH); expect([w, aim + by]).toEqual([18, 9]); expect(aim).toBeLessThan(8); // under its range of 8 to 12
  await say(page, BENCH, [aim, w]); expect(await at(page, BENCH)).toEqual([18, aim, by, 3]); await expect(page.locator('#b-' + BENCH)).toContainText('Set 2 of 3');
  await say(page, BENCH, [aim, w]); expect(await at(page, BENCH)).toEqual([18, aim, by, 3]);
  // Deleting them all starts it again, still eased.
  await page.evaluate(id => { for (const s of doneNow().filter(s => s.ex === id)) changeSet(s.d, s.id, null); render(); }, BENCH); expect(await at(page, BENCH)).toEqual([18, aim, by, 3]);
  await say(page, BENCH, [aim, w], [aim, w], [aim, w]); await page.evaluate(() => A.finish()); await page.clock.runFor(1000);
  const q = await item(page, BENCH); expect([q.w, q.sets, q.aim]).toEqual([18, 3, 9]);
  expect(await page.evaluate(id => Object.values(readBackup(backupText()).workouts).find(w => w.plan).plan.list.find(q => q.ex === id), BENCH)).toMatchObject({ eased: by, goal: 9 });
});

test('far under even the eased reps still goes down', async ({ page }) => {
  await seed(page, OLD); await begun(page); await say(page, 'x-overhead-press', [6, 12], [6, 12], [6, 12]); await say(page, BENCH, [3, 18]); expect((await at(page, BENCH))[0]).toBeLessThan(18);
});
