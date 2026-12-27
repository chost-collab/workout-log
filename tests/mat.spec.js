// On the mat: workouts that need only a mat, Pilates, and stretching.
const { test, expect } = require('@playwright/test');
const { toPlace } = require('./places');

test.use({ viewport: { width: 412, height: 891 }, isMobile: true, hasTouch: true });
let errors;
test.beforeEach(async ({ page }) => { errors = []; page.on('pageerror', e => errors.push(e.message)); await page.clock.install({ time: new Date(2026, 5, 5, 18, 0) }); await page.goto('./'); });
test.afterEach(() => expect(errors).toEqual([]));

const tap = async (page, s) => { await page.locator(s).first().tap(); await page.clock.runFor(900); await page.evaluate(() => { guard = null; }); };
const X = ['push-up', 'biceps-curl', 'dumbbell-row', 'goblet-squat', 'plank', 'sit-up'].map(i => 'x-' + i);
const seed = async (page, more = {}, prefs = {}) => {
  const at = +new Date(2026, 5, 4, 18), day = {}; ['x-goblet-squat', 'x-goblet-squat', 'x-dumbbell-row'].forEach((ex, i) => { day['s' + i] = { p: 'h', s: 'w1', ex, n: ex, w: 10, r: 10, u: 'kg', t: at + i * 6e4 }; });
  await page.evaluate(o => { for (const k in o) localStorage.setItem('workoutlog.' + k, JSON.stringify(o[k])); }, { collections: { h: { name: 'Home', items: X, at: 2, seen: 99, kit: { u: 'kg', w: { dumbbell: [5, 10] }, has: [], mid: 1 } }, g: { name: 'Gym', items: ['x-leg-press', 'x-lat-pulldown'], at: 1, seen: 99 } }, workouts: { w1: { p: 'h', n: 'Home', at, end: at + 18e5 } }, 'day.2026-06-04': day, prefs: { main: { unit: 'kg', place: 'h', rest: 90, ...prefs } }, ...more }); await page.reload();
};
const plan = page => page.evaluate(() => ({ ex: S.plan.list.map(q => q.ex), ends: S.plan.ends, mins: tuned(1, () => planMins(S.plan.list)) }));

test('every mat list is whole: names, words, pictures and movements', async ({ page }) => {
  const r = await page.evaluate(() => ({
    mats: MATS.filter(i => !libOf('x-' + i) || needOf(libOf('x-' + i))), pi: PILATES.filter(e => !(e.steps.length === 3 && e.avoid && e.works && TRAINS[e.move] && drawn(e.id) && AREAS[e.part])).map(e => e.id), st: STRETCHES.filter(s => !(s.say && s.feel && drawn(s.id) && poseOf(s.id) >= 0 && s.after.every(a => AREAS[a]))).map(s => s.id),
    ids: new Set([...PILATES, ...STRETCHES].map(e => e.id)).size, yoga: JSON.stringify([PILATES, STRETCHES]).match(/yoga|cobra|child|downward|cat.cow/i),
  }));
  expect(r).toEqual({ mats: [], pi: [], st: [], ids: 26, yoga: null });
});

test('nothing from the mat gets into normal plans, places, or what to add', async ({ page }) => {
  await seed(page);
  const r = await page.evaluate(() => {
    const bad = id => /^x-(pi|st)-/.test(id), c = here(), all = LIB.map(x => ({ id: x.id, part: x.part })), out = [];
    for (const a of [...Object.keys(AREAS).map(k => [k]), Object.keys(AREAS)]) for (const t of [0, 20, 60]) out.push(...makePlan(a, t, all).list.map(q => q.ex)); for (const x of LIB) { const s = swapsFor(x.id, all, []); out.push(...s.rec.map(e => e.id)); }
    for (const q of places()) { const p = pickFor(q); if (p) out.push(...p.list.map(e => e.ex)); out.push(...offers(q)); } return { bad: out.filter(bad), lib: LIB.filter(x => bad(x.id)).length, tried: out.length > 100 };
  });
  expect(r).toEqual({ bad: [], lib: 0, tried: true });
  await tap(page, '#ro-h'); await expect(page.locator('#planends')).toHaveCount(0); await expect(page.locator('body')).not.toContainText('Pilates'); await expect(page.locator('body')).not.toContainText('stretch');
});

test('mat plans fit the time and use only mat exercises, for every choice', async ({ page }) => {
  await seed(page);
  const r = await page.evaluate(() => { const bad = []; for (const kind of Object.keys(KINDS)) for (const area of matAreas({ kind })) for (const mins of MATMINS) for (const end of [0, 1]) { const p = matPlan({ kind, area, mins, end }), t = tuned(1, () => planTime(p.list)) + stSecs(p.ends), k = [kind, area, mins, end].join(' ');
    if (!p.list.length || t > mins * 60 + 25) bad.push(k + ' ' + t); if (p.list.some(q => !MATIDS.includes(q.ex) || kind === 'Pilates' && !isPilates(q.ex) || kind === 'Strength' && isPilates(q.ex) || !WORK[area].includes(ex(q.ex).part))) bad.push(k + ' wrong'); if (!!end !== !!p.ends.length) bad.push(k + ' ends'); if (area === 'Whole body' && mins >= 20 && new Set(p.list.map(q => ex(q.ex).part)).size < 3) bad.push(k + ' narrow'); if (area === 'Whole body' && t < mins * 45) bad.push(k + ' short ' + t); } return bad; });
  expect(r).toEqual([]);
});

test('a mat workout with stretches: made, swapped, logged, stretched and in History', async ({ page }) => {
  await seed(page); await toPlace(page, 'Gym'); await tap(page, '#matgo'); await expect(page.locator('#matend')).toHaveAttribute('aria-checked', 'false'); await tap(page, '#matmins-10'); await tap(page, '#matmake');
  let p = await plan(page); expect(p.ends).toEqual([]); expect(p.mins).toBeLessThanOrEqual(10); await tap(page, '#planends'); p = await plan(page); expect(p.ends.length).toBeGreaterThan(0); await expect(page.locator('#plansum')).toContainText('and ' + p.ends.length + ' stretch');
  await tap(page, '#ws-' + p.ends[0]); const to = (await page.locator('[id^=to-st]').first().getAttribute('id')).slice(3); await tap(page, '#to-' + to); expect((await plan(page)).ends).toContain(to);
  await tap(page, `#sx-${p.ex[0]}`); const sw = await page.evaluate(() => [...document.querySelectorAll('[id^=to-x]')].map(b => b.id.slice(3)).every(i => MATIDS.includes(i))); expect(sw).toBe(true); await tap(page, '[id^=to-x]');
  p = await plan(page); expect(p.ends).toContain(to); await tap(page, '#startplan'); await expect(page.locator('.head h1')).toHaveText('On the mat'); await expect(page.locator('#next')).toHaveCount(0); await expect(page.locator('#change')).toHaveCount(0);
  expect(await page.evaluate(() => [cur().p, cur().plan.mat, restPref(), going().left.length])).toEqual(['g', 1, 30, p.ex.length]); await expect(page.locator('#ends')).toHaveCount(0);
  await page.evaluate(() => { for (const q of [...going().left]) for (let i = 0; i < q.sets; i++) addSet(q.ex, 10, 0); }); await page.clock.runFor(7000); await page.evaluate(() => go('')); await expect(page.locator('#ends .go')).toBeVisible();
  await tap(page, '#endstretch'); const secs = await page.evaluate(() => stSecs(cur().plan.ends)); await page.clock.fastForward((secs + 2) * 1000); await expect(page.locator('#stname')).toHaveText('All done'); await tap(page, '#stok'); await expect(page.locator('#ends')).toContainText('Stretches done'); await expect(page.locator('#endstretch')).toHaveCount(0);
  await page.evaluate(() => { A.finish(); }); await page.clock.runFor(900); await page.evaluate(() => { noMoment(); go('history'); }); const row = page.locator('.day').first(); await expect(row).toContainText('Mat workout, Gym'); await expect(row).toContainText('Stretches'); await expect(page.locator('.day')).toHaveCount(2);
  await tap(page, '.day'); await expect(page.locator('#endlist')).toBeVisible();
});

test('stretching runs by itself, changes sides, and saves without touching anything else', async ({ page }) => {
  await seed(page); const sums = () => page.evaluate(() => JSON.stringify([groups().length, awardsNow().points ?? awardsNow().pts, muscleSets(progressLog(), Date.now()), pickFor(here()).list.map(q => q.ex), trainedIn(weekDays(0))])), before = await sums();
  await tap(page, '#matgo'); await tap(page, '#mt-st'); await expect(page.locator('#stsug')).toContainText('You trained them yesterday'); await tap(page, '#stmins-5'); await tap(page, '#stmake'); const ids = await page.evaluate(() => S.st.ids); await tap(page, '#stgo');
  await expect(page.locator('#stside')).toHaveText('Get into position'); await page.clock.runFor(10000); await expect(page.locator('#stside')).toHaveText(/First side|Hold/); const two = ids.findIndex(i => i === 'st-calf' || i === 'st-hip-flexor'); expect(two).toBe(0); await page.clock.fastForward(30000); await expect(page.locator('#stside')).toHaveText('Swap sides'); await expect(page.locator('#stfig')).toHaveAttribute('style', /scaleX/);
  await tap(page, '#stpause'); await page.clock.fastForward(60000); await expect(page.locator('#stside')).toHaveText('Swap sides'); await tap(page, '#stpause'); await page.clock.fastForward(40 * 14 * 1000); await expect(page.locator('#stname')).toHaveText('All done'); await tap(page, '#stok'); expect(await page.evaluate(() => route())).toBe('');
  const saved = await page.evaluate(() => Object.values(all('stretches'))); expect(saved).toHaveLength(1); expect(saved[0].list).toEqual(ids); expect(saved[0].t).toBe(await page.evaluate(i => stSecs(i), ids)); expect(await sums()).toBe(before);
  await tap(page, '#t-history'); await expect(page.locator('.day').first()).toContainText('Stretching, ' + Math.round(saved[0].t / 60) + ' min'); await tap(page, '.day'); await expect(page.locator('.prow')).toHaveCount(ids.length); await tap(page, '#stdel'); await expect(page.locator('.day')).toHaveCount(1); await page.evaluate(() => A.undo()); await expect(page.locator('.day')).toHaveCount(2);
  await tap(page, '#t-home'); await tap(page, '#matgo'); await expect(page.locator('#stsug')).toHaveCount(0);
});

test('stopping early keeps what was done, Carry on picks it up, and a reload comes back paused', async ({ page }) => {
  await seed(page); await page.evaluate(() => { go('mat'); }); await tap(page, '#mt-st'); await tap(page, '#stmake'); await tap(page, '#stgo'); await tap(page, '#stx'); await expect(page.locator('#toast')).toContainText('Stretching stopped'); expect(await page.evaluate(() => Object.keys(all('stretches')).length)).toBe(0);
  await tap(page, '#toast button'); await page.clock.fastForward(45000); await expect(page.locator('#stpause')).toHaveText('Carry on'); await tap(page, '#stpause'); await page.clock.fastForward(41000); await expect.poll(() => page.evaluate(() => G.did.length)).toBe(1); await tap(page, '#stskip'); await tap(page, '#stskip'); await tap(page, '#stx'); await expect(page.locator('#toast')).toContainText('Saved 1 stretch'); expect(await page.evaluate(() => Object.keys(all('stretches')).length)).toBe(1);
  await tap(page, '#toast button'); expect(await page.evaluate(() => Object.keys(all('stretches')).length)).toBe(0); await page.reload(); await expect(page.locator('#stpause')).toHaveText('Carry on'); expect(await page.evaluate(() => [G.did.length, !!G.stop])).toEqual([1, true]);
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); }); await tap(page, '#stpause'); await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await expect(page.locator('#stpause')).toHaveText('Carry on');
});

test('saved mat workouts, and all of it in a backup', async ({ page }) => {
  await seed(page); await page.evaluate(() => { S.mat = { ...matOf(), end: 1, mins: 15, kind: 'Pilates' }; go('mat'); }); await expect(page.locator('#matarea-Upper-body')).toHaveCount(0); await tap(page, '#matmake'); await tap(page, '#rl-60'); await tap(page, '#keepplan'); await page.fill('#rname', 'Easy mat'); await tap(page, '#savesaved');
  await page.evaluate(() => { put('stretches', 'a1', { at: Date.now(), end: Date.now() + 1, what: 'Legs', list: ['st-calf'], t: 80 }); go(''); });
  await expect(page.locator('.gh2 ~ .prow')).toContainText('Easy mat'); const was = await page.evaluate(() => JSON.stringify([all('plans'), all('stretches'), all('prefs').main.matrest, all('prefs').main.rest])); await page.locator('[id^=ss-]').tap(); await page.clock.runFor(900); const w = await page.evaluate(() => { addSet(cur().plan.list[0].ex, 9, 0); return cur(); }); expect(w.plan.mat).toBe(1); expect(w.plan.ends.length).toBeGreaterThan(0);
  const r = await page.evaluate(() => { A.finish(); const t = backupText(); eraseAll(); restore(readBackup(t)); const w = Object.values(all('workouts')).find(w => w.plan); for (const o of Object.values(db.plans)) o.used = 0; return [JSON.stringify([all('plans'), all('stretches'), all('prefs').main.matrest, all('prefs').main.rest]), w.plan.mat, w.plan.ends, w.plan.limit]; });
  const zero = JSON.parse(was); for (const o of Object.values(zero[0])) o.used = 0; expect(JSON.parse(r[0])).toEqual(zero); expect(r[1]).toBe(1); expect(r[2]).toEqual(w.plan.ends);
  const bad = await page.evaluate(() => { const b = JSON.parse(backupText()); b.stretches = { x: { at: 5, list: ['st-calf', 'nope', 'constructor'], what: '<b>', t: 'z' }, y: { list: ['st-calf'] }, z: { at: 5, list: 'st-calf' } }; return readBackup(JSON.stringify(b)).stretches; }); expect(Object.keys(bad)).toEqual(['x']); expect(bad.x.list).toEqual(['st-calf']); expect(bad.x.t).toBe(80);
});

test('how-to pages for Pilates and stretches, and a long title never widens the page', async ({ page }) => {
  await seed(page); const wide = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  for (const v of await page.evaluate(() => [...MATLIB.map(x => 'ex/' + x.id), ...STRETCHES.map(s => 'stretch/' + s.id)])) { await page.evaluate(v => go(v), v); await expect(page.locator('#fig svg').first().locator('path').first()).toBeAttached(); expect(await wide(), v).toBe(0); }
  await page.setViewportSize({ width: 340, height: 700 }); for (const v of ['mat', 'mat/stretch']) { await page.evaluate(v => go(v), v); expect(await wide(), v).toBe(0); } await page.evaluate(() => A.stgo()); await page.clock.runFor(100); expect(await page.evaluate(() => $('hold').scrollHeight - innerHeight)).toBeLessThanOrEqual(0);
});

test('Finish with stretches is only a name and a switch, on the picker and on the plan', async ({ page }) => {
  await seed(page); await page.evaluate(() => { go('mat'); }); await expect(page.locator('#matend')).toHaveText('Finish with stretches'); await expect(page.locator('#matend')).toHaveAttribute('aria-checked', 'false');
  await tap(page, '#matend'); await expect(page.locator('#matend')).toHaveText('Finish with stretches'); await expect(page.locator('#matend')).toHaveAttribute('aria-checked', 'true');
  await tap(page, '#matmake'); await expect(page.locator('#planends')).toHaveText('Finish with stretches');
});
