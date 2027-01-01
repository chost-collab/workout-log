// The how-to pages, place setup, bench positions and the link that adds a place.
const { test, expect } = require('@playwright/test');
const { toPlace } = require('./places');

test.use({ viewport: { width: 412, height: 891 }, isMobile: true, hasTouch: true });
let errors;
test.beforeEach(async ({ page }) => { errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); await page.goto('./'); });
test.afterEach(() => expect(errors).toEqual([]));

const data = page => page.evaluate(() => Object.fromEntries(Object.entries(localStorage).sort()));
const put = (page, o) => page.evaluate(o => { for (const k in o) localStorage.setItem('workoutlog.' + k, JSON.stringify(o[k])); }, o);
const kit = (...has) => ({ u: 'kg', w: { dumbbell: [1, 4.5, 10, 15] }, has });
const go = async (page, name) => { await toPlace(page, name); await page.tap('[data-a=start]'); };
const atHome = async (...a) => { await homeWith(...a); await go(a[0], 'Home'); };
const homeWith = async (page, items, k, more) => { await put(page, { collections: { h: { name: 'Home', items, kit: k, at: 1, ...more } }, prefs: { main: { unit: 'kg', place: 'h' } } }); await page.reload(); };
const names = page => page.locator('.box .nm').allTextContents();
const link = b => './#add=' + Buffer.from(JSON.stringify({ format: 'workout-log-backup', v: 1, ...b })).toString('base64url');
const visit = async (page, url) => { await page.goto('about:blank'); await page.goto(url); };

test('every exercise has a body part, steps and a picture that moves', async ({ page }) => {
  const bad = await page.evaluate(() => {
    const broken = id => !drawn(id) || [0, .3, .7, 1].some(t => /NaN|undefined|Infinity/.test(Object.values(moveViews(id)).map(v => drawMove(id, t, v, { arrows: !t })).join(''))) || !Object.keys(moveViews(id)).length || drawMove(id, 0) === drawMove(id, movePace(id)?.[0] === 'round' ? .3 : 1), known = { ...WK, ...GEAR, ...ANGLES, machine: 1 };
    return EX.filter(e => !PARTS.includes(e.part) || e.steps.length !== 3 || !e.avoid || !e.works || broken(e.id) || P[e.id] == null
      || (e.needs || '').split(/[+|]/).some(n => n && !known[n])).map(e => e.id).concat(EX.length === new Set(EX.map(e => e.id)).size ? [] : ['duplicate']);
  });
  expect(bad).toEqual([]);
});

test('the how-to page shows steps and a moving picture, and logs from there', async ({ page }) => {
  await atHome(page, ['x-biceps-curl', 'x-goblet-squat'], kit(), { seen: 99 });
  await page.tap('#pt-Legs'); expect(await names(page)).toEqual(['Goblet squat']);
  await page.tap('#h-x-goblet-squat');
  await expect(page.locator('li')).toHaveCount(3);
  await expect(page.locator('#yt')).toHaveAttribute('href', 'https://www.youtube.com/results?search_query=how%20to%20Goblet%20squat');
  await expect(page.locator('#fig svg')).toHaveCount(2); const frame = () => page.innerHTML('#fig svg >> nth=0'), a = await frame(); await expect.poll(frame).not.toBe(a);
  await page.tap('#play'); await expect(page.locator('#play')).toHaveText('Play'); const still = await frame(); await page.waitForTimeout(300); expect(await frame()).toBe(still);
  // One view, large, that turns when dragged.
  await page.tap('#fig .v >> nth=1'); await expect(page.locator('#fig svg')).toHaveCount(1); const front = await frame(), box = await page.locator('#fig .v').boundingBox();
  await page.mouse.move(box.x + 100, box.y + 100); await page.mouse.down(); await page.mouse.move(box.x + 200, box.y + 100, { steps: 4 }); await page.mouse.up(); expect(await frame()).not.toBe(front); await expect(page.locator('#fig .v span')).toHaveText('Turned');
  await page.tap('#vw-Both'); await expect(page.locator('#fig svg')).toHaveCount(2);
  await page.tap('#logthis'); await expect(page.locator('.ask .nm')).toHaveText('Goblet squat');
  await page.tap('#op1'); await page.tap('#op1');
  await expect(page.locator('#b-x-goblet-squat small')).toHaveText('1 set, 4.5 kg × 10');
  await page.tap('#h-x-goblet-squat'); await page.tap('.chips button'); await page.tap('#pr'); await page.tap('#saveset');
  await expect(page.locator('.chips button')).toHaveText('4.5 kg × 11');
});

test('the phone’s back button closes pages one at a time', async ({ page }) => {
  await homeWith(page, ['x-biceps-curl'], kit(), { seen: 99 });
  await toPlace(page, 'h'); await page.tap('#ed-h'); await page.tap('#e-items'); await expect(page.locator('#find')).toBeVisible();
  await page.goBack(); await expect(page.locator('#rename')).toBeVisible();
  await page.goBack(); await expect(page.locator('#first')).toBeVisible();
  await page.tap('#t-history'); await page.tap('#t-settings'); await page.goBack(); await expect(page.locator('#first')).toBeVisible();
  // Finishing a new place goes to the main screen, not back through the setup.
  await page.tap('#newplace'); await page.fill('#cname', 'Park'); await page.tap('#named'); await page.tap('#kitnext'); await page.tap('#a-x-push-up'); await page.tap('#saveplace');
  await expect(page.locator('.places [aria-pressed]')).toHaveText(['Home', 'Park']);
  expect(await page.evaluate(() => history.state?.d || 0)).toBe(0);
});

test('leaving a change unsaved offers to save it', async ({ page }) => {
  await homeWith(page, ['x-biceps-curl'], kit(), { seen: 99 });
  await toPlace(page, 'h'); await page.tap('#ed-h'); await page.tap('#e-items'); await page.tap('#a-x-push-up'); await page.goBack();
  await expect(page.locator('#e-items')).toContainText('1 exercise');
  await page.tap('#toast button'); await expect(page.locator('#e-items')).toContainText('2 exercises');
});

test('exercises from an update are offered once, and removed ones stay away', async ({ page }) => {
  await atHome(page, ['x-biceps-curl'], kit());
  await expect(page.locator('#offer')).toContainText('45 more exercises');
  await page.tap('#addoffer'); await expect(page.locator('.box')).toHaveCount(46);
  await page.tap('#toast button'); await expect(page.locator('.box')).toHaveCount(1);
  await page.tap('#nooffer'); await page.reload();
  await expect(page.locator('.box')).toHaveCount(1); await expect(page.locator('#offer')).toHaveCount(0);
});

test('only exercises the bench can be set up for are shown', async ({ page }) => {
  await homeWith(page, ['x-biceps-curl'], kit(), { seen: 99 });
  const setKit = async (...ids) => { await toPlace(page, 'h'); await page.tap('#ed-h'); await page.tap('#e-kit'); for (const id of ids) await page.tap('#' + id); await page.tap('#kitnext'); await page.waitForSelector('#rename'); await page.tap('#back'); await go(page, 'Home'); };
  await setKit('g-bench', 'g-bench-low');
  await page.tap('#addoffer');
  const low = await names(page); await page.tap('#finish');
  expect(low).toContain('Bench fly'); expect(low).toContain('Incline fly'); expect(low).not.toContain('Spider curl'); expect(low).not.toContain('Seated shoulder press');
  await setKit('g-bench-low');
  expect(await names(page)).not.toContain('Incline fly'); await page.tap('#finish');
  await setKit('g-bench-low');
  expect((await names(page)).sort()).toEqual(low.sort());
  await page.tap('#h-x-incline-fly'); await expect(page.locator('.angle')).toHaveText('Bench position: low slope');
});

test('a bench saved before positions existed hides nothing', async ({ page }) => {
  await atHome(page, ['x-incline-dumbbell-press', 'x-bulgarian-split-squat'], kit('bench'), { seen: 99 });
  await expect(page.locator('.box')).toHaveCount(2);
});

test('a link adds a place once, and brings nothing else', async ({ page }) => {
  await homeWith(page, ['x-biceps-curl'], kit(), { seen: 99 });
  const b = { exercises: { 'u-rope': { name: 'Rope climb' }, 'u-spare': { name: 'Not used' }, 'u-wall-ball': { name: 'Wall ball', pic: 'goblet-squat' } }, collections: { 'test-gym': { name: 'Test Gym', at: 5, items: ['x-lat-pulldown', 'u-rope', 'u-wall-ball', 'x-gone'], kit: null } }, prefs: { main: { unit: 'lb' } }, days: { '2025-01-02': { a: { ex: 'x-lat-pulldown', w: 5, r: 5, t: 1 } } } };
  const before = await data(page);
  await visit(page, link(b));
  await expect(page.locator('dialog')).toContainText('Test Gym, with 3 exercises');
  expect(await page.evaluate(() => location.hash)).toBe('');
  await page.tap('#x'); expect(await data(page)).toEqual(before);
  await visit(page, link(b)); await page.tap('#addplace');
  await expect(page.locator('.places [aria-pressed]')).toHaveText(['Home', 'Test Gym']); await go(page, 'Test Gym');
  expect(await names(page)).toEqual(['Lat pulldown', 'Rope climb', 'Wall ball']);
  const now = await data(page);
  expect(Object.keys(now).some(k => k.includes('2025'))).toBe(false); expect(JSON.parse(now['workoutlog.prefs']).main.unit).toBe('kg'); expect(now['workoutlog.exercises']).not.toContain('Not used');
  await visit(page, link(b)); await expect(page.locator('dialog')).toContainText('already have this place'); await page.tap('#addplace');
  await expect(page.locator('.box')).toHaveCount(3); await page.tap('#finish'); await expect(page.locator('.places [aria-pressed]')).toHaveCount(2);
});

test('a broken link says so and changes nothing', async ({ page }) => {
  await homeWith(page, ['x-biceps-curl'], kit(), { seen: 99 }); const before = await data(page);
  await visit(page, './#add=nonsense'); await expect(page.locator('#toast')).toContainText('doesn’t hold a place');
  expect(await data(page)).toEqual(before);
});

test('exercises first shared as custom ones now use the built-in entry', async ({ page }) => {
  await put(page, { exercises: { 'u-hack-squat-machine': { name: 'Hack squat machine', body: 0, kit: '', inc: 2.5, pic: 'leg-press' } } });
  await atHome(page, ['u-hack-squat-machine'], null);
  const [box, own] = await page.evaluate(() => [document.querySelector('.box .pic').outerHTML, pic('hack-squat-machine')]);
  expect(box).toBe(await page.evaluate(h => { const d = document.createElement('div'); d.innerHTML = h; return d.innerHTML; }, own));
  await page.tap('#change');
  await expect(page.locator('.have button', { hasText: 'Hack squat machine' })).toHaveCount(1);
});

test('every small picture gets drawn, and an exercise with one view opens large', async ({ page }) => {
  await atHome(page, ['x-biceps-curl', 'x-goblet-squat'], kit(), { seen: 99 }); await expect(page.locator('.box [data-pic]:empty')).toHaveCount(0);
  await page.evaluate(() => { localStorage.setItem('workoutlog.collections', JSON.stringify({ h: { name: 'Home', items: LIB.map(x => x.id), kit: null, at: 1, seen: 99 } })); }); await page.reload(); await page.tap('#pt-all');
  await expect(page.locator('.box [data-pic]')).toHaveCount(125); await expect(page.locator('.box [data-pic]:empty')).toHaveCount(0, { timeout: 15000 });
  const one = await page.evaluate(() => LIB.find(x => Object.keys(moveViews(x.id.slice(2))).length === 1).id); await page.evaluate(id => go('ex/' + id), one); await expect(page.locator('#fig.one svg')).toHaveCount(1);
});
