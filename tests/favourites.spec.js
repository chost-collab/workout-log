// Favourites: one starred list for every place, shown first in a workout.
const { test, expect } = require('@playwright/test');
const { toPlace } = require('./places');
const fs = require('fs');

test.use({ viewport: { width: 412, height: 891 }, isMobile: true, hasTouch: true });
let errors;
test.beforeEach(async ({ page }) => { errors = []; page.on('pageerror', e => errors.push(e.message)); await page.goto('./'); });
test.afterEach(() => expect(errors).toEqual([]));

const seed = async (page, more = {}) => {
  await page.evaluate(o => { for (const k in o) localStorage.setItem('workoutlog.' + k, JSON.stringify(o[k])); }, {
    collections: { h: { name: 'Home', items: ['x-biceps-curl', 'x-push-up'], kit: null, at: 1 }, g: { name: 'Gym', items: ['x-leg-press', 'x-lat-pulldown', 'x-biceps-curl'], kit: null, at: 2 } },
    prefs: { main: { unit: 'kg', place: 'h' } }, ...more });
  await page.reload();
};
const names = page => page.locator('.box .nm');
const on = page => page.locator('.parts [aria-pressed=true]');
const leave = async page => { await page.tap('#finish'); await page.waitForSelector('#first'); };

test('starring never logs, and the next workout opens on favourites', async ({ page }) => {
  await seed(page); await toPlace(page, 'g'); await page.tap('#go-g');
  await expect(on(page)).toHaveText('All'); await expect(page.locator('.parts button').first()).toHaveText('Favourites');
  const star = await page.locator('#st-x-leg-press').boundingBox(); expect(Math.min(star.width, star.height)).toBeGreaterThanOrEqual(48);
  await page.tap('#st-x-leg-press'); await expect(page.locator('.ask')).toHaveCount(0); await expect(page.locator('#st-x-leg-press')).toHaveAttribute('aria-pressed', 'true');
  await expect(names(page)).toHaveCount(3); await page.tap('#pt-fav'); await expect(names(page)).toHaveText(['Leg press']);
  await leave(page); await toPlace(page, 'g'); await page.tap('#go-g'); await expect(on(page)).toHaveText('Favourites'); await expect(names(page)).toHaveText(['Leg press']);
  await page.reload(); await expect(on(page)).toHaveText('Favourites');
  await leave(page); await toPlace(page, 'h'); await page.tap('#go-h'); await expect(on(page)).toHaveText('All');
  await page.tap('#pt-fav'); await expect(page.locator('#nofav')).toContainText('No favourites at Home');
  await page.tap('#showall'); await expect(names(page)).toHaveCount(2);
});

test('an exercise starred once is a favourite everywhere', async ({ page }) => {
  await seed(page); await toPlace(page, 'h'); await page.tap('#go-h'); await page.tap('#pt-fav'); await expect(page.locator('#nofav')).toContainText('No favourites yet'); await page.tap('#pt-all');
  await page.tap('#h-x-biceps-curl'); await page.tap('#fb'); await expect(page.locator('#fb')).toHaveText('Favourite'); await expect(page.locator('#fb')).toHaveAttribute('aria-pressed', 'true');
  await page.tap('#back'); await leave(page); await toPlace(page, 'g'); await page.tap('#go-g'); await expect(names(page)).toHaveText(['Biceps curl']);
});

test('unstarring in Favourites removes the box, and can be undone', async ({ page }) => {
  await seed(page, { favourites: { 'x-lat-pulldown': { at: 1 }, 'x-leg-press': { at: 2 } } }); await toPlace(page, 'g'); await page.tap('#go-g');
  await page.tap('#st-x-lat-pulldown'); await expect(names(page)).toHaveText(['Leg press']); await expect(page.locator('#toast')).toContainText('Lat pulldown removed');
  await page.tap('#toast button'); await expect(names(page)).toHaveCount(2);
  await page.tap('#pt-all'); await page.tap('#st-x-lat-pulldown'); await expect(names(page)).toHaveCount(3);
});

test('a starred exercise the bench cannot do does not open Favourites', async ({ page }) => {
  await seed(page, { collections: { h: { name: 'Home', items: ['x-spider-curl', 'x-push-up'], kit: { u: 'kg', w: { dumbbell: [5] }, has: ['bench', 'bench-flat'] }, at: 1, seen: 99 } }, favourites: { 'x-spider-curl': { at: 1 } } });
  await toPlace(page, 'h'); await page.tap('#go-h'); await expect(on(page)).toHaveText('All');
});

test('backups carry favourites, and older files leave them alone', async ({ page }) => {
  await seed(page, { favourites: { 'x-leg-press': { at: 1 } } }); await page.tap('#t-settings');
  const [d] = await Promise.all([page.waitForEvent('download'), page.tap('#backup')]), text = fs.readFileSync(await d.path(), 'utf8');
  const favs = () => page.evaluate(() => Object.keys(JSON.parse(localStorage['workoutlog.favourites'] || '{}')).sort());
  const restore = async t => { await page.setInputFiles('#file', { name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(t) }); await page.tap('#restore'); await expect(page.locator('dialog')).toBeHidden(); };
  await page.evaluate(() => localStorage.setItem('workoutlog.favourites', '{"x-push-up":{"at":1}}')); await page.reload();
  await restore(JSON.stringify({ ...JSON.parse(text), favourites: undefined })); expect(await favs()).toEqual(['x-push-up']);
  await restore(text); expect(await favs()).toEqual(['x-leg-press', 'x-push-up']);
});
