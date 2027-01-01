// Planned workouts: making a plan, swapping, what's next, and weights that adjust.
const { test, expect } = require('@playwright/test');
const { toPlace } = require('./places');
const fs = require('fs');

test.use({ viewport: { width: 412, height: 891 }, isMobile: true, hasTouch: true });
let errors;
test.beforeEach(async ({ page }) => { errors = []; page.on('pageerror', e => errors.push(e.message)); await page.clock.install({ time: new Date(2026, 5, 3, 10, 0) }); await page.goto('./'); });
test.afterEach(() => expect(errors).toEqual([]));

const gym = ['chest-press-machine', 'incline-dumbbell-press', 'pec-fly-machine', 'lat-pulldown', 'seated-cable-row', 'machine-row', 'assisted-pull-up', 'leg-press'].map(i => 'x-' + i);
const places = { h: { name: 'Home', items: ['x-biceps-curl', 'x-hammer-curl', 'x-overhead-triceps-extension', 'x-push-up'], kit: { u: 'kg', w: { dumbbell: [1, 4.5, 10, 15] }, has: [] }, at: 1, seen: 99 }, g: { name: 'Gym', items: [...gym, 'u-mine1'], kit: null, at: 2 } };
const old = new Date(2026, 5, 1, 9).getTime();
const sets = (p, ex, w, ...reps) => Object.fromEntries(reps.map((r, i) => [ex.slice(2) + i, { p, s: 'old1', ex, n: ex, w, r, u: 'kg', t: old + i * 1e5 }]));
const history = { 'day.2026-06-01': { ...sets('g', 'x-chest-press-machine', 40, 12, 12, 12), ...sets('g', 'x-lat-pulldown', 50, 10, 9, 8), ...sets('g', 'x-seated-cable-row', 40, 7, 7, 6), ...sets('g', 'x-assisted-pull-up', 30, 12, 12, 12) }, workouts: { old1: { p: 'g', n: 'Gym', at: old, end: old + 3e6 } } };
const seed = async (page, more = {}) => { await page.evaluate(o => { for (const k in o) localStorage.setItem('workoutlog.' + k, JSON.stringify(o[k])); }, { collections: places, exercises: { 'u-mine1': { name: 'My rope thing', body: 0, kit: '', inc: 2.5, part: 'Back' } }, prefs: { main: { unit: 'kg', place: 'h' } }, ...more }); await page.reload(); };
const get = (page, k) => page.evaluate(k => JSON.parse(localStorage.getItem('workoutlog.' + k) || '{}'), k);
const live = async page => Object.values(await get(page, 'workouts')).find(w => !w.end);
// Buttons that bring up another page ignore quick extra taps, so wait like a person would.
const calm = page => page.waitForTimeout(900);
const tap = async (page, s) => { await page.tap(s); await calm(page); };
const plan = async (page, place, areas, min = 0) => { await toPlace(page, place); await tap(page, '#pl-' + place); for (const a of areas) await page.tap('#ar-' + a); await page.tap('#li-' + min); await tap(page, '#makeplan'); };
const log = async (page, id, r = 1, w = 1) => { await page.tap('#b-x-' + id); await page.tap('#setgo'); await page.tap('#op' + r); await page.tap('#op' + w); await calm(page); };
const other = async (page, id, r) => { await page.tap('#b-x-' + id); await page.tap('#setgo'); await page.tap('#ot'); await page.fill('#vr', String(r)); await page.tap('#logother'); await calm(page); };
const names = page => page.locator('.grid .nm').allTextContents();

test('a plan is made, swapped, started and carried through to History', async ({ page }) => {
  await seed(page, history);
  await toPlace(page, 'g'); await tap(page, '#pl-g'); await expect(page.locator('#makeplan')).toHaveCount(0); await expect(page.locator('.areas button')).toHaveText(['Legs', 'Chest', 'Back']);
  await page.tap('#fullbody'); await expect(page.locator('.areas [aria-pressed=true]')).toHaveCount(3); await page.tap('#ar-Legs'); await page.tap('#li-45'); await tap(page, '#makeplan');
  await expect(page.locator('h1')).toHaveText('Chest and back'); await expect(page.locator('#plansum')).toHaveText('About 44 min, 5 exercises, 17 sets');
  await expect(page.locator('#p-x-chest-press-machine')).toContainText('4 sets of 8 to 12, 42.5 kgUp from 40 kg: you hit every rep last time');
  await expect(page.locator('#p-x-lat-pulldown')).toContainText('50 kgSame weight as last time, aim for 9 reps');
  await expect(page.locator('#p-x-seated-cable-row')).toContainText('37.5 kgDown from 40 kg: last time was heavy');
  await expect(page.locator('#p-x-pec-fly-machine')).toContainText('3 sets of 10 to 15, 22.5 kgFrom your chest press machine');
  // Looking at an exercise, or a reload, keeps the plan.
  await page.tap('#p-x-pec-fly-machine'); await page.reload(); await page.tap('#back'); await expect(page.locator('.prow')).toHaveCount(5);
  await tap(page, '#sx-x-lat-pulldown'); await expect(page.locator('.rec')).toHaveCount(2); await expect(page.locator('.rec').first()).toContainText('RecommendedAssisted pull-up');
  await expect(page.locator('#to-u-mine1')).toHaveClass('row once'); // the user's own exercises are never recommended
  await tap(page, '#to-x-assisted-pull-up'); await expect(page.locator('#toast')).toContainText('Swapped to Assisted pull-up');
  await expect(page.locator('#p-x-assisted-pull-up')).toContainText('27.5 kgDown from 30 kg: you hit every rep last time'); // less help is harder
  await page.tap('#toast button'); await expect(page.locator('#p-x-lat-pulldown')).toBeVisible();
  await tap(page, '#sx-x-pec-fly-machine'); await tap(page, '#leaveout'); await expect(page.locator('#plansum')).toContainText('4 exercises, 14 sets');
  await tap(page, '#startplan'); await expect(page.locator('h1')).toHaveText('Where do you want to start?'); await tap(page, '.rec');
  await expect(page.locator('#mins')).toHaveText(/Just started, about \d+ min to go/); await expect(page.locator('#today')).toContainText('Your plan 0 of 14 sets');
  expect(await names(page)).toEqual(['Chest press machine', 'Lat pulldown', 'Incline dumbbell press', 'Seated cable row']);
  await log(page, 'chest-press-machine'); await page.reload();
  await expect(page.locator('.box.next')).toContainText('Set 2 of 4Try 42.5 kg'); await expect(page.locator('#pt-plan')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#restleft')).toHaveText(/1:2\d|1:30/);
  await page.tap('#finish'); await expect(page.locator('main')).toContainText('13 planned sets left. You can finish now anyway.'); await tap(page, '#done'); await page.press('#edone', 'Enter');
  await page.tap('#reopen'); await expect(page.locator('#today')).toContainText('Your plan 1 of 14 sets');
  // Tapping a place still starts without a plan.
  await page.tap('#finish'); await tap(page, '#done'); await page.press('#edone', 'Enter'); await toPlace(page, 'g'); await page.tap('#go-g'); await expect(page.locator('#pt-plan')).toHaveCount(0); await expect(page.locator('#today')).toContainText('No sets yet');
});

test('what’s next opens when an exercise is done, and only changes the order', async ({ page }) => {
  await seed(page, history); await plan(page, 'g', ['Chest', 'Back'], 45); await tap(page, '#startplan'); await tap(page, '#back');
  for (let i = 0; i < 4; i++) await log(page, 'chest-press-machine');
  await expect(page.locator('h1')).toHaveText('What’s next?'); await expect(page.locator('main')).toContainText('Chest press machine done.');
  await page.clock.runFor(150000); await expect(page.locator('#resting')).toHaveClass(/over/); await expect(page.locator('#restleft')).toHaveText(/^\+1:0\d/); // it carries on past the target
  await expect(page.locator('.rec')).toContainText('Lat pulldown'); await expect(page.locator('.alt').first()).toContainText('Best alternativeSeated cable row');
  await tap(page, '#nx-x-seated-cable-row');
  expect(await names(page)).toEqual(['Seated cable row', 'Lat pulldown', 'Incline dumbbell press', 'Pec fly machine', 'Chest press machine']);
  await expect(page.locator('.box').last()).toContainText('✓ Done');
  // Logging another box moves it to the front, and Undo puts the plan back.
  await log(page, 'pec-fly-machine'); expect((await names(page))[0]).toBe('Pec fly machine');
  await page.tap('#toast button'); expect((await names(page))[0]).toBe('Seated cable row'); await expect(page.locator('#today')).toContainText('4 of 17 sets');
  await page.tap('#different'); await expect(page.locator('.recs button')).toHaveCount(4); await tap(page, '#back');
  await log(page, 'seated-cable-row'); await log(page, 'seated-cable-row'); await log(page, 'seated-cable-row');
  await page.tap('#toast button'); await expect(page.locator('.box.next')).toContainText('Set 3 of 3'); await expect(page.locator('#today')).toContainText('6 of 17 sets');
});

test('weights and sets adjust during a workout, and Undo puts them back', async ({ page }) => {
  await seed(page, history); await plan(page, 'g', ['Chest', 'Back']); await tap(page, '#startplan'); await tap(page, '.rec');
  await page.tap('#b-x-chest-press-machine'); await page.tap('#setgo'); await expect(page.locator('.same')).toHaveText('8 reps'); await page.tap('#op1'); await expect(page.locator('.same')).toHaveText('42.5 kg'); await page.tap('#bk'); await page.tap('#bk'); await page.tap('#setcancel');
  await other(page, 'chest-press-machine', 6); await expect(page.locator('#toast')).toContainText('Next set 40 kg, as that one was heavy');
  await page.tap('#toast button'); await expect(page.locator('.box.next')).toContainText('3 setsTry 42.5 kg');
  await other(page, 'chest-press-machine', 6); await other(page, 'chest-press-machine', 7);
  await expect(page.locator('h1')).toHaveText('What’s next?'); await expect(page.locator('#toast')).toContainText('That was heavy, so there’s one set fewer');
  await page.tap('#toast button'); await expect(page.locator('.box.next')).toContainText('Set 2 of 3Try 40 kg');
  await other(page, 'chest-press-machine', 14); await expect(page.locator('.box.next')).toContainText('Set 3 of 3Try 42.5 kg');
  const w = await live(page), day = await get(page, 'day.2026-06-03');
  expect(w.plan.log.map(l => [day[l.s].w, day[l.s].r, l.w, l.to, l.why])).toEqual([[42.5, 6, 42.5, 40, 'down'], [40, 14, 40, 42.5, 'up']]);
  expect(w.plan.start[0]).toEqual({ ex: 'x-chest-press-machine', sets: 3, first: 3, w: 42.5, u: 'kg', aim: 8, why: 'up', was: 40 });
});

test('at home, plans use only the weights owned there', async ({ page }) => {
  await seed(page, { 'day.2026-06-01': { ...sets('h', 'x-biceps-curl', 10, 15, 15, 15), ...sets('h', 'x-hammer-curl', 15, 15, 15, 15), ...sets('h', 'x-push-up', 0, 18, 18, 18) }, workouts: { old1: { p: 'h', n: 'Home', at: old, end: old + 3e6 } } });
  await plan(page, 'h', ['Arms', 'Chest']);
  await expect(page.locator('#p-x-biceps-curl')).toContainText('10 kgSame weight as last time, aim for 16 reps'); // 15 kg is a big jump
  await expect(page.locator('#p-x-hammer-curl')).toContainText('4 sets of 10 to 15, 15 kgOne more set'); // nothing heavier here
  await expect(page.locator('#p-x-push-up')).toContainText('4 sets of 8 to 15One more set');
});

test('swapping midway keeps the sets already done and plans the rest', async ({ page }) => {
  await seed(page, { ...history, collections: { ...places, g: { ...places.g, items: [...places.g.items, 'x-pull-up'] } } }); await plan(page, 'g', ['Back']); await tap(page, '#startplan'); await tap(page, '.rec');
  await log(page, 'lat-pulldown'); await tap(page, '#sx-x-lat-pulldown'); await expect(page.locator('#kept')).toHaveText('The 1 set you’ve done will still be saved.');
  const total = await page.evaluate(() => going().total); await tap(page, '#to-x-pull-up');
  await expect(page.locator('#sx-x-pull-up')).toBeVisible(); await expect(page.locator('#today')).toContainText(`1 of ${total} sets`, { timeout: 8000 });
  expect((await live(page)).plan.list[0]).toMatchObject({ ex: 'x-pull-up', sets: 2 });
  expect(Object.keys(await get(page, 'day.2026-06-03'))).toHaveLength(1);
});

test('quick double taps don’t press what comes next', async ({ page }) => {
  await seed(page, history); await toPlace(page, 'g'); await tap(page, '#pl-g'); await page.tap('#ar-Chest');
  const twice = async s => { const b = await page.locator(s).boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2; await page.touchscreen.tap(x, y); await page.touchscreen.tap(x, y); await calm(page); };
  await twice('#makeplan'); await expect(page.locator('#startplan')).toBeVisible();
  await twice('.prow .fill >> nth=0'); await expect(page.locator('#leaveout')).toBeVisible();
  await twice('#leaveout'); await expect(page.locator('#startplan')).toBeVisible(); expect(await live(page)).toBeUndefined();
  await twice('#startplan'); await expect(page.locator('h1')).toHaveText('Where do you want to start?');
});

test('plans travel in backups, and bad ones are left out', async ({ page }, info) => {
  await seed(page, history); await plan(page, 'g', ['Chest', 'Back'], 30); await tap(page, '#sx-x-lat-pulldown'); await tap(page, '.rec >> nth=0');
  await tap(page, '#startplan'); await tap(page, '.rec'); await log(page, 'chest-press-machine'); await page.tap('#finish'); await tap(page, '#done'); await page.press('#edone', 'Enter');
  await page.tap('#t-settings'); const [dl] = await Promise.all([page.waitForEvent('download'), page.tap('[data-a=backup]')]);
  const file = info.outputPath('b.json'); await dl.saveAs(file); const before = await get(page, 'workouts'), o = JSON.parse(fs.readFileSync(file));
  o.workouts.bad1 = { p: 'g', n: 'Gym', at: old, end: old + 1e6, plan: { list: [{ ex: '<img src=x>', sets: 3 }, 'x', null], log: 5, swaps: {} } };
  o.workouts.odd1 = { p: 'g', n: 'Gym', at: old, end: old + 1e6, plan: { areas: ['Chest', 'Nope'], limit: 7, list: [{ ex: 'x-leg-press', sets: 1e9 }, { ex: 'x-leg-press', sets: 2 }] } };
  fs.writeFileSync(file, JSON.stringify(o));
  await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('workoutlog.')) localStorage.removeItem(k); }); await page.goto('./'); await page.reload();
  await page.setInputFiles('#file', file); await page.tap('#restore'); const now = await get(page, 'workouts'), id = Object.keys(before).find(k => k !== 'old1');
  expect(now[id]).toEqual(before[id]); expect(now[id].plan.swaps).toHaveLength(1); expect(now[id].plan.log).toHaveLength(1);
  expect(now.bad1.plan).toBeUndefined(); expect(now.odd1.plan).toMatchObject({ areas: ['Chest'], limit: 0, log: [], swaps: [], list: [{ ex: 'x-leg-press', sets: 20 }] });
});

test('an exercise taken off the place drops out of the plan, and a place with nothing to plan says so', async ({ page }) => {
  await seed(page, { ...history, collections: { ...places, m: { name: 'Mine', items: ['u-mine1'], kit: null, at: 3 } } });
  await toPlace(page, 'm'); await tap(page, '#pl-m'); await expect(page.locator('h1')).toHaveText('Nothing to plan with yet'); await page.tap('#back');
  await plan(page, 'g', ['Chest']); await tap(page, '#startplan'); await tap(page, '.rec'); const n = await page.locator('.box').count();
  await page.evaluate(() => { const k = 'workoutlog.collections', c = JSON.parse(localStorage[k]); c.g.items = c.g.items.filter(i => i !== 'x-pec-fly-machine'); localStorage[k] = JSON.stringify(c); }); await page.reload();
  await expect(page.locator('.box')).toHaveCount(n - 1); await page.tap('#finish'); await expect(page.locator('#first')).toBeVisible();
  await page.tap('#toast button'); await expect(page.locator('#pt-plan')).toBeVisible(); // Cancel can be undone
});

test('every mix of areas and times gives a sensible plan, and suggestions stay within what is there', async ({ page }) => {
  const bad = await page.evaluate(() => {
    const bad = [], areas = Object.keys(AREAS), all = LIB.map(x => ({ id: x.id, part: x.part }));
    for (const e of LIB) if (!moveOf(e.id)) bad.push('no movement: ' + e.id);
    for (const id in MOVES) if (!KNOWN.some(x => bare(x.id) === id)) bad.push('unknown: ' + id);
    for (const have of [all, all.filter(e => LIBID[e.id].g === 2), all.filter(e => LIBID[e.id].g < 1)]) {
      const can = areasFor(have);
      for (let m = 1; m < 64; m++) { const as = areas.filter((a, i) => m >> i & 1 && can.includes(a)); if (!as.length) continue;
        for (const [t] of TIMES) { const { list, missed } = makePlan(as, t, have); if (!list.length || t && planMins(list) > t || !t && missed.length || new Set(list.map(e => e.ex)).size !== list.length || list.some(e => !have.some(h => h.id === e.ex))) bad.push([as, t, list.length]); } }
      for (const e of have) { const s = swapsFor(e.id, have, [e.id]); if (s.rec.length + s.same.length + s.other.length !== have.length - 1) bad.push('swaps ' + e.id); }
    }
    const by = w => ({ down: w > 2.5 ? w - 2.5 : null, up: w + 2.5 }), L = [1, 4.5, 10, 15], own = w => ({ down: L.findLast(q => q < w) ?? null, up: L.find(q => q > w) ?? null });
    for (const { id } of LIB) for (const st of [by, own]) for (const w of L) for (let r = 1; r < 25; r++) for (let p = 1; p < 5; p++) {
      const a = afterSet(id, Array(p).fill({ w, r }), 3, st), b = startFor(id, [{ sets: Array(p).fill({ w, r }), planned: 3 }], st, 3);
      if (!(a.w > 0 && b.w > 0 && a.aim > 0 && b.aim > 0 && b.sets > 1 && b.sets < 5) || st === own && !(L.includes(a.w) && L.includes(b.w))) bad.push([id, w, r, p]);
    }
    return bad.slice(0, 5);
  });
  expect(bad).toEqual([]);
});

test('deleting one of two short sets brings the dropped set back, and so does its Undo', async ({ page }) => {
  await seed(page, history); await plan(page, 'g', ['Chest']); await tap(page, '#startplan'); await tap(page, '.rec');
  await other(page, 'chest-press-machine', 6); await other(page, 'chest-press-machine', 7); await tap(page, '#back'); await expect(page.locator('#b-x-chest-press-machine')).toContainText('2 of 2 sets');
  await page.clock.runFor(6500); await page.tap('#today'); await page.tap('.chips button >> nth=0'); await page.tap('#delset'); expect((await live(page)).plan.list.find(q => q.ex === 'x-chest-press-machine').sets).toBe(3); expect((await live(page)).plan.log).toHaveLength(1);
  await page.tap('#toast button'); expect((await live(page)).plan.list.find(q => q.ex === 'x-chest-press-machine').sets).toBe(2); expect((await live(page)).plan.log).toHaveLength(2);
});

/* ---------- keeping the bench in one position ---------- */
const bench = (...has) => ({ ...places, h: { ...places.h, items: ['x-incline-dumbbell-press', 'x-bench-fly', 'x-incline-fly', 'x-chest-supported-row', 'x-push-up', 'x-dumbbell-floor-press', 'x-dumbbell-row', 'x-incline-curl', 'x-seated-shoulder-press', 'x-decline-dumbbell-press'], kit: { u: 'kg', w: { dumbbell: [5, 10] }, has: ['bench', ...has], mid: 1 } } });

test('a plan can keep the bench in one position, and says when a swap moves it', async ({ page }) => {
  await seed(page, { collections: bench('bench-flat', 'bench-low', 'bench-mid') });
  await toPlace(page, 'g'); await tap(page, '#pl-g'); await expect(page.locator('.bens')).toHaveCount(0); await page.tap('#back');
  await toPlace(page, 'h'); await tap(page, '#pl-h'); await expect(page.locator('.bens button')).toHaveText(['Any position', 'Flat', 'Low slope', 'Medium slope']); await page.tap('#kb-bench-low'); await page.reload(); await expect(page.locator('#kb-bench-low')).toHaveAttribute('aria-pressed', 'true');
  await page.tap('#ar-Chest'); await page.tap('#ar-Arms'); await tap(page, '#makeplan'); await expect(page.locator('#benchline')).toHaveText('Bench stays at low slope'); await expect(page.locator('#nobench')).toHaveText('You have nothing for arms with the bench at low slope.');
  await expect(page.locator('#p-x-incline-dumbbell-press')).toBeVisible(); await expect(page.locator('#p-x-bench-fly')).toHaveCount(0);
  await tap(page, '#sx-x-incline-dumbbell-press'); await expect(page.locator('.gh').last()).toHaveText('Means moving the bench'); await expect(page.locator('#to-x-bench-fly')).toContainText('Bench to flat.');
  await tap(page, '#to-x-bench-fly'); await expect(page.locator('#toast')).toContainText('Move the bench to flat'); await expect(page.locator('#p-x-bench-fly')).toContainText('Move the bench to flat.'); await expect(page.locator('#benchline')).toHaveText('Bench at low slope, except where it says');
  await tap(page, '#startplan'); await expect(page.locator('#finish')).toBeVisible(); expect((await live(page)).plan.bench).toBe('bench-low');
  // Remembered for the place, also after its equipment is saved again.
  expect((await get(page, 'collections')).h.keep).toBe('bench-low');
});

test('nothing possible at that bench position says so instead of making an empty plan', async ({ page }) => {
  const c = bench('bench-flat', 'bench-upright'); c.h.items = ['x-seated-shoulder-press', 'x-bench-fly']; await seed(page, { collections: c });
  await toPlace(page, 'h'); await tap(page, '#pl-h'); await page.tap('#kb-bench-flat'); await page.tap('#ar-Shoulders'); await tap(page, '#makeplan'); await expect(page.locator('#nobench')).toContainText('nothing for shoulders'); await expect(page.locator('#startplan')).toHaveCount(0);
});

test('the planning page fits one screen with every bench position ticked', async ({ page }) => {
  const c = bench('bench-flat', 'bench-low', 'bench-mid', 'bench-steep', 'bench-upright', 'bench-decline'); c.h.items.push('x-goblet-squat', 'x-sit-up'); await seed(page, { collections: c });
  await page.setViewportSize({ width: 412, height: 800 }); await toPlace(page, 'h'); await tap(page, '#pl-h'); await page.tap('#ar-Chest'); await expect(page.locator('.bens button')).toHaveCount(7); await expect(page.locator('.areas button')).toHaveCount(6);
  const [text, foot] = await page.evaluate(() => [document.querySelector('.bens+p').getBoundingClientRect().bottom, document.querySelector('.foot').getBoundingClientRect().top]); expect(text).toBeLessThanOrEqual(foot);
  expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0);
});

test('a bench list from before medium slope gets it once if steep was ticked', async ({ page }) => {
  const c = bench('bench-steep'); delete c.h.kit.mid; await seed(page, { collections: c });
  await toPlace(page, 'h'); await page.tap('#ed-h'); await page.tap('#e-kit'); await expect(page.locator('#g-bench-mid')).toHaveAttribute('aria-pressed', 'true');
  await page.tap('#g-bench-mid'); await page.tap('#kitnext'); await page.reload(); expect(await page.evaluate(() => here().kit.has)).toEqual(['bench', 'bench-steep']);
  expect(await page.evaluate(() => readBackup(JSON.stringify({ format: FORMAT, v: 1, collections: { a: { name: 'A', items: [], kit: { u: 'kg', w: {}, has: ['bench', 'bench-steep'] } }, b: { name: 'B', items: [], kit: { u: 'kg', w: {}, has: ['bench', 'bench-steep'], mid: 1 } } } })).collections).then(o => [o.a.kit.has, o.b.kit.has])).toEqual([['bench', 'bench-steep', 'bench-mid'], ['bench', 'bench-steep']]);
});

test('a full body plan uses the bench it asks to keep in place', async ({ page }) => {
  const c = bench('bench-flat', 'bench-low', 'bench-mid'); c.h.items = ['x-incline-dumbbell-press', 'x-dumbbell-floor-press', 'x-goblet-squat', 'x-dumbbell-row', 'x-arnold-press', 'x-biceps-curl', 'x-sit-up']; await seed(page, { collections: c });
  await toPlace(page, 'h'); await tap(page, '#pl-h'); await page.tap('#kb-bench-low'); await page.tap('#fullbody'); await tap(page, '#makeplan');
  await expect(page.locator('#benchline')).toHaveText('Bench stays at low slope'); await expect(page.locator('#p-x-incline-dumbbell-press')).toBeVisible(); await expect(page.locator('#p-x-dumbbell-floor-press')).toHaveCount(0);
});

test('restoring an older backup keeps the bench position chosen since', async ({ page }) => {
  await seed(page, { collections: bench('bench-flat', 'bench-low') }); const old = await page.evaluate(() => backupText());
  await toPlace(page, 'h'); await tap(page, '#pl-h'); await page.tap('#kb-bench-low'); await page.evaluate(t => { restore(readBackup(t)); }, old);
  expect((await get(page, 'collections')).h.keep).toBe('bench-low');
});

test('each box in a plan says the weight and reps to try, when there is something to go by', async ({ page }) => {
  const c = { ...places, h: { ...places.h, items: ['x-biceps-curl', 'x-hammer-curl', 'x-push-up', 'x-incline-dumbbell-press', 'x-overhead-press'], kit: { ...places.h.kit, w: { dumbbell: [5, 10, 15] }, has: ['bench', 'bench-flat', 'bench-mid'], mid: 1 } } }, at = +new Date(Date.now() - 2 * 864e5), day = {};
  [['x-biceps-curl', 10, 12], ['x-push-up', 0, 11]].forEach(([ex, w, r], j) => { for (let i = 0; i < 3; i++) day[j + 'a' + i] = { p: 'h', s: 'old', ex, n: ex, w, r, u: 'kg', t: at + (j * 3 + i) * 6e4 }; });
  const key = await page.evaluate(t => dayId(new Date(t)), at); await seed(page, { collections: c, ['day.' + key]: day, workouts: { old: { p: 'h', n: 'Home', at, end: at + 36e5 } }, starts: { 'x-overhead-press': { w: 5, r: 9, u: 'kg', t: 5 } } });
  await page.evaluate(() => { setPref({ place: 'h' }); const l = here().items.map(i => planItem(i, 3)); begin(here(), { areas: ['Arms'], limit: 0, list: l, start: l, swaps: [], log: [] }); S.part = 'plan'; render(); });
  const aim = id => page.locator('#b-x-' + id + ' .aim'); await expect(aim('biceps-curl')).toHaveText('Try 10 kg × 13'); await expect(aim('push-up')).toHaveText('Try 12 reps'); await expect(aim('overhead-press')).toHaveText('Try 5 kg × 9');
  await expect(aim('hammer-curl')).toHaveText('Try 10 kg × 6'); await expect(aim('incline-dumbbell-press')).toHaveCount(0); await expect(page.locator('#b-x-incline-dumbbell-press')).toContainText('3 sets of 8 to 12');
  await page.evaluate(() => addSet('x-biceps-curl', 13, 10)); await expect(page.locator('#b-x-biceps-curl')).toContainText('Set 2 of 3'); await expect(aim('biceps-curl')).toHaveText('Try 10 kg × 13');
  expect(await page.locator('.cap').evaluateAll(l => l.filter(e => e.scrollHeight > e.clientHeight + 1).length)).toBe(0);
});

test('a body weight exercise done for the first time shows what to aim for after each set', async ({ page }) => {
  await page.evaluate(() => { const s = (k, v) => localStorage.setItem('workoutlog.' + k, JSON.stringify(v)); s('collections', { h: { name: 'Home', items: ['x-leg-raise', 'x-push-up'], kit: { u: 'kg', w: {}, has: [] }, at: 1, seen: 99 } }); s('prefs', { main: { unit: 'kg', place: 'h' } }); }); await page.reload();
  await page.evaluate(() => { const l = ['x-leg-raise', 'x-push-up'].map(i => planItem(i, 3)); begin(here(), { areas: ['Core'], limit: 0, list: l, start: l, swaps: [], log: [] }); show(); });
  const box = page.locator('#b-x-leg-raise'), say = r => page.evaluate(r => { addSet('x-leg-raise', r, 0); noMoment(); }, r); await expect(box).toContainText(/3 sets of \d+ to \d+/);
  await say(10); await expect(box).toContainText('Set 2 of 3'); await expect(box.locator('.aim')).toHaveText(/^Try 1\d reps$/); await say(5); await expect(box.locator('.aim')).toHaveText(/^Try \d+ reps$/);
});

test('a body weight move with only a few reps builds up from there, instead of asking for the full range', async ({ page }) => {
  await page.goto('./'); const none = "() => ({ down: null, up: null })", next = l => page.evaluate(([l, none]) => { const q = startFor('x-push-up', [{ sets: l.map(r => ({ w: 0, r })), planned: 3 }], eval(none), 3); return [q.aim, q.sets, q.why]; }, [l, none]), after = l => page.evaluate(([l, none]) => { const q = afterSet('x-push-up', l.map(r => ({ w: 0, r })), 3, eval(none)); return [q.aim, q.drop]; }, [l, none]);
  expect(await after([4])).toEqual([4, false]); expect(await after([4, 4])).toEqual([4, false]); expect(await after([4, 3])).toEqual([3, false]); expect(await after([6, 3])).toEqual([3, true]);
  expect(await after([10, 7])).toEqual([8, false]); expect(await after([7, 6])).toEqual([6, false]); // from the range, 8 is still the aim
  expect(await next([4, 4, 4])).toEqual([5, 3, 'more']); expect(await next([7, 7, 7])).toEqual([8, 3, 'more']); expect(await next([8, 8, 8])).toEqual([9, 3, 'more']); expect(await next([5, 4, 3])).toEqual([4, 3, 'more']);
});

test('a plan keeps to a test of 4 push-ups, and asks for 5 next time', async ({ page }) => {
  await page.evaluate(() => { const s = (k, v) => localStorage.setItem('workoutlog.' + k, JSON.stringify(v)); s('collections', { h: { name: 'Home', items: ['x-leg-raise', 'x-push-up'], kit: { u: 'kg', w: {}, has: [] }, at: 1, seen: 99 } }); s('prefs', { main: { unit: 'kg', place: 'h' } }); s('starts', { 'x-push-up': { w: 0, r: 4, u: 'kg', t: 5 } }); }); await page.reload();
  await page.evaluate(() => { const l = ['x-push-up', 'x-leg-raise'].map(i => planItem(i, 3)); begin(here(), { areas: ['Chest'], limit: 0, list: l, start: l, swaps: [], log: [] }); show(); });
  for (const n of [1, 2, 3]) { await expect(page.locator('#b-x-push-up')).toContainText(n > 1 ? `Set ${n} of 3` : '3 sets'); await expect(page.locator('#b-x-push-up .aim')).toHaveText('Try 4 reps'); await page.evaluate(() => { addSet('x-push-up', 4, 0); noMoment(); }); }
  await page.evaluate(() => A.finish()); await expect.poll(() => page.evaluate(() => { const q = planItem('x-push-up', 3); return [q.sets, q.aim]; })).toEqual([3, 5]);
});

test('a dropped set says heavy for a weight and hard for a body weight move', async ({ page }) => {
  await page.goto('./'); await page.evaluate(() => { const s = (k, v) => localStorage.setItem('workoutlog.' + k, JSON.stringify(v)); s('collections', { h: { name: 'Home', items: ['x-push-up', 'x-biceps-curl'], kit: { u: 'kg', w: { dumbbell: [8, 10] }, has: [] }, at: 1, seen: 99 } }); s('prefs', { main: { unit: 'kg', place: 'h' } }); }); await page.reload();
  const told = await page.evaluate(() => { const l = ['x-push-up', 'x-biceps-curl'].map(i => planItem(i, 3)); begin(here(), { areas: ['Chest'], limit: 0, list: l, start: l, swaps: [], log: [] }); const go = (id, r, w) => { const i = uid(); putSet(dayId(), i, { p: 'h', s: cur().id, ex: id, n: '', w, r, u: 'kg', t: Date.now() }); return adjust(i, id).told; }; return [go('x-push-up', 6, 0), go('x-push-up', 3, 0), go('x-biceps-curl', 9, 10), go('x-biceps-curl', 9, 10)]; });
  expect(told[1]).toContain('That was hard, so there’s one set fewer'); expect(told[3]).toContain('That was heavy, so there’s one set fewer');
});
