'use strict';
// Colour themes. To add one, copy a block, give it a new key and name, and change the colours: Settings lists every theme here,
// and tests/themes.spec.js checks that each has every colour and that its text can be read. The first is the one the app starts with.
// A theme can also change the greys at the top of style.css (bg, deep, fill, pic, choice, line, ink, soft) by naming them here.
const THEMES = {
  orange: {
    name: 'Orange',
    main: '#ff6a13', // buttons and anything picked
    'on-main': '#0f0d0c', // text on those
    hot: '#ff6a13', // equipment in the pictures, lines, icons and headings
    bar: '#ff6a13', // bars that fill up: a colour, or a gradient
    bright: '#ff8a42', // small coloured text
    pale: '#ffd2b8', // confetti
    warn: '#5a2408', // behind warnings
    level1: '#94491f', level2: '#d95f1a', level3: '#ffa56f', // muscle map, a little to a lot
    face: '#ff8d47', grip: '#c24c08', hub: '#a8430a', trail: '#ffc49a', // weights in the pictures: the front, handles, the middle, cables and arrows
  },
  purple: {
    name: 'Purple and pink',
    main: '#b06cff',
    'on-main': '#120a1c',
    hot: '#ff5cad',
    bar: 'linear-gradient(90deg,#a55bff,#ff5cad)',
    bright: '#ff8cc6',
    pale: '#f3d1ff',
    warn: '#47206b',
    level1: '#6a3f9c', level2: '#c04fd6', level3: '#ffa3d4',
    face: '#ff86c3', grip: '#b32a78', hub: '#8c1f60', trail: '#dcb8ff',
  },
  pink: {
    name: 'Pink and purple',
    main: '#ff5cad',
    'on-main': '#1c0a13',
    hot: '#b06cff',
    bar: 'linear-gradient(90deg,#ff5cad,#a55bff)',
    bright: '#cfa3ff',
    pale: '#ffd1e8',
    warn: '#6b1f49',
    level1: '#94356b', level2: '#e052a8', level3: '#cfa8ff',
    face: '#c792ff', grip: '#7434bd', hub: '#592593', trail: '#ffb8dc',
  },
};
const themeOf = k => Object.hasOwn(THEMES, k || '') ? k : Object.keys(THEMES)[0];
let themeOn = '';
// Every colour is a CSS variable, so what is already drawn changes too.
function useTheme(k) {
  k = themeOf(k); if (k === themeOn) return;
  const css = document.documentElement.style; for (const n in THEMES[themeOn]) css.removeProperty('--' + n);
  for (const [n, c] of Object.entries(THEMES[k])) if (n !== 'name') css.setProperty('--' + n, c);
  themeOn = k; document.documentElement.dataset.theme = k;
}
