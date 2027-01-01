// QA checks of the rest timer, week, body weight, saved workouts, warm-ups, notes, goal and supersets, in the corners the other tests leave out.
const { test, expect } = require('@playwright/test');
const { toPlace } = require('./places');
const fs = require('fs');

test.use({ viewport: { width: 412, height: 891 }, isMobile: true, hasTouch: true });
test.setTimeout(60000);
let errors;
test.beforeEach(async ({ page }) => { errors = []; page.on('pageerror', e => errors.push(e.message)); await page.clock.install({ time: new Date(2026, 5, 5, 18, 0) }); await page.goto('./'); });
test.afterEach(() => expect(errors).toEqual([]));

const x = i => 'x-' + i, day = d => `2026-0${d.getMonth() + 1}-${String(d.getDate()).padStart(2, '0')}`;
const push = ['chest-press-machine', 'incline-dumbbell-press', 'overhead-triceps-extension'].map(x), pull = ['lat-pulldown', 'seated-cable-row', 'biceps-curl'].map(x), legs = ['leg-press', 'romanian-deadlift', 'calf-raise'].map(x);
const more = ['lateral-raise', 'shoulder-press-machine', 'pec-fly-machine', 'dumbbell-row', 'dumbbell-bench-press', 'bent-over-row', 'incline-fly'].map(x);
const places = { g: { name: 'Gym', items: [...push, ...pull, ...legs, ...more], at: 1, seen: 99 }, h: { name: 'Home', items: [x('push-up'), x('biceps-curl')], kit: { u: 'kg', w: { dumbbell: [1, 4.5, 10, 15] }, has: [] }, at: 2, seen: 99 } };
// Four finished workouts. Legs were last trained 16 days ago.
const history = () => { const out = { workouts: {} }; [[16, legs], [9, pull], [4, push], [2, pull]].forEach(([ago, l], n) => { const d = new Date(2026, 5, 5 - ago, 17), sets = {}; l.forEach((ex, j) => { for (let q = 0; q < 3; q++) sets[`w${n}-${j}${q}`] = { p: 'g', s: 'w' + n, ex, n: ex.slice(2), w: [40, 14, 20][j], r: 9 + q, u: 'kg', t: +d + (j * 3 + q) * 18e4 }; }); out['day.' + day(d)] = sets; out.workouts['w' + n] = { p: 'g', n: 'Gym', at: +d, end: +d + 27e5 }; }); return out; };
const seed = async (page, extra = {}) => { await page.evaluate(o => { for (const k in o) localStorage.setItem('workoutlog.' + k, JSON.stringify(o[k])); }, { collections: places, prefs: { main: { unit: 'kg', place: 'g' } }, ...history(), ...extra }); await page.reload(); };
const get = (page, k) => page.evaluate(k => JSON.parse(localStorage.getItem('workoutlog.' + k) || '{}'), k);
const live = async page => Object.values(await get(page, 'workouts')).find(w => !w.end), today = page => get(page, 'day.2026-06-05');
const calm = page => page.waitForTimeout(900), tap = async (page, s) => { await page.locator(s).first().tap(); await calm(page); };
const plan = async (page, areas = ['Chest', 'Back']) => { await toPlace(page, 'g'); await tap(page, '#pl-g'); for (const a of areas) await page.tap('#ar-' + a); await tap(page, '#makeplan'); };
const names = page => page.locator('.prow .tx b').allInnerTexts(), mins = async page => Number((await page.textContent('#plansum')).match(/About (\d+)/)[1]);
const begin = async page => { await tap(page, '#startplan'); if (page.url().endsWith('#next')) await tap(page, '.recs .rec'); };
const next = page => page.locator('.box.next .hit').first().getAttribute('data-id'), log = async page => { await page.locator('.box.next .hit').first().tap(); await page.tap('#setgo'); await page.tap('#op1'); await page.tap('#op1'); await calm(page); };
const backup = async page => { await page.tap('#t-settings'); const [d] = await Promise.all([page.waitForEvent('download'), page.tap('#backup')]); return JSON.parse(fs.readFileSync(await d.path(), 'utf8')); };
const load = async (page, o) => { await page.setInputFiles('#file', { name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(o)) }); await expect(page.locator('dialog')).toContainText('Restore this backup?'); };

const wide = page => page.evaluate(() => document.documentElement.scrollWidth - 412);

test('warm-ups before midnight stay with a workout that carries on after it', async ({ page }) => {
  await page.clock.setSystemTime(new Date(2026, 5, 5, 23, 50)); await seed(page); await plan(page, ['Chest']); await begin(page); await tap(page, '#wu-0'); await tap(page, '#wu-1');
  await page.clock.fastForward(20 * 6e4); await expect(page.locator('#warm')).toContainText('Warmed up'); await log(page);
  await tap(page, '#finish'); await expect(page.locator('.chips.wu button')).toHaveCount(2); await tap(page, '#done'); await page.press('#edone', 'Enter'); await tap(page, '#t-history');
  await expect(page.locator('.day').first()).toContainText('Warm-up'); await expect(page.locator('.day').first()).toContainText('1 set');
  await page.locator('.day').first().tap(); await calm(page); await page.locator('.chips:not(.wu) button').first().tap(); await page.tap('#delset'); await page.goto('./'); await toPlace(page, 'g'); await tap(page, '#go-g');
  expect(Object.values(await get(page, 'day.2026-06-05')).filter(s => s.wu && s.s && !s.s.startsWith('w'))).toEqual([]);
});

test('saved workouts and warm-ups follow a change to pounds', async ({ page }) => {
  await seed(page, { plans: { s1: { n: 'Push', p: 'g', list: push.map(ex => ({ ex, sets: 3 })), areas: ['Chest'], bench: '', pairs: [], at: 1, used: 1 } }, weights: { '2026-06-01': { w: 70, u: 'kg' }, '2026-06-04': { w: 69.5, u: 'kg' } } });
  await page.tap('#t-settings'); await page.evaluate(() => { setPref({ unit: 'lb' }); render(); }); await page.tap('#t-progress'); await expect(page.locator('#bw')).toContainText('153.2 lb'); await expect(page.locator('#bw')).toContainText('Down 1.1 lb');
  await page.tap('#addw'); await page.fill('#bwin', '30'); await page.tap('#savew'); await expect(page.locator('#bw .err')).toContainText('45 and 880'); await page.fill('#bwin', '152.4'); await page.tap('#savew'); expect((await get(page, 'weights'))['2026-06-05']).toEqual({ w: 152.4, u: 'lb' });
  await page.goto('./'); await tap(page, '#ss-s1'); await expect(page.locator('#warm')).toContainText('lb'); await tap(page, '#wu-0'); const s = Object.values(await today(page))[0]; expect(s.u).toBe('lb'); await expect(page.locator('#wu-0')).toHaveAttribute('aria-pressed', 'true');
});

test('a saved workout copes with a deleted place and with exercises that went away', async ({ page }) => {
  const list = push.map(ex => ({ ex, sets: 3 })); await seed(page, { plans: { s1: { n: 'Push', p: 'g', list, areas: [], bench: '', pairs: [[push[0], push[1]]], at: 1, used: 1 }, s2: { n: 'Gone', p: 'zz', list, areas: [], bench: '', pairs: [], at: 1, used: 1 } } });
  await expect(page.locator('#sv-s1')).toBeVisible(); await expect(page.locator('#sv-s2')).toHaveCount(0);
  await page.evaluate(id => { const o = all('collections').g; put('collections', 'g', { ...o, items: o.items.filter(i => i !== id) }); render(); }, push[0]); await expect(page.locator('#sv-s1')).toContainText('2 exercises');
  await tap(page, '#ss-s1'); expect((await live(page)).plan.list.map(q => q.ex)).toEqual(push.slice(1)); expect((await live(page)).plan.pairs).toBeUndefined(); await log(page); expect(await wide(page)).toBeLessThanOrEqual(0);
});

test('long and odd names and notes fit and are shown as typed', async ({ page }) => {
  const n = '<b>Heavy Wednesday & shoulders 1', note = '<i>' + 'Seatonfourhandlesforwardpinatthebottomslow'.repeat(3).slice(0, 117);
  await seed(page, { plans: { s1: { n, p: 'g', list: push.map(ex => ({ ex, sets: 3 })), areas: [], bench: '', pairs: [], at: 1, used: 1 } }, notes: { [push[0]]: { g: note } } });
  await expect(page.locator('#sv-s1 b')).toHaveText(n); expect(await wide(page)).toBeLessThanOrEqual(0); await tap(page, '#sv-s1'); expect(await wide(page)).toBeLessThanOrEqual(0);
  await begin(page); await page.locator('.box.next .hit').first().tap(); await page.tap('#setgo'); await expect(page.locator('.box.ask .nt')).toHaveText(note); expect(await wide(page)).toBeLessThanOrEqual(0); await page.tap('#ot'); expect(await wide(page)).toBeLessThanOrEqual(0);
  await page.reload(); await page.tap('#bk'); await page.tap('#setcancel'); await log(page); await tap(page, '#finish'); await tap(page, '#done'); await page.press('#edone', 'Enter'); await tap(page, '#t-history'); await expect(page.locator('.day').first()).toContainText(n); expect(await wide(page)).toBeLessThanOrEqual(0);
});

test('a long name without spaces does not push the page wider than the phone', async ({ page }) => {
  await seed(page, { plans: { s1: { n: 'W'.repeat(32), p: 'g', list: push.map(ex => ({ ex, sets: 3 })), areas: [], bench: '', pairs: [], at: 1, used: 1 } } });
  expect(await wide(page)).toBeLessThanOrEqual(0); await tap(page, '#sv-s1'); expect(await wide(page)).toBeLessThanOrEqual(0);
});

test('a whole workout of supersets takes turns and finishes', async ({ page }) => {
  await seed(page, { prefs: { main: { unit: 'kg', place: 'g', ss: 1, ssf: 1 } } }); await plan(page, ['Chest', 'Back']); await tap(page, '#startplan'); if (page.url().endsWith('#next')) { await tap(page, '.recs .rec'); }
  const pairs = (await live(page)).plan.pairs, seq = [], rests = []; for (let i = 0; i < 40; i++) { if (page.url().endsWith('#next')) { await tap(page, '.recs .rec'); continue; } if (!await page.locator('.box.next').count()) break; const e = await next(page); seq.push(e); await log(page); rests.push(await page.locator('#restleft').textContent().catch(() => 'none')); if (i === 0) await page.clock.fastForward(3e4); }
   await expect(page.locator('#today')).toContainText('Plan done');
  expect(pairs.length).toBeGreaterThan(0); for (const [a, b] of pairs) { const l = seq.filter(e => e === a || e === b); for (let i = 1; i < l.length; i++) expect(l[i]).not.toBe(l[i - 1]); }
});

test('adding an exercise by tapping after supersets, with uneven sets in a pair', async ({ page }) => {
  await seed(page, { plans: { s1: { n: 'Pair', p: 'g', list: [{ ex: push[0], sets: 4 }, { ex: pull[2], sets: 3 }], areas: ['Chest'], bench: '', pairs: [[push[0], pull[2]]], at: 1, used: 1 } } });
  await tap(page, '#ss-s1'); const seq = []; for (let i = 0; i < 12 && await page.locator('.box.next').count(); i++) { if (page.url().endsWith('#next')) { await tap(page, '.recs .rec'); continue; } seq.push(await next(page)); await log(page); }
  await tap(page, '#addmore'); await page.locator('[id^="ad-"]').first().tap(); await calm(page); await log(page); expect((await live(page)).plan.list).toHaveLength(3); await expect(page.locator('#finish')).toHaveText('Finish');
});

test('deleting or changing the last set while resting', async ({ page }) => {
  await seed(page); await toPlace(page, 'g'); await tap(page, '#go-g'); await tap(page, '#pt-all'); const one = async () => { await page.tap('#b-x-leg-press'); await page.tap('#setgo'); await page.tap('#op1'); await page.tap('#op1'); await calm(page); };
  await one(); await expect(page.locator('#restsay')).toContainText('rest left'); await page.tap('#restmore'); await page.clock.runFor(2e4); expect(await page.textContent('#restleft')).toMatch(/^1:2\d$/);
  await tap(page, '#today'); await page.locator('.chips button').first().tap(); await page.tap('#setwu'); await page.tap('#saveset'); await tap(page, '#keep'); await expect(page.locator('#restsay')).toHaveText('Ready');
  await one(); await expect(page.locator('#resting')).toBeVisible(); await tap(page, '#today'); await page.locator('.chips:not(.wu) button').first().tap(); await page.tap('#delset'); await tap(page, '#keep'); await expect(page.locator('#restsay')).toHaveText('Ready');
});

test('the week and goal over a new year, and weighing in leaves old calories alone', async ({ page }) => {
  await page.clock.setSystemTime(new Date(2027, 0, 1, 12)); const mk = (id, d) => ({ ['day.' + d.toLocaleDateString('sv')]: { [id]: { p: 'g', s: id, ex: push[0], n: 'a', w: 40, r: 10, u: 'kg', t: +d } } }), ds = [new Date(2026, 11, 22, 9), new Date(2026, 11, 24, 9), new Date(2026, 11, 29, 9), new Date(2026, 11, 31, 9)];
  await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('workoutlog.')) localStorage.removeItem(k); });
  await page.evaluate(o => { for (const k in o) localStorage.setItem('workoutlog.' + k, JSON.stringify(o[k])); }, { collections: places, prefs: { main: { unit: 'kg', place: 'g', goal: 2 } }, me: { main: { h: 170, w: 70, u: 'kg', y: 1990, sex: 'x' } }, ...Object.assign({}, ...ds.map((d, i) => mk('n' + i, d))), workouts: Object.fromEntries(ds.map((d, i) => ['n' + i, { p: 'g', n: 'Gym', at: +d - 6e5, end: +d + 18e5, effort: 'normal' }])) }); await page.reload();
  await tap(page, '#t-history'); await expect(page.locator('#week')).toContainText('Goal met'); await expect(page.locator('#week')).toContainText('2 weeks in a row'); await expect(page.locator('.wd b')).toHaveText(['28', '29', '30', '31', '1', '2', '3']); const cal = await page.locator('.day .cal').allTextContents();
  await page.tap('#t-progress'); await page.tap('#addw'); await page.fill('#bwin', '120'); await page.tap('#savew'); await page.tap('#t-history'); expect(await page.locator('.day .cal').allTextContents()).toEqual(cal); expect((await get(page, 'me')).main.w).toBe(120);
});

test('a year of daily weights stays quick and fits', async ({ page }) => {
  const w = {}; for (let i = 0; i < 400; i++) w[new Date(2026, 5, 5 - i, 12).toLocaleDateString('sv')] = { w: 70 + Math.round(Math.sin(i / 20) * 30) / 10, u: 'kg' };
  await seed(page, { weights: w }); await page.tap('#t-progress'); await page.tap('#ws-52'); await page.tap('#wlist'); await expect(page.locator('.wr')).toHaveCount(400); expect(await wide(page)).toBeLessThanOrEqual(0);
});

test('a workout that carries on past midnight is one day in the week and the goal', async ({ page }) => {
  const a = new Date(2026, 5, 3, 23, 40), set = t => ({ p: 'g', s: 'n', ex: push[0], n: 'a', w: 40, r: 10, u: 'kg', t: +t }), b = new Date(2026, 5, 4, 0, 10);
  await seed(page, { prefs: { main: { unit: 'kg', place: 'g', goal: 3 } }, workouts: { n: { p: 'g', n: 'Gym', at: +a, end: +b } }, 'day.2026-06-01': {}, 'day.2026-06-03': { a: set(a) }, 'day.2026-06-04': { b: set(b) } });
  await tap(page, '#t-history'); await expect(page.locator('#week .goal')).toContainText('1 of 3 days', { timeout: 2000 });
});

test('a backup from before these features leaves the new things alone', async ({ page }) => {
  const mine = { plans: { s1: { n: 'Push', p: 'g', list: push.map(ex => ({ ex, sets: 3 })), areas: [], bench: '', pairs: [], at: 1, used: 1 } }, notes: { [push[0]]: { g: 'Seat 4' } }, weights: { '2026-06-01': { w: 70, u: 'kg' } }, prefs: { main: { unit: 'kg', place: 'g', goal: 3, rest: 60, ss: 1 } } };
  await seed(page, mine); const o = await backup(page); for (const k of ['plans', 'notes', 'weights']) delete o[k]; o.prefs = { main: { unit: 'kg', place: 'g' } }; await load(page, o); await page.tap('#restore');
  for (const k of ['plans', 'notes', 'weights']) expect(await get(page, k)).toEqual(mine[k]); expect((await get(page, 'prefs')).main).toMatchObject(mine.prefs.main);
});

test('free weight swaps keep to the one bench position', async ({ page }) => {
  const kit = { u: 'kg', w: { dumbbell: [5, 10, 15, 20] }, has: ['bench', 'bench-flat', 'bench-low', 'bench-mid'] };
  await seed(page, { collections: { ...places, g: { ...places.g, kit, keep: 'bench-low' } }, prefs: { main: { unit: 'kg', place: 'g', ss: 1, ssf: 1 } } }); await plan(page, ['Chest', 'Back']);
  const r = await page.evaluate(() => ({ bench: S.plan.bench, freed: Object.keys(S.plan.freed || {}), off: S.plan.list.map(q => q.ex).filter(e => !benchOk(ex(e), S.plan.bench)) })); expect(r.bench).toBe('bench-low'); expect(r.off).toEqual([]);
  const n = await names(page); expect(new Set(n).size).toBe(n.length);
});

test('a workout begun before midnight with every set after it opens from the day it began', async ({ page }) => {
  const a = new Date(2026, 5, 3, 23, 55), b = new Date(2026, 5, 4, 0, 10);
  await seed(page, { workouts: { n: { p: 'g', n: 'Gym', at: +a, end: +b } }, 'day.2026-06-01': {}, 'day.2026-06-03': {}, 'day.2026-06-04': { b: { p: 'g', s: 'n', ex: push[0], n: 'a', w: 40, r: 10, u: 'kg', t: +b } } });
  await tap(page, '#t-history'); await expect(page.locator('#wd-2026-06-04')).toBeDisabled(); await tap(page, '#wd-2026-06-03'); await expect(page.locator('#wo-n')).toBeVisible();
});

test('long notes and names without spaces wrap on every page that shows them', async ({ page }) => {
  const long = 'W'.repeat(32); await seed(page, { notes: { [push[0]]: { g: 'W'.repeat(120) } }, plans: { s1: { n: long, p: 'g', list: [{ ex: push[0], sets: 3 }], areas: [], bench: '', pairs: [], at: 1, used: 1 } } });
  await tap(page, '#ss-s1'); await page.locator('.box.next .hit').tap(); await page.tap('#setgo'); expect(await wide(page)).toBeLessThanOrEqual(0); await page.tap('#ot');
  expect(await page.locator('dialog').evaluate(d => d.scrollWidth - d.clientWidth)).toBeLessThanOrEqual(0); await page.tap('#logother'); await calm(page); await tap(page, '#finish'); await tap(page, '#done'); await page.press('#edone', 'Enter'); await tap(page, '#t-history'); expect(await wide(page)).toBeLessThanOrEqual(0);
  await tap(page, '.day >> nth=0'); expect(await wide(page)).toBeLessThanOrEqual(0); await page.goto('./#ex/' + push[0]); await page.reload(); expect(await wide(page)).toBeLessThanOrEqual(0);
});
