'use strict';
// How-to pictures. drawMove(id, t, arrows) draws one moment of an exercise, from 0 (start) to 1 (finish), as the inside of a 100 x 100 svg.
// moveNote(id) is a line to show under the pictures, or ''. Everything else stays in here, as the names are short.
const { drawMove, moveNote, drawn } = (() => {
// How-to figures on a 100 x 100 grid. A pose is joint angles, not points, so arms and legs keep their length all the way through a move.
// Angles in degrees: 0 points right, 90 down, -90 up. A limb is [upper, lower], { to: [x, y], bend: 1 or -1 } to reach a fixed spot,
// or { pts: [joint, end] } when it points towards you and so looks short.
const LEN = { back: 26, neck: 10.5, arm: [14.5, 13.5], leg: [20, 20], foot: 7 };
const C = { skin: '#f1f2f4', vest: '#8f99a9', shorts: '#5f6a7a', shoe: '#c6ccd5', farSkin: '#9199a6', farShorts: '#4a5361', farShoe: '#7d8693', edge: '#31363f', frame: '#5d6776', pad: '#a3abb8', hot: '#ff6a13', farHot: '#a94a14', trail: '#ffc49a' };
const f2 = (n) => Math.round(n * 100) / 100, rad = (a) => a * Math.PI / 180, step = ([x, y], a, l) => [x + Math.cos(rad(a)) * l, y + Math.sin(rad(a)) * l], angle = (p, q) => Math.atan2(q[1] - p[1], q[0] - p[0]) * 180 / Math.PI;
// A limb that gets thinner: two circles joined by their outer edges
function taper(p, q, r, s) {
  const d = Math.hypot(q[0] - p[0], q[1] - p[1]) || 0.01, a = Math.atan2(q[1] - p[1], q[0] - p[0]), k = Math.acos(Math.max(-1, Math.min(1, (r - s) / d))), at = (c, w, b) => `${f2(c[0] + Math.cos(b) * w)} ${f2(c[1] + Math.sin(b) * w)}`;
  return `M${at(p, r, a + k)}A${r} ${r} 0 1 1 ${at(p, r, a - k)}L${at(q, s, a - k)}A${s} ${s} 0 0 1 ${at(q, s, a + k)}Z`;
}
const ball = ([x, y], r) => `M${f2(x - r)} ${f2(y)}a${r} ${r} 0 1 1 ${2 * r} 0a${r} ${r} 0 1 1 ${-2 * r} 0Z`;
// Outline first, then fill, so a part stands clear of what is behind it but has no seams of its own
const part = (list) => `<path d="${list.map((q) => q[0]).join('')}" fill="none" stroke="${C.edge}" stroke-width="3.4" stroke-linejoin="round"/>` + list.map(([d, c]) => `<path d="${d}" fill="${c}"/>`).join('');
function reach(from, limb, len) {
  if (limb.pts) return limb.pts;
  if (Array.isArray(limb)) { const mid = step(from, limb[0], len[0]); return [mid, step(mid, limb[1], len[1])]; }
  const [a, b] = len, d = Math.max(Math.abs(a - b) + 0.1, Math.min(a + b - 0.05, Math.hypot(limb.to[0] - from[0], limb.to[1] - from[1]))), base = angle(from, limb.to), k = Math.acos((a * a + d * d - b * b) / (2 * a * d)) * 180 / Math.PI;
  const mid = step(from, base + limb.bend * k, a); return [mid, step(from, base, d)];
}
function joints(p) {
  const hip = p.hip, neck = step(hip, p.back, LEN.back), head = step(neck, p.head ?? p.back, LEN.neck), far = (q, n) => (q === undefined ? n : q);
  return { hip, neck, head, near: reach(neck, p.arm, LEN.arm), farArm: reach(neck, far(p.arm2, p.arm), LEN.arm), leg: reach(hip, p.leg, LEN.leg), farLeg: reach(hip, far(p.leg2, p.leg), LEN.leg) };
}
// The pose part way through: every number in it, blended. Angles blend as angles, so joints swing.
const mix = (a, b, t) => (typeof a === 'number' ? a + ((b ?? a) - a) * t : Array.isArray(a) ? a.map((q, i) => mix(q, b?.[i], t)) : a && typeof a === 'object' ? Object.fromEntries(Object.keys(a).map((k) => [k, k === 'bend' ? a[k] : mix(a[k], b?.[k], t)])) : a);
// Both ends of a move, with each limb described the same way at both ends so it can be blended
const whole = new WeakMap();
function ends(m, sockets) {
  if (whole.has(m)) return whole.get(m);
  const a = { ...m.from }, b = { ...m.from, ...m.to }, near = (x, y) => x + 360 * Math.round((y - x) / 360);
  for (const k of ['arm', 'arm2', 'leg', 'leg2']) {
    if (!a[k] || !b[k]) continue; const kind = (l) => (Array.isArray(l) ? 'angles' : l.pts ? 'pts' : 'to'), [x, y] = [kind(a[k]), kind(b[k])]; if (x === y) continue;
    const len = LEN[k.slice(0, 3)], [p, q] = [a, b].map((s) => { const o = sockets(s)[k]; return [o, ...reach(o, s[k], len)]; });
    if (x === 'pts' || y === 'pts') { a[k] = { pts: p.slice(1) }; b[k] = { pts: q.slice(1) }; continue; }
    const turn = (o) => [angle(o[0], o[1]), angle(o[1], o[2])], A = Array.isArray(a[k]) ? a[k] : turn(p), B = Array.isArray(b[k]) ? b[k] : turn(q); a[k] = A.map((n, i) => near(n, B[i])); b[k] = B;
  }
  whole.set(m, [a, b]); return [a, b];
}
// The pose at t. m.via lists poses to pass through on the way, as [t, pose], when a straight blend would be wrong.
function poseAt(m, sockets, t) {
  const [a, b] = ends(m, sockets); if (!m.via) return mix(a, b, t);
  const keys = [[0, a], ...m.via.map(([k, p]) => [k, { ...a, ...p }]), [1, b]], i = Math.max(1, keys.findIndex(([k]) => k >= t)), [t0, p] = keys[i - 1], [t1, q] = keys[i]; return mix(p, q, (t - t0) / (t1 - t0));
}
const sideOn = (p) => { const neck = step(p.hip, p.back, LEN.back); return { arm: neck, arm2: neck, leg: p.hip, leg2: p.hip }; };
// Equipment. Orange is only what you move; what stays put is grey.
const spin = ([x, y], a, s) => `<g transform="translate(${f2(x)} ${f2(y)}) rotate(${f2(a)})">${s}</g>`;
const dumbbell = (at, a, c = C.hot) => spin(at, a, `<g fill="${c}" stroke="${C.edge}" stroke-width="1.2"><rect x="-6" y="-1.700" width="12" height="3.400"/><rect x="-11" y="-5.500" width="6" height="11" rx="1.600"/><rect x="5" y="-5.500" width="6" height="11" rx="1.600"/></g>`);
// A dumbbell pointing at you: the far end goes behind the hand and the near end in front of it
const hex = ([x, y], c, r = 5.600) => `<path d="M${[0, 1, 2, 3, 4, 5].map((i) => step([x, y], i * 60, r).map(f2).join(' ')).join('L')}Z" fill="${c}" stroke="${C.edge}" stroke-width="1.2" stroke-linejoin="round"/>`;
const endFar = ([x, y]) => hex([x + 3.500, y - 3], C.farHot), endNear = ([x, y]) => hex([x - 2, y + 1.800], C.hot) + `<circle cx="${f2(x - 2)}" cy="${f2(y + 1.800)}" r="2" fill="#b94a0b"/>`;
const plate = (at, r = 13) => `<g stroke="${C.edge}" stroke-width="1.2"><circle cx="${f2(at[0])}" cy="${f2(at[1])}" r="${r}" fill="${C.hot}"/><circle cx="${f2(at[0])}" cy="${f2(at[1])}" r="${r * 0.62}" fill="none" stroke="#b94a0b"/><circle cx="${f2(at[0])}" cy="${f2(at[1])}" r="2.400" fill="${C.skin}"/></g>`;
const line = (d, w = 3.4, c = C.frame) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const pad = (d) => line(d, 7.400, C.edge) + line(d, 5, C.pad);
const FLOOR = line('M6 95H94', 1.6);
const limb = ([a, b], from, far) => part([[taper(from, a, 3.900, 3.100), far ? C.farSkin : C.skin], [taper(a, b, 3.100, 2.500), far ? C.farSkin : C.skin], [ball(b, 3), far ? C.farSkin : C.skin]]);
function legOf([k, a], hip, foot, far) {
  const s = far ? C.farSkin : C.skin, half = [hip[0] + (k[0] - hip[0]) * 0.62, hip[1] + (k[1] - hip[1]) * 0.62];
  return part([[taper(a, step(a, foot, LEN.foot), 3, 2.200), far ? C.farShoe : C.shoe], [taper(hip, k, 6, 4.200), s], [taper(k, a, 4.200, 2.700), s], [taper(hip, half, 6.300, 5.300), far ? C.farShorts : C.shorts]]);
}
// Draws one moment of a move. m.under and m.held give the equipment.
function figure(m, t, extra = '') {
  const p = poseAt(m, sideOn, t), j = joints(p), n = p.nose ?? p.back + 90, chest = step(step(j.neck, p.back + 180, 9), n, 1.300);
  const head = part([[taper(j.neck, j.head, 3, 3), C.skin], [ball(step(j.head, n, 5.600), 1.900), C.skin], [ball(j.head, 6.600), C.skin]]) + spin(j.head, n, `<path d="M0.500 -6.600A6.620 6.620 0 1 0 0.500 6.600L-1.800 2.500Q-1 -2 2.600 -4.200Z" fill="${C.shorts}"/>`);
  const torso = part([[taper(j.neck, j.hip, 5.600, 5.800), C.vest], [ball(chest, 5.700), C.vest], [ball(j.hip, 6), C.shorts]]);
  const held = m.held ? m.held(j, p, t) : {};
  return (m.under ? m.under(j, p, t) : '') + legOf(j.farLeg, j.hip, p.foot2 ?? p.foot ?? 0, true) + (held.far || '') + (m.noFar ? '' : limb(j.farArm, j.neck, true)) + (held.behind || '') + head + torso + (m.middle ? m.middle(j, p, t) : '') + legOf(j.leg, j.hip, p.foot ?? 0, false) + (held.near || '') + limb(j.near, j.neck, false) + (held.front || '') + (m.over ? m.over(j, p, t) : '') + extra;
}
// Dashed arrows. Each is a list of points, or for a curve [from, to, how far it bows out].
function arrows(list) {
  return (list || []).map(([a, b, bow = 0]) => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = [(b[1] - a[1]) / d, (a[0] - b[0]) / d]; return arrow(Array.from({ length: 13 }, (_, i) => a.map((q, k) => q + (b[k] - q) * i / 12 + u[k] * bow * Math.sin(i / 12 * Math.PI)))); }).join('');
}
function arrow(l) {
  const e = l.at(-1), g = angle(l.at(-4) || l[0], e), s = 'M' + l.map((c) => c.map(f2).join(' ')).join('L'), h = `M${step(e, g + 145, 6).map(f2).join(' ')}L${step(e, g, 1.500).map(f2).join(' ')}L${step(e, g - 145, 6).map(f2).join(' ')}`;
  return `<path d="${s}" fill="none" stroke="${C.edge}" stroke-width="5"/><path d="${h}" fill="none" stroke="${C.edge}" stroke-width="5.500"/><path d="${s}" fill="none" stroke="${C.trail}" stroke-width="2.200" stroke-dasharray="4 2.600"/><path d="${h}" fill="none" stroke="${C.trail}" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round"/>`;
}

// Someone facing you. Give the arm and leg on the left; the right side mirrors it unless arm2 is given.
// y moves the whole body, sit draws the thighs coming towards you, bent leans the body forward so you see the top of the head.
function facing(m, t, extra = '') {
  // turn goes from -1 to 1: the shoulder that comes forward rises, because whoever is turning is leaning back
  const base = m.bent ? 41 : 28.500, sockets = (s) => { const h = base + (s.y || 0) - (s.shrug || 0), a = rad(40 * (s.turn || 0)), w = 11.500 * Math.cos(a), r = 6 * Math.sin(a); return { arm: [50 - w, h - r], arm2: [50 + w, h + r] }; };
  const p = poseAt(m, sockets, t), S = sockets(p), y = p.y || 0, up = p.shrug || 0, flip = ([a, b]) => [100 - a, b], down = ([a, b]) => [a, b + y], sh = S.arm, shR = S.arm2, turn = p.turn || 0, hip = [44.500, (m.bent ? 52 : 54) + y];
  const arm = reach(sh, p.arm, LEN.arm), right = p.arm2 ? reach(shR, p.arm2, LEN.arm) : arm.map(flip), leg = p.leg ? p.leg.pts.map(down) : [[43.500, 71.500 + y], [42.500, 90 + y]], toe = p.toe ?? 100;
  const legs = (g, [k, a], h) => part([[taper(a, g(step([a[0] > 50 ? 100 - a[0] : a[0], a[1]], toe, 4)), 3, 2.800), C.shoe], [taper(h, k, 5.600, 4.200), C.skin], [taper(k, a, 4.200, 2.800), C.skin], [taper(h, [h[0] + (k[0] - h[0]) * 0.62, h[1] + (k[1] - h[1]) * 0.62], 6, 5.200), C.shorts]]);
  const T = (sh[1] + shR[1]) / 2 - 4.500, B = hip[1], torso = part([[`M${f2(sh[0] - 2)} ${f2(sh[1] - 3.500)}Q50 ${f2(T - 3)} ${f2(shR[0] + 2)} ${f2(shR[1] - 3.500)}L59.500 ${f2(B - 1)}H40.500Z`, C.vest], [`M40.500 ${f2(B - 4)}H59.500L60.500 ${f2(B + 4)}H39.500Z`, C.shorts]]) + ('turn' in p ? line(`M${f2(50 + turn * 6)} ${f2(T + 1)}Q${f2(50 + turn * 8)} ${f2((T + B) / 2)} 50 ${f2(B - 5)}`, 1.2) : '');
  const hc = m.bent ? [50, sh[1] - 3] : [50, 13 + y], head = (m.bent ? '' : part([[taper([50, T + 1 + up], [50, 18 + y], 3.400, 3.400), C.skin]])) + part([...(turn ? [[ball([50 + turn * 6.500, hc[1] + 1], 1.900), C.skin]] : []), [ball(hc, 7), C.skin]]) + (m.bent ? `<path d="M${f2(hc[0] - 7)} ${f2(hc[1] + 1)}A7 7 0 0 1 ${f2(hc[0] + 7)} ${f2(hc[1] + 1)}Q50 ${f2(hc[1] + 4)} ${f2(hc[0] - 7)} ${f2(hc[1] + 1)}Z" fill="${C.shorts}"/>` : `<path d="M43 ${f2(hc[1])}A7 7 0 0 1 57 ${f2(hc[1])}Q50 ${f2(hc[1] - 6)} 43 ${f2(hc[1])}Z" fill="${C.shorts}"/>`);
  const j = { sh, hip, arm, right, leg, y }, held = m.held ? m.held(j, p, t) : '', fists = `<path d="${ball(arm[1], 2.600)}${ball(right[1], 2.600)}" fill="${C.skin}"/>`;
  const A = limb(arm, sh, false) + limb(right, shR, false), legsBoth = legs((q) => q, leg, hip) + legs(flip, leg.map(flip), flip(hip));
  return (m.under ? m.under(j, p, t) : '') + (m.sit ? '' : legsBoth) + (m.armsBehind ? A : '') + torso + (m.middle ? m.middle(j, p, t) : '') + head + (m.sit ? legsBoth : '') + (m.armsBehind ? '' : A) + held + (held && !m.noFist ? fists : '') + (m.over ? m.over(j, p, t) : '') + extra;
}
const perp = (from, to) => angle(from, to) - 90;
// Every move ends up here. zoom makes room for arms overhead.
function drawPose(m, t, withArrows) {
  const extra = withArrows ? arrows(m.arrows) : '', s = (m.view === 'above' ? above : m.view === 'front' ? facing : figure)(m, t, extra);
  return m.zoom ? `<g transform="translate(${f2(50 - 50 * m.zoom)} ${f2(95 - 95 * m.zoom)}) scale(${m.zoom})">${s}</g>` : s;
}

// The 98 moves. Side views face right. A stand-still part of a pose is only given in "from".
const STAND = (x, more = {}) => ({ hip: [x, 50.5], back: -90, nose: 0, leg: { to: [x, 90], bend: -1 }, arm: [90, 86], ...more });
const post = (d) => line(d), up = (x, a, b) => [[x, a], [x, b]];
// Holding things. The handle sits across the forearm unless a grip is given.
const g1 = (l, p) => p.grip ?? perp(l[0], l[1]);
const bells = (j, p) => ({ far: dumbbell(j.farArm[1].map((q, i) => q + (i ? -1.5 : 2)), g1(j.farArm, p), C.farHot), near: dumbbell(j.near[1], g1(j.near, p)) });
const oneBell = (j, p) => ({ near: dumbbell(j.near[1], g1(j.near, p)) });
const along = (j) => ({ near: dumbbell(step(j.near[1], angle(j.near[0], j.near[1]), 4), angle(j.near[0], j.near[1])) });
const bar = (r = 13) => (j) => ({ near: plate(j.near[1], r) });
const twoBells = (j, p) => { const a = p.grip ?? perp(j.arm[0], j.arm[1]); return dumbbell(j.arm[1], a) + dumbbell(j.right[1], p.arm2 ? p.grip2 ?? perp(j.right[0], j.right[1]) : -a); };
const facingBells = (j) => ({ near: endFar(j.near[1]), front: endNear(j.near[1]) });
const endsHeld = (j) => endFar(j.arm[1]) + endFar(j.right[1]), endsOver = (j) => endNear(j.arm[1]) + endNear(j.right[1]);
// Presses: the elbow stays under the hand, so the forearm stays upright, and out to the side, so the upper arm looks short.
// x and y are how far the elbow starts from the shoulder.
const press = (p, x, y) => { const n = step(p.hip, p.back, LEN.back), at = (a, b) => [n[0] + a, n[1] + b]; return { from: { ...p, arm: { pts: [at(x, y), at(x, y - 13.5)] } }, to: { arm: { pts: [at(0.5, -14.4), at(0.5, -27.9)] } } }; };
const kettle = ([x, y], a = 0) => spin([x, y], a, `<g stroke="${C.edge}" stroke-width="1"><path d="M-3.5 8L-4 1.500Q-4 -1.500 0 -1.500T4 1.500L3.500 8" fill="none" stroke="${C.hot}" stroke-width="2.600"/><circle cy="11" r="6.500" fill="${C.hot}"/></g>`);
// A weight stack on the right. lift is how far the top plates have risen.
const stack = (lift, top = 6, from = 60) => line(`M90 94V${top}H${from}`) + `<g fill="${C.frame}">${[0, 1, 2, 3, 4].map((i) => `<rect x="78" y="${58 + i * 6.500}" width="15" height="5" rx="1"/>`).join('')}</g>` + line(`M85.500 ${top}V${f2(51 - lift)}`, 1.4, C.trail) + `<g fill="${C.hot}">${[0, 1, 2].map((i) => `<rect x="78" y="${f2(38.500 + i * 6.500 - lift)}" width="15" height="5" rx="1"/>`).join('')}</g>`;
const cable = (a, b) => line(`M${a.map(f2).join(' ')}L${b.map(f2).join(' ')}`, 1.4, C.trail);
const pulley = (x, y) => `<circle cx="${x}" cy="${y}" r="3" fill="${C.frame}"/>`;
const grab = ([x, y], a = 90, l = 7) => { const q = step([x, y], a, l), w = step([x, y], a, -l); return line(`M${w.map(f2).join(' ')}L${q.map(f2).join(' ')}`, 3.8, C.hot); };
const chair = (x, y = 77) => post(`M${x} ${y}V94`) + pad(`M${x - 11} ${y}H${x + 8}`);
const bench = (a, b, y = 73) => post(`M${a + 5} ${y}V94M${b - 5} ${y}V94`) + pad(`M${a} ${y}H${b}`);
// Lying positions: on a bench, on the floor
const LIE = { hip: [54, 64], back: -180, head: -180, nose: -90, leg: { to: [72, 90], bend: -1 } }, MAT = { hip: [54, 86.500], back: -180, head: -180, nose: -90, leg: { to: [77, 90], bend: -1 } };
const LOW = [26, -92], HIGH = [-90, -90], FLOORLOW = [14, -92];
const INC = { hip: [48, 69], back: -138, head: -130, nose: -40, leg: { to: [70, 90], bend: -1 } }, INCB = () => FLOOR + post('M36 80V94M26 94H48') + post('M37 81L24 62') + pad('M19 47.500L40 71.500') + pad('M42 78H58');
const DEC = { hip: [54, 60], back: -196, head: -196, nose: -106, leg: { to: [76, 76], bend: -1 }, foot: 60 }, DECB = () => FLOOR + post('M26 78V94M62 68V94') + pad('M10 81.500L64 65.500') + line('M64 66L78 72', 2.600) + pad('M72 80L74 80');
const HINGE = { hip: [29, 55], back: -30, head: -22, nose: 60, leg: { to: [45, 90], bend: -1 }, arm: [93, 93] };
const PRONE = { hip: [36, 62], back: -45, head: -38, nose: 40, leg: { to: [11, 88], bend: -1 }, foot: 45 }, PRONEB = () => FLOOR + post('M54 62V94M42 94H68') + pad('M43 71L69 45');
const SQ = { hip: [30, 70], back: -63, head: -76, nose: 2, leg: { to: [42, 90], bend: -1 } };
const PLANK = { hip: [43.740, 71.400], back: -21, head: -14, nose: 68, leg: [158.600, 158.600], foot: 70, arm: { to: [68, 90.500], bend: 1 } }, DOWN = { hip: [46.430, 83.600], back: -3.500, head: -2, nose: 86, leg: [176.560, 176.560] };
const SEATF = { pts: [[36, 68], [37, 89]] }, STOOL = () => FLOOR + post('M50 66V94M42 94H58') + pad('M39 64H61');
const MOVES2 = {
  'chest-press-machine': { from: { hip: [36, 68], back: -92, nose: 0, leg: { to: [55, 90], bend: -1 }, arm: { pts: [[32, 51], [45.5, 50]] } }, to: { arm: { pts: [[49, 44.5], [62, 47]] } }, arrows: [[[56, 35], [70, 35]]],
    under: (j, p, t) => FLOOR + stack(16 * t, 6, 68) + chair(38) + pad('M26 40V72') + line(`M70 6L${f2(j.near[1][0] + 2)} ${f2(j.near[1][1])}`, 2.600), held: (j) => ({ near: grab(j.near[1]) }) },
  'shoulder-press-machine': { ...press({ hip: [36, 68], back: -92, nose: 0, leg: { to: [55, 90], bend: -1 } }, 5, 11.5), arrows: [up(57, 34, 18)],
    under: (j, p, t) => FLOOR + stack(18 * t, 6, 86) + chair(38) + pad('M26 40V72') + line(`M74 94V44L${f2(j.near[1][0])} ${f2(j.near[1][1])}`, 2.600), held: (j) => ({ near: grab(j.near[1], 0, 6) }) },
  'pec-fly-machine': { view: 'front', sit: true, from: { arm: { pts: [[25, 31], [12.5, 30]] }, leg: SEATF }, to: { arm: { pts: [[34, 34], [45, 33]] } }, arrows: [[[14, 48], [30, 48], -3]], noFist: true,
    under: (j) => STOOL() + pad('M50 26V56') + line('M12 6H88M50 6V24') + line(`M${f2(j.arm[1][0])} 6V30M${f2(j.right[1][0])} 6V30`, 2.600), over: (j) => grab(j.arm[1], 90, 8) + grab(j.right[1], 90, 8) + `<path d="${ball(j.arm[1], 2.600)}${ball(j.right[1], 2.600)}" fill="${C.skin}"/>` },
  'lat-pulldown': { from: { hip: [40, 68], back: -90, head: -90, nose: 0, arm: { to: [48, 16], bend: 1 }, leg: { to: [58, 90], bend: -1 } }, to: { back: -100, head: -96, nose: -4, arm: { pts: [[40.500, 55], [46, 43]] } }, arrows: [up(64, 20, 38)],
    under: (j, p, t) => FLOOR + chair(41) + stack(14 * t, 6, 48) + cable([48, 6], j.near[1]), held: (j) => { const [x, y] = j.near[1]; return { near: line(`M${f2(x - 5)} ${f2(y + 3)}L${f2(x - 2)} ${f2(y)}H${f2(x + 8)}L${f2(x + 11)} ${f2(y + 3)}`, 3.8, C.hot) }; }, over: () => pad('M52 58.500H61') + line('M61 58.500H72V94', 2.6) },
  'seated-cable-row': { from: { hip: [32, 72], back: -86, head: -87, nose: 2, leg: { to: [66, 76], bend: -1 }, foot: -78, arm: { to: [61, 51.500], bend: 1 } }, to: { back: -91, head: -90, arm: { to: [42, 59], bend: 1 } }, arrows: [[[66, 42], [50, 42]]],
    under: (j, p, t) => FLOOR + post('M28 81V94') + pad('M18 81H46') + stack(16 * t, 6, 86) + post('M72 58V94') + pulley(74, 56) + cable(j.near[1], [74, 56]) + cable([74, 56], [85.500, 56]), held: (j) => ({ near: grab(j.near[1], 90, 5) }) },
  'machine-row': { from: { hip: [34, 68], back: -88, nose: 0, leg: { to: [54, 90], bend: -1 }, arm: { to: [62, 48], bend: 1 } }, to: { arm: { to: [44, 53], bend: 1 } }, arrows: [[[68, 34], [52, 34]]],
    under: (j, p, t) => FLOOR + chair(35) + stack(16 * t, 6, 68) + line(`M70 6L${f2(j.near[1][0] + 2)} ${f2(j.near[1][1])}`, 2.600) + post('M58 94V62H49') + pad('M46.500 50V66'), held: (j) => ({ near: grab(j.near[1]) }) },
  'assisted-pull-up': { zoom: 0.92, from: { hip: [44, 64], back: -90, nose: 0, arm: { to: [48, 11], bend: 1 }, leg: [86, 176], foot: 170 }, to: { hip: [44, 40], back: -92, arm: { pts: [[45, 24], [48, 11]] } }, arrows: [up(66, 52, 34)],
    under: (j, p, t) => FLOOR + stack(18 * (1 - t), 4, 86) + line('M72 94V11') + line('M40 11H72', 3.800, C.pad) + line(`M50 ${f2(j.leg[0][1] + 8)}H72`) + pad(`M24 ${f2(j.leg[0][1] + 7)}H52`) },
  'triceps-extension': { from: STAND(38, { arm: [84, -28] }), to: { arm: [84, 72] }, arrows: [[[64, 32], [59, 54], 5]],
    under: (j, p, t) => FLOOR + stack(16 * t, 4, 52) + pulley(54, 6) + cable([54, 7], j.near[1]), held: (j) => ({ near: grab(j.near[1], angle(j.near[0], j.near[1]) + 90, 5) }) },
  'cable-curl': { from: STAND(34, { arm: [88, 62] }), to: { arm: [84, -48] }, arrows: [[[52, 54], [56, 32], -5]],
    under: (j, p, t) => FLOOR + stack(16 * t, 6, 86) + pulley(72, 88) + cable([72, 88], j.near[1]) + cable([72, 88], [85.500, 72]), held: (j) => ({ near: grab(j.near[1], angle(j.near[0], j.near[1]) + 90, 5) }) },
  'cable-fly': { view: 'front', from: { arm: { pts: [[25, 33], [14, 27]] } }, to: { arm: { pts: [[32.500, 41], [45, 45]] } }, arrows: [[[13, 46], [30, 55], -3]],
    under: (j) => FLOOR + line('M6 94V8H94V94') + pulley(7, 14) + pulley(93, 14) + cable([7, 14], j.arm[1]) + cable([93, 14], j.right[1]), held: (j) => grab(j.arm[1], perp(j.arm[0], j.arm[1]), 4) + grab(j.right[1], -perp(j.arm[0], j.arm[1]), 4) },
  'face-pull': { from: STAND(34, { arm: { pts: [[47, 23], [60, 22]] } }), to: { arm: { pts: [[31, 23], [40, 13.5]] } }, arrows: [[[70, 34], [54, 34]]], note: 'Elbows go out to the sides',
    under: (j, p, t) => FLOOR + stack(15 * t, 4, 86) + post('M72 94V16') + pulley(72, 18) + cable([72, 18], j.near[1]), held: (j) => ({ near: grab(j.near[1], 100, 4) }) },
  'leg-press': { from: { hip: [36, 74], back: -128, head: -118, nose: -28, arm: { to: [36, 75], bend: 1 }, leg: { to: [55, 58], bend: -1 }, foot: -128 }, to: { leg: { to: [65, 48], bend: -1 } }, arrows: [[[56, 30], [67, 20]]],
    under: () => FLOOR + pad('M12.500 48L30 78') + pad('M33 84L48 80') + post('M32 86V94M46 82V94') + line('M50 86L94 43'), held: (j) => { const a = j.leg[1], q = step(a, -43, 6), w = step(a, -43, 17); return { far: plate(w, 11) + line(`M${step(q, -133, 13).map(f2).join(' ')}L${step(q, 47, 10).map(f2).join(' ')}`, 4.600, C.hot) }; } },
  'leg-extension': { from: { hip: [36, 60], back: -98, head: -94, nose: -2, arm: { to: [37, 61], bend: 1 }, leg: [4, 92], foot: 0 }, to: { leg: [4, 6], foot: -80 }, arrows: [[[74, 80], [86, 62], 5]],
    under: () => FLOOR + post('M36 72V94M24 94H52') + pad('M25 34L27.500 64') + pad('M27 69.500H52'), held: (j) => { const a = j.leg[1], s = angle(j.leg[0], a), q = step(step(a, s, -2), s - 90, 6.500); return { behind: line(`M56 67L${q.map(f2).join(' ')}`, 2.600), near: '', front: `<circle cx="${f2(q[0])}" cy="${f2(q[1])}" r="4.600" fill="${C.hot}" stroke="${C.edge}" stroke-width="1.2"/>` }; } },
  'leg-curl': { from: { hip: [46, 58], back: -180, head: -178, nose: 80, arm: { to: [24, 76], bend: 1 }, leg: [2, 2], foot: 74 }, to: { leg: [2, -98], foot: -12 }, arrows: [[[95, 46], [80, 34], -5]],
    under: () => FLOOR + bench(10, 64, 67.500), held: (j) => { const a = j.leg[1], s = angle(j.leg[0], a), q = step(step(a, s, -1), s - 90, 6.500); return { behind: line(`M66 66L${q.map(f2).join(' ')}`, 2.600), front: `<circle cx="${f2(q[0])}" cy="${f2(q[1])}" r="4.600" fill="${C.hot}" stroke="${C.edge}" stroke-width="1.2"/>` }; } },
  'hip-abductor-machine': { view: 'front', sit: true, from: { arm: { pts: [[33, 42], [36, 55]] }, leg: { pts: [[43, 68], [43, 89]] } }, to: { leg: { pts: [[25, 66], [28, 88]] } }, arrows: [[[31, 80], [14, 80]]],
    under: () => STOOL() + pad('M50 24V56'), over: (j) => [j.leg[0][0] - 7, 107 - j.leg[0][0]].map((x) => line(`M${f2(x)} 60V74`, 5, C.hot)).join('') },
  'smith-machine-squat': { zoom: 0.94, from: STAND(43, { arm: [92, -112] }), to: { ...SQ, hip: [31, 70], leg: { to: [43, 90], bend: -1 }, arm: [78, -122] }, arrows: [up(66, 30, 52)], under: () => FLOOR + line('M39 94V4M32 94H60'), held: (j) => ({ behind: plate(step(j.neck, 190, 4), 12) }) },
  'back-extension': { from: { hip: [44, 58], back: 40, head: 44, nose: 140, arm: [210, 90], leg: { to: [16, 86], bend: 1 }, foot: 45 }, to: { back: -45, head: -45, nose: 45, arm: [115, -5] }, arrows: [[[82, 70], [80, 38], -6]], under: () => FLOOR + post('M44 74V94M30 94H64') + pad('M39.500 76.500L49 67') + line('M22 94L12 82') },
  'bench-press': { ...press(LIE, 8, 5), arrows: [up(56, 42, 24)], under: () => FLOOR + bench(12, 62), held: bar(13) },
  'incline-dumbbell-press': { ...press(INC, 5, 7), arrows: [up(56, 38, 20)], under: INCB, held: facingBells },
  'dumbbell-floor-press': { ...press(MAT, 8, 4), arrows: [up(56, 66, 48)], under: () => FLOOR, held: facingBells },
  'overhead-press': { zoom: 0.82, ...press(STAND(46), 5, 11.5), arrows: [up(70, 20, 2)], under: () => FLOOR, held: facingBells },
  'lateral-raise': { view: 'front', from: { arm: [98, 94] }, to: { arm: [176, 182] }, arrows: [[[15, 64], [9, 46], 4]], under: () => FLOOR, held: endsHeld, over: endsOver },
  'barbell-row': { from: HINGE, to: { arm: [176, 54] }, arrows: [up(78, 70, 52)], under: () => FLOOR, held: bar(13) },
  'dumbbell-row': { from: { hip: [32, 50.5], back: -14, head: -8, nose: 62, grip: 0, arm: [92, 90], arm2: { to: [65, 66.500], bend: -1 }, leg: { to: [30, 90], bend: -1 }, leg2: { to: [46, 67], bend: -1 }, foot: 0, foot2: 170 }, to: { arm: [192, 84] }, arrows: [up(88, 62, 43)],
    under: () => FLOOR + post('M48 74V94M84 74V94') + pad('M42 72H90'), held: oneBell },
  'biceps-curl': { from: STAND(44), to: { arm: [86, -54] }, arrows: [[[64, 54], [66, 32], -5]], under: () => FLOOR, held: facingBells, note: 'Palms facing up' },
  'hammer-curl': { from: STAND(44), to: { arm: [86, -54] }, arrows: [[[64, 54], [66, 32], -5]], under: () => FLOOR, held: bells, note: 'Palms facing each other' },
  'back-squat': { zoom: 0.94, from: STAND(41.5, { back: -83, head: -88, leg: { to: [40, 90], bend: -1 }, arm: [98, -105] }), to: { ...SQ, hip: [28, 70], back: -47, head: -62, nose: 12, leg: { to: [40, 90], bend: -1 }, arm: [108, -95] }, arrows: [up(66, 30, 52)], under: () => FLOOR, held: (j) => ({ behind: plate(step(j.neck, 190, 4), 12) }) },
  'goblet-squat': { from: STAND(42, { arm: [68, -48] }), to: { ...SQ, hip: [33, 70], back: -70, arm: [60, -48] }, arrows: [up(72, 34, 56)], under: () => FLOOR, held: (j) => ({ near: dumbbell(step(j.near[1], 90, 1), 90) }) },
  'front-squat': { zoom: 0.94, from: STAND(43, { arm: [8, -156] }), to: { ...SQ, hip: [33.5, 70], back: -68, leg: { to: [43, 90], bend: -1 }, arm: [8, -156] }, arrows: [up(76, 34, 56)], under: () => FLOOR, held: (j) => ({ behind: plate(step(j.neck, -10, 6), 12) }) },
  'deadlift': { from: { hip: [25, 64], back: -29, head: -36, nose: 40, leg: { to: [42, 90], bend: -1 }, arm: [94, 94] }, to: STAND(42, { head: -90, arm: [84, 86] }), via: [[0.5, { hip: [27, 57], back: -33, head: -42, nose: 34, arm: [97, 97] }]], arrows: [up(74, 74, 54)], under: () => FLOOR, held: bar(13) },
  'romanian-deadlift': { from: STAND(42, { head: -90, arm: [84, 86] }), to: { hip: [26, 54.5], back: -12, head: -6, nose: 76, leg: { to: [42, 90], bend: -1 }, arm: [98, 98] }, via: [[0.5, { hip: [33, 52], back: -51, head: -48, nose: 38, leg: { to: [42, 90], bend: -1 }, arm: [101, 101] }]], arrows: [up(76, 50, 70)], under: () => FLOOR, held: facingBells },
  'hip-thrust': { from: { hip: [48, 84], back: -142, head: -120, nose: -35, arm: { to: [47, 75], bend: -1 }, leg: { to: [74, 91], bend: -1 } }, to: { hip: [54, 68], back: -178, head: -165, nose: -75, arm: { to: [53, 60], bend: -1 } }, arrows: [up(66, 52, 36)], under: () => FLOOR + bench(8, 31, 77), held: (j) => ({ near: plate([j.hip[0] + 1, j.hip[1] - 9], 12) }) },
  'bulgarian-split-squat': { from: { hip: [44, 52], back: -88, nose: 0, leg: { to: [54, 90], bend: -1 }, leg2: { to: [17, 66], bend: -1 }, foot2: 170, arm: [90, 88] }, to: { hip: [41, 66], back: -80 }, arrows: [up(74, 42, 60)], under: () => FLOOR + bench(4, 26, 72), held: bells },
  'calf-raise': { zoom: 0.94, from: STAND(46, { hip: [46, 49.5], leg: { to: [46, 89], bend: -1 }, foot: 0 }), to: { hip: [49.3, 43.6], leg: { to: [49.3, 83], bend: -1 }, foot: 58 }, arrows: [up(70, 60, 44)], under: () => FLOOR, held: bells },
  'kettlebell-swing': { from: { hip: [28, 56], back: -18, head: -20, nose: 55, leg: { to: [42, 90], bend: -1 }, arm: [118, 124] }, via: [[0.5, { hip: [39.500, 51.300], back: -74, head: -76, nose: 12, arm: [84, 84] }]], to: STAND(42, { head: -90, arm: [10, 6] }), arrows: [[[66, 72], [84, 40], 8]], under: () => FLOOR, held: (j) => ({ near: kettle(j.near[1], angle(j.near[0], j.near[1]) - 90) }) },
  'push-up': { from: PLANK, via: [[0.5, { hip: [45.560, 77.400], leg: [167.580, 167.580], back: -12.300, head: -8, nose: 77, arm: { pts: [[65.500, 77.500], [68, 90.500]] } }]], to: { ...DOWN, arm: { pts: [[64.500, 77.500], [68, 90.500]] } }, arrows: [up(88, 56, 74)], under: () => FLOOR },
  'pike-push-up': { from: { hip: [44, 48], back: 50, head: 58, nose: 140, leg: { to: [27, 84], bend: 1 }, foot: 70, arm: { to: [75.5, 91.5], bend: -1 } }, to: { hip: [52, 53], back: 50, head: 62, leg: { to: [27, 84], bend: 1 }, arm: { pts: [[66, 82.3], [75.5, 91.5]] } }, arrows: [up(84, 54, 72)], under: () => FLOOR },
  'diamond-push-up': { from: { ...PLANK, arm: { to: [66, 90], bend: 1 } }, via: [[0.5, { hip: [45.560, 77.400], leg: [167.580, 167.580], back: -12.300, head: -8, nose: 77, arm: { to: [66, 90], bend: 1 } }]], to: { ...DOWN, arm: { to: [66, 90], bend: 1 } }, arrows: [up(88, 56, 74)], under: () => FLOOR, note: 'Hands close together under your chest' },
  'bench-dip': { from: { hip: [37, 60], back: -96, nose: -4, leg: { to: [66.5, 86.5], bend: -1 }, foot: -50, arm: { to: [28, 62], bend: 1 } }, to: { hip: [42.500, 73], back: -92 }, arrows: [up(58, 34, 52)], under: () => FLOOR + bench(8, 29, 68) },
  'dip': { from: { hip: [44, 46], back: -86, nose: 4, leg: [72, 180], foot: 160, arm: { to: [44, 48], bend: 1 } }, to: { hip: [43, 54.300], back: -74, nose: 16 }, arrows: [up(70, 24, 42)], under: () => FLOOR + line('M34 51V94M64 51V94') + line('M28 51H70', 3.800, C.pad) },
  'pull-up': { view: 'front', zoom: 0.86, armsBehind: true, from: { y: 2.5, arm: { to: [27, 5.5], bend: -1 }, leg: { pts: [[43.5, 71.5], [44.5, 88]] } }, to: { y: -17, arm: { to: [27, 5.5], bend: -1 } }, arrows: [up(12, 60, 40)], under: () => FLOOR, middle: () => line('M8 5H92', 3.800, C.pad), over: () => `<path d="${ball([27, 5.500], 3)}${ball([73, 5.500], 3)}" fill="${C.skin}"/>`, note: 'Palms facing away from you' },
  'chin-up': { view: 'front', zoom: 0.86, from: { y: 2.5, arm: { pts: [[36.5, 18], [39, 5.5]] }, leg: { pts: [[43.5, 71.5], [44.5, 88]] } }, to: { y: -17, arm: { pts: [[33.500, 18.500], [38, 5.5]] } }, arrows: [up(14, 60, 40)], under: () => FLOOR, middle: () => line('M8 5H92', 3.800, C.pad), over: () => `<path d="${ball([38.500, 5.500], 3)}${ball([61.500, 5.500], 3)}" fill="${C.skin}"/>`, note: 'Palms facing you' },
  'inverted-row': { zoom: 0.94, from: { hip: [54.970, 79], back: -13.300, head: -14, nose: -104, leg: [167, 167], foot: -100, arm: { to: [70, 47], bend: 1 } }, via: [[0.5, { hip: [53.090, 73.020], leg: [158, 158], back: -22, head: -22.500, nose: -112, arm: { pts: [[69.700, 60.300], [70, 47]] } }]], to: { hip: [50.290, 67.400], leg: [149, 149], back: -31, head: -31, nose: -121, arm: { pts: [[67, 60], [70, 47]] } }, arrows: [up(96, 60, 42)], under: () => FLOOR + line('M70 94V47') + `<circle cx="70" cy="47" r="5.500" fill="${C.pad}"/>` },
  'bodyweight-squat': { from: STAND(44, { arm: [86, 84] }), to: { ...SQ, hip: [32, 71], leg: { to: [44, 90], bend: -1 }, arm: [2, -2] }, arrows: [up(84, 34, 56)], under: () => FLOOR },
  'reverse-lunge': { from: STAND(50, { leg2: { to: [50, 90], bend: -1 }, foot2: 0 }), via: [[0.45, { hip: [44, 53], leg2: { to: [26, 82], bend: -1 }, foot2: 40 }]], to: { hip: [36, 67], leg2: { to: [9, 84], bend: -1 }, foot2: 66 }, arrows: [[[36, 84], [14, 84], -5]], under: () => FLOOR },
  'step-up': { zoom: 0.84, from: { hip: [38, 50.5], back: -84, nose: 4, leg: { to: [62, 72], bend: -1 }, leg2: { to: [36, 90], bend: -1 }, arm: [100, 60] }, via: [[0.55, { hip: [51, 42], back: -82, nose: 6, leg2: { to: [38, 74], bend: -1 }, foot2: 30, arm: [94, 60] }]], to: { hip: [62, 33], back: -90, nose: 0, leg: { to: [62, 72], bend: -1 }, leg2: { to: [64, 72], bend: -1 }, arm: [90, 80] }, arrows: [[[10, 50], [18, 28]]], under: () => FLOOR + `<rect x="50" y="76" width="32" height="18.500" rx="2" fill="${C.pad}"/>` },
  'glute-bridge': { from: { ...MAT, leg: { to: [73, 90], bend: -1 }, arm: [8, 4] }, to: { hip: [54.5, 76.2], back: -199, head: -186, arm: [14, 2] }, arrows: [up(54, 66, 50)], under: () => FLOOR },
  'single-leg-calf-raise': { zoom: 0.88, from: STAND(44, { hip: [44, 46], leg: { to: [44, 85], bend: -1 }, foot: 18, leg2: [80, 168], foot2: 160, arm: { to: [58, 36], bend: 1 } }), to: { hip: [47, 42.2], leg: { to: [47, 81.3], bend: -1 }, foot: 58, arm: { to: [58, 36], bend: 1 } }, arrows: [up(76, 60, 44)], under: () => FLOOR + `<rect x="46" y="88" width="24" height="6.500" rx="1.500" fill="${C.pad}"/>` + line('M61 88V32') },
  'burpee': { zoom: 0.78, from: { ...PLANK, leg: { to: [6.500, 86], bend: -1 } }, via: [[0.22, { hip: [44, 63], back: 0, head: 4, nose: 80, leg: { to: [28, 83], bend: -1 }, foot: 60 }], [0.45, { hip: [44, 70], back: -12, head: -8, nose: 70, leg: { to: [50, 90], bend: -1 }, foot: 0 }], [0.75, { hip: [48, 54], back: -78, head: -80, nose: 6, leg: { to: [50, 90], bend: -1 }, foot: 0, arm: { to: [70, 26], bend: 1 } }]], to: { hip: [50, 38], back: -90, head: -90, nose: 0, leg: { to: [49, 76], bend: -1 }, foot: 70, arm: { to: [55, -14], bend: 1 } }, arrows: [[[34, 60], [34, 40]], [[14, 78], [34, 78]]], under: () => FLOOR, note: 'Drop to a push-up position, step back in, then jump' },
  'sit-up': { from: { ...MAT, back: -180, arm: [-72, -196] }, to: { back: -112, head: -108, nose: -18, arm: [-4, -122] }, arrows: [[[22, 62], [40, 40], -5]], under: () => FLOOR },
  'leg-raise': { from: { hip: [46, 86.5], back: -180, head: -180, nose: -90, arm: [8, 3], leg: [0, 0], foot: -80 }, to: { leg: [-86, -86], foot: -160 }, arrows: [[[88, 70], [66, 48], -6]], under: () => FLOOR },
  'russian-twist': { view: 'front', sit: true, zoom: 1, from: { y: 24, turn: -1, arm: { pts: [[31, 61], [35, 66]] }, arm2: { pts: [[48.5, 58], [37, 64.5]] }, leg: { pts: [[36, 43], [43, 65]] } }, to: { turn: 1, arm: { pts: [[51.5, 58], [63, 64.5]] }, arm2: { pts: [[69, 61], [65, 66]] } }, arrows: [[[32, 20], [68, 20], 6]], under: () => FLOOR, held: (j) => dumbbell([(j.arm[1][0] + j.right[1][0]) / 2, j.arm[1][1]], 90) },
  'band-pull-apart': { view: 'front', from: { arm: { pts: [[40.5, 33.5], [42.5, 38.5]] } }, to: { arm: [178, 182] }, arrows: [[[28, 46], [10, 46]]], under: () => FLOOR, held: (j) => line(`M${j.arm[1].map(f2).join(' ')}L${j.right[1].map(f2).join(' ')}`, 3, C.hot) },
  'cross-body-curl': { view: 'front', from: { arm: [98, 92], arm2: [82, 88] }, to: { arm: { pts: [[40, 40], [51.500, 33]] }, arm2: [82, 88] }, arrows: [[[14, 60], [16, 38], 5]], under: () => FLOOR, held: endsHeld, over: endsOver },
  'reverse-curl': { from: STAND(44), to: { arm: [86, -40] }, arrows: [[[64, 54], [66, 34], -5]], under: () => FLOOR, held: facingBells, note: 'Palms facing down' },
  'concentration-curl': { from: { hip: [34, 66], back: -52, head: -56, nose: 36, leg: { to: [60, 90], bend: -1 }, arm: [92, 86], arm2: { to: [52, 58], bend: -1 } }, to: { arm: [92, -50] }, arrows: [[[70, 72], [74, 50], -5]], under: () => FLOOR + chair(32, 75), held: facingBells, note: 'Elbow against your inner thigh' },
  'overhead-triceps-extension': { zoom: 0.78, from: STAND(48, { arm: [-84, -214] }), to: { arm: [-86, -88] }, arrows: [[[20, 10], [30, -14], 4]], under: () => FLOOR, held: along },
  'triceps-kickback': { from: { ...HINGE, arm: [156, 88] }, to: { arm: [156, 158] }, arrows: [[[34, 74], [10, 62], 5]], under: () => FLOOR, held: bells },
  'lying-triceps-extension': { from: { ...MAT, arm: [-92, -204] }, to: { arm: [-92, -90] }, arrows: [[[10, 62], [20, 50], 3]], under: () => FLOOR, held: bells },
  'bent-over-row': { from: { ...HINGE, grip: 0 }, to: { arm: [170, 70] }, arrows: [up(78, 70, 52)], under: () => FLOOR, held: bells },
  'wide-elbow-row': { view: 'front', bent: true, from: { arm: [94, 90] }, to: { arm: { pts: [[25, 40], [26, 53.300]] } }, arrows: [up(12, 70, 52)], under: () => FLOOR, held: twoBells, note: 'Elbows out wide' },
  'reverse-fly': { view: 'front', bent: true, from: { arm: [84, 78] }, to: { arm: [180, 184] }, arrows: [[[20, 70], [10, 54], 4]], under: () => FLOOR, held: endsHeld, over: endsOver },
  'renegade-row': { from: { ...PLANK, hip: [43, 69.800], leg: { to: [6.500, 86], bend: 1 }, back: -23.900, grip: 0, arm: { to: [68, 87], bend: 1 }, arm2: { to: [71, 87], bend: 1 } }, to: { arm: [172, 84] }, arrows: [up(90, 74, 56)], under: () => FLOOR, held: bells },
  'dumbbell-shrug': { view: 'front', from: { shrug: -1, arm: [97, 92] }, to: { shrug: 5 }, arrows: [up(12, 50, 34)], under: () => FLOOR, held: endsHeld, over: endsOver },
  'dumbbell-deadlift': { from: { hip: [25, 63], back: -26, head: -30, nose: 46, leg: { to: [42, 90], bend: -1 }, arm: [95, 95] }, to: STAND(42, { head: -90, arm: [84, 86] }), via: [[0.5, { hip: [27, 57], back: -33, head: -42, nose: 34, arm: [97, 97] }]], arrows: [up(74, 74, 54)], under: () => FLOOR, held: facingBells },
  'arnold-press': { view: 'front', zoom: 0.8, from: { arm: { pts: [[38, 42], [42, 30]] } }, to: { arm: [-100, -86] }, arrows: [up(14, 20, 0)], under: () => FLOOR, held: twoBells, note: 'Palms start facing you and turn to face forward' },
  'front-raise': { from: STAND(40, { arm: [84, 82] }), to: { arm: [2, -2] }, arrows: [[[66, 58], [76, 38], -4]], under: () => FLOOR, held: facingBells },
  'upright-row': { view: 'front', from: { arm: { pts: [[34, 42], [42, 53]] } }, to: { arm: { pts: [[26, 30], [38, 36]] } }, arrows: [up(12, 54, 34)], under: () => FLOOR, held: (j) => dumbbell(j.arm[1].map((q, i) => q - (i ? 0 : 2)), 0) + dumbbell(j.right[1].map((q, i) => q + (i ? 0 : 2)), 0) },
  'half-kneeling-press': { zoom: 0.9, ...press({ hip: [42, 68], back: -90, nose: 0, leg: [88, 176], foot: 170, leg2: { to: [64, 90], bend: -1 }, foot2: 0, arm2: [96, 40] }, 5, 11.5), arrows: [up(68, 36, 18)], under: () => FLOOR, held: facingBells },
  'floor-fly': { view: 'above', mat: true, elbow: [[33, 41], [25, 40]], hand: [[42, 43], [11.5, 37]] },
  'squeeze-press': { ...press(MAT, 11.5, 4), arrows: [up(56, 66, 48)], under: () => FLOOR, held: (j) => ({ near: dumbbell([j.near[1][0] + 2.500, j.near[1][1] - 3.500], 0, C.farHot) + dumbbell(j.near[1], 0) }), note: 'Press the two dumbbells together' },
  'single-arm-floor-press': { ...press({ ...MAT, arm2: [6, 3] }, 8, 4), arrows: [up(56, 66, 48)], under: () => FLOOR, held: facingBells },
  'bridge-floor-press': { ...press({ ...MAT, hip: [54.5, 76.2], back: -199, head: -186, leg: { to: [73, 90], bend: -1 } }, 8, 5), arrows: [up(60, 58, 40)], under: () => FLOOR, held: facingBells },
  'floor-pullover': { zoom: 0.88, from: { ...MAT, hip: [66, 86.5], leg: { to: [88, 90], bend: -1 }, arm: [-82, -96] }, to: { arm: [-162, -176] }, arrows: [[[28, 58], [12, 70], 4]], under: () => FLOOR, held: along },
  'standing-upward-fly': { view: 'front', from: { arm: [100, 96] }, to: { arm: { pts: [[37, 33], [44, 28]] } }, arrows: [[[12, 60], [16, 36], 5]], under: () => FLOOR, held: (j) => dumbbell(j.arm[1], 0) + dumbbell(j.right[1], 0), note: 'Palms facing forward' },
  'bench-fly': { view: 'above', elbow: [[33, 41], [25, 40]], hand: [[42, 43], [11.5, 37]] },
  'bench-pullover': { zoom: 0.88, from: { ...LIE, hip: [66, 64], leg: { to: [84, 90], bend: -1 }, arm: [-82, -96] }, to: { arm: [-170, -184] }, arrows: [[[28, 36], [12, 48], 4]], under: () => FLOOR + bench(26, 74), held: along },
  'bench-triceps-extension': { from: { ...LIE, arm: [-92, -204] }, to: { arm: [-92, -90] }, arrows: [[[10, 40], [20, 28], 3]], under: () => FLOOR + bench(12, 62), held: bells },
  'dumbbell-hip-thrust': { from: { hip: [48, 84], back: -142, head: -120, nose: -35, arm: { to: [47, 75], bend: -1 }, leg: { to: [74, 91], bend: -1 } }, to: { hip: [54, 68], back: -178, head: -165, nose: -75, arm: { to: [53, 60], bend: -1 } }, arrows: [up(66, 54, 38)], under: () => FLOOR + bench(8, 31, 77), held: (j) => { const at = [j.hip[0], j.hip[1] - 9]; return { near: endFar(at) + endNear(at) }; } },
  'seated-lateral-raise': { view: 'front', sit: true, from: { arm: [100, 96], leg: SEATF }, to: { arm: [176, 182] }, arrows: [[[15, 64], [9, 46], 4]], under: STOOL, held: endsHeld, over: endsOver },
  'incline-fly': { view: 'above', slope: true, elbow: [[33, 41], [25, 40]], hand: [[42, 43], [11.5, 37]] },
  'chest-supported-row': { from: { ...PRONE, grip: 0, arm: [90, 90] }, to: { arm: [168, 82] }, arrows: [up(84, 75, 56)], under: PRONEB, held: bells },
  'chest-supported-reverse-fly': { view: 'front', bent: true, from: { arm: [84, 78] }, to: { arm: [180, 184] }, arrows: [[[20, 70], [10, 54], 4]], under: () => FLOOR, middle: () => post('M50 60V94M38 94H62') + `<rect x="43" y="40" width="14" height="34" rx="4" fill="${C.pad}" stroke="${C.edge}" stroke-width="1.2"/>`, held: endsHeld, over: endsOver },
  'incline-y-raise': { from: { ...PRONE, arm: [88, 88] }, to: { arm: [-42, -45] }, arrows: [[[78, 70], [92, 44], 6]], under: PRONEB, held: bells },
  'incline-curl': { from: { hip: [44, 66], back: -128, head: -118, nose: -28, arm: [88, 86], leg: { to: [70, 90], bend: -1 } }, to: { arm: [88, -52] }, arrows: [[[54, 64], [57, 44], -5]], under: () => FLOOR + post('M36 80V94M26 94H46') + post('M36 80L27 62') + pad('M14.500 41L36 69') + pad('M37 74L56 74'), held: facingBells },
  'spider-curl': { from: { ...PRONE, arm: [90, 88] }, to: { arm: [90, -34] }, arrows: [[[80, 76], [84, 54], -5]], under: PRONEB, held: facingBells },
  'seated-shoulder-press': { zoom: 0.92, ...press({ hip: [42, 68], back: -92, nose: 0, leg: { to: [62, 90], bend: -1 } }, 5, 11.5), arrows: [up(66, 36, 18)], under: () => FLOOR + chair(44) + pad('M32 40V72'), held: facingBells },
  'decline-dumbbell-press': { ...press(DEC, 8, 3), arrows: [up(56, 42, 24)], under: DECB, held: facingBells },
  'biceps-curl-machine': { from: { hip: [32, 68], back: -80, head: -84, nose: 6, leg: { to: [54, 90], bend: -1 }, arm: [44, 40] }, to: { arm: [44, -92] }, arrows: [[[68, 50], [60, 32], -5]], under: (j, p, t) => FLOOR + chair(32) + stack(16 * t, 6, 86) + post('M56 94V70') + pad('M44 60L57 69') + line(`M72 94V54L${j.near[0].map(f2).join(' ')}`, 2.600), held: (j) => ({ near: line(`M${j.near[0].map(f2).join(' ')}L${j.near[1].map(f2).join(' ')}`, 2.600) + grab(j.near[1], angle(j.near[0], j.near[1]) + 90, 5) }) },
  'triceps-press-machine': { from: { hip: [36, 68], back: -92, nose: 0, leg: { to: [57, 90], bend: -1 }, arm: [150, 22] }, to: { arm: [88, 70] }, arrows: [up(60, 40, 58)], under: (j, p, t) => FLOOR + stack(16 * t, 6, 86) + chair(38) + pad('M25 42V72') + line(`M74 94V50L${j.near[1].map(f2).join(' ')}`, 2.600), held: (j) => ({ near: grab(j.near[1], 0, 5) }) },
  'hack-squat-machine': { from: { hip: [44, 48], back: -115, head: -108, nose: -20, arm: [80, -100], leg: { to: [63, 83], bend: -1 }, foot: -28 }, to: { hip: [51, 63] }, arrows: [[[78, 28], [87, 47]]], under: () => FLOOR + line('M14 8L52 90') + line('M54 94L88 76', 5) + line('M70 94V86'), held: (j) => { const b = (q, d) => step(q, 155, d).map(f2).join(' '), n = step(j.neck, -115, 1); return { far: plate(step(step(j.neck, 65, 10), 155, 13), 9) + line(`M${b(n, 8.5)}L${b(j.hip, 8.5)}`, 5, C.hot) + line(`M${b(n, 8)}L${step(n, -40, 3).map(f2).join(' ')}`, 4, C.hot) }; } },
  'squat-lunge-machine': { from: STAND(40, { arm: { to: [53, 32], bend: 1 } }), to: { ...SQ, hip: [30, 69], leg: { to: [40, 90], bend: -1 }, arm: { to: [57, 53], bend: 1 } }, arrows: [up(70, 24, 44)], under: () => FLOOR + post('M88 94V60M24 94H94'), held: (j) => { const n = step(j.neck, -60, 6); return { behind: '', near: line(`M88 60L${step(n, 0, 6).map(f2).join(' ')}`, 3, C.frame) + line(`M${step(n, 180, 6).map(f2).join(' ')}L${step(n, 0, 6).map(f2).join(' ')}`, 5, C.hot) }; } },
  'incline-bench-press': { ...press(INC, 6, 7), arrows: [up(62, 38, 20)], under: INCB, held: bar(12) },
  'decline-bench-press': { ...press(DEC, 9, 3), arrows: [up(58, 42, 24)], under: DECB, held: bar(12) },
  'trap-bar-deadlift': { from: { hip: [27, 66], back: -44, head: -50, nose: 28, leg: { to: [42, 90], bend: -1 }, arm: [92, 92] }, to: STAND(42, { head: -90, arm: [88, 88] }), via: [[0.5, { hip: [31, 58], back: -56, head: -62, nose: 18, arm: [92, 92] }]], arrows: [up(74, 74, 54)], under: () => FLOOR, held: (j) => { const [x, y] = j.near[1]; return { near: plate([x, y + 2], 11) + line(`M${f2(x - 8)} ${f2(y)}H${f2(x + 8)}`, 3, C.pad) }; }, note: 'Stand inside the bar, with a handle each side' },
  'dumbbell-bench-press': { ...press(LIE, 7, 5), arrows: [up(56, 44, 26)], under: () => FLOOR + bench(12, 62), held: facingBells },
  'wall-ball': { zoom: 0.84, from: { ...SQ, hip: [30, 70], leg: { to: [42, 90], bend: -1 }, arm: [58, -46] }, via: [[0.55, { hip: [40.500, 52], back: -84, head: -88, nose: 0, arm: [56, -52] }]], to: STAND(42, { head: -90, arm: [-58, -60] }), arrows: [up(76, 40, 16)], under: () => FLOOR + line('M94 94V-14', 5, C.pad), held: (j) => ({ near: `<circle cx="${f2(j.near[1][0] + 5)}" cy="${f2(j.near[1][1] - 3)}" r="8.500" fill="${C.hot}" stroke="${C.edge}" stroke-width="1.2"/>` }) },
  'sled-push': { from: { hip: [22, 60], back: -28, head: -24, nose: 56, arm: { to: [68, 57], bend: 1 }, leg: { to: [26, 90], bend: -1 }, foot: 0, leg2: { to: [4.500, 86], bend: -1 }, foot2: 50 }, via: [[0.5, { hip: [29, 60], arm: { to: [75, 57], bend: 1 }, leg2: { to: [28, 81], bend: -1 }, foot2: 20 }]], to: { hip: [36, 60], arm: { to: [82, 57], bend: 1 }, leg: { to: [27.6, 86], bend: -1 }, foot: 35, leg2: { to: [48, 90], bend: -1 }, foot2: 0 }, arrows: [[[60, 30], [80, 30]]], under: () => FLOOR, held: (j) => { const x = j.near[1][0] + 1; return { near: line(`M${f2(x)} 46V88M${f2(x - 8)} 90H${f2(x + 14)}`, 4, C.hot) + plate([x + 7, 78], 8) }; } },
};
// Seen from above: lying down, head at the top. Arms that point at you look short.
function above(m, t, extra = '') {
  const L = (a, b) => a.map((q, i) => q + (b[i] - q) * t), flip = ([x, y]) => [100 - x, y], el = L(m.elbow[0], m.elbow[1]), ha = L(m.hand[0], m.hand[1]), sh = [38, 35], k = 1 + 0.12 * (1 - t);
  const arm = (g) => part([[taper(g(sh), g(el), 4.200, 3.500), C.skin], [taper(g(el), g(ha), 3.500, 3), C.skin]]), bell = (g) => dumbbell(g(ha), 90).replace('rotate(90)', `rotate(90) scale(${f2(k)})`), leg = (g) => part([[taper(g([41, 90]), g([41, 96]), 3, 2.600), C.shoe], [taper(g([44, 62]), g([36, 77]), 5.500, 4.400), C.skin], [taper(g([36, 77]), g([41, 90]), 4.200, 3), C.skin], [taper(g([44, 62]), g([40, 71]), 5.900, 5.200), C.shorts]]);
  const under = m.mat ? `<rect x="24" y="4" width="52" height="93" rx="4" fill="${C.farShorts}"/>` : `<rect x="38" y="6" width="24" height="${m.slope ? 44 : 62}" rx="4" fill="${C.pad}" stroke="${C.edge}" stroke-width="1.2"/>` + (m.slope ? `<rect x="38" y="52" width="24" height="18" rx="4" fill="${C.pad}" stroke="${C.edge}" stroke-width="1.2"/>` : '');
  return under + leg((q) => q) + leg(flip) + part([['M36 31Q50 27 64 31L60 60H40Z', C.vest], ['M40 56H60L61 64H39Z', C.shorts]]) + part([[taper([50, 28], [50, 22], 3.400, 3.400), C.skin], [ball([50, 17], 7), C.skin]]) + `<path d="M43 17A7 7 0 0 1 57 17Q50 11 43 17Z" fill="${C.shorts}"/>` + arm((q) => q) + arm(flip) + bell((q) => q) + bell(flip) + `<path d="${ball(ha, 2.600)}${ball(flip(ha), 2.600)}" fill="${C.skin}"/>` + extra;
}
for (const id of ['floor-fly', 'bench-fly', 'incline-fly']) Object.assign(MOVES2[id], { arrows: [[[32, 52], [14, 49]]], note: 'Seen from above' + (id === 'incline-fly' ? ', on a sloped bench' : '') });
// On moves seen from the front or above, one arrow is mirrored to make two
for (const [id, m] of Object.entries(MOVES2)) if (m.view && !['russian-twist', 'cross-body-curl', 'pull-up', 'chin-up'].includes(id)) m.arrows = [...m.arrows, ...m.arrows.map(([a, b, bow = 0]) => [[100 - a[0], a[1]], [100 - b[0], b[1]], -bow])];
const drawMove = (id, t, withArrows) => drawPose(MOVES2[id], t, withArrows);
return { drawMove, moveNote: id => MOVES2[id]?.note || '', drawn: id => Object.hasOwn(MOVES2, id) };
})();
