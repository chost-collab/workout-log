// QA's check of the incline curl after the dumbbells were moved clear of the legs.
const { test, expect } = require('@playwright/test');

test('from the front, the weights of an incline curl never duck behind the legs', async ({ page }) => {
  await page.goto('./');
  const r = await page.evaluate(() => { const s = document.body.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'svg')); s.setAttribute('viewBox', '0 0 100 100'); s.style.cssText = 'position:fixed;left:0;top:0;width:400px;height:400px;z-index:9999';
    // the four ends of the two dumbbells, each in front of everything that is not a weight, a hand or an arm
    const hidden = []; for (let i = 0; i <= 20; i++) { s.innerHTML = drawMove('incline-curl', i / 20, moveViews('incline-curl').Front); const l = [...s.querySelectorAll('path')], last = Math.max(...l.map((e, n) => (e.getAttribute('fill') === '#5f6a7a' ? n : -1))), ends = l.map((e, n) => [e, n]).filter(([e]) => e.getAttribute('fill') === 'var(--hot)'); if (ends.length !== 4 || ends.some(([, n]) => n < last)) hidden.push(i / 20); } s.remove(); return hidden; });
  expect(r).toEqual([]);
});
