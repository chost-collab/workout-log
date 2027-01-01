// QA's check of the incline curl after the dumbbells were moved clear of the legs.
const { test, expect } = require('@playwright/test');

test('from the front, both weights of an incline curl pass the legs alike', async ({ page }) => {
  await page.goto('./');
  const r = await page.evaluate(() => { const s = document.body.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'svg')); s.setAttribute('viewBox', '0 0 100 100'); s.style.cssText = 'position:fixed;left:0;top:0;width:400px;height:400px;z-index:9999';
    // for each side: is its inner weight in front of the shorts on that side?
    const out = []; for (let i = 0; i <= 40; i++) { s.innerHTML = drawMove('incline-curl', i / 40, moveViews('incline-curl').Front); const l = [...s.querySelectorAll('path')].map((e, n) => { const b = e.getBBox(); return { n, c: e.getAttribute('fill'), x: b.x + b.width / 2, w: b.width }; }), mid = 50 + (l.filter(q => q.c === 'var(--hot)').reduce((a, q) => a + q.x, 0) / 4 - 50);
      const side = k => { const hot = l.filter(q => q.c === 'var(--hot)' && (q.x - mid) * k > 0).sort((a, b) => Math.abs(a.x - mid) - Math.abs(b.x - mid))[0], leg = l.filter(q => q.c === '#5f6a7a' && (q.x - mid) * k > 1).at(-1); return hot.n > leg.n; }; out.push([side(-1), side(1)]); } s.remove(); return out; });
  expect(r.filter(([a, b]) => a !== b)).toEqual([]); expect(r.at(-1)).toEqual([true, true]); // in front of the body at the top
  expect(r.filter(([a], i) => i && a !== r[i - 1][0]).length).toBeLessThan(2); // and they change places once at most
});
