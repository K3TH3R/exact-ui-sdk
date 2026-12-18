import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire, registerHooks } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const [mode, checkout] = process.argv.slice(2);
if (!['--check', '--write'].includes(mode) || !checkout) {
  throw new Error('Usage: node color-math-corpus.mjs --check|--write <local vercel-labs/ui checkout>');
}
const dir = dirname(import.meta.dirname);
const pins = JSON.parse(readFileSync(join(dir, 'compatibility.json'), 'utf8'));
const target = join(dir, 'test/color-math/color-math-corpus.json');
const ts = createRequire(join(dir, 'package.json'))('typescript');
const tree = mkdtempSync(join(tmpdir(), 'color-math-corpus-'));
execFileSync('sh', ['-c', 'git -C "$1" archive "$2" packages/core | tar -x -C "$3"', 'archive', checkout, pins.upstream, tree]);

registerHooks({
  resolve(specifier, context, nextResolve) {
    try {
      return nextResolve(specifier, context);
    } catch (error) {
      if (!context.parentURL?.startsWith('file:') || !specifier.startsWith('.')) throw error;
      const base = fileURLToPath(new URL(specifier, context.parentURL));
      for (const candidate of [`${base}.ts`, join(base, 'index.ts')]) {
        if (existsSync(candidate)) return { url: pathToFileURL(candidate).href, shortCircuit: true };
      }
      throw error;
    }
  },
  load(url, context, nextLoad) {
    if (!url.endsWith('.ts')) return nextLoad(url, context);
    const source = ts.transpileModule(readFileSync(fileURLToPath(url), 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, verbatimModuleSyntax: false } }).outputText;
    return { format: 'module', source, shortCircuit: true };
  },
});

const { parseColor, formatColor, convertColor, isInGamut, toGamut, colorDistance, contrastRatio, mixColor } = await import(pathToFileURL(join(tree, 'packages/core/src/foundation/color/index.ts')).href);

const generator = (start) => { let state = start >>> 0; return () => { state = (state + 0x6d2b79f5) >>> 0; let x = Math.imul(state ^ (state >>> 15), 1 | state); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; };
const random = generator(20261128);
const pick = (items) => items[Math.floor(random() * items.length)];
const whole = (low, high) => low + Math.floor(random() * (high - low + 1));
const chance = (p) => random() < p;
const dec = (low, high, places) => Number((low + random() * (high - low)).toFixed(places));
const spread = (low, high) => Math.exp(Math.log(low) + random() * (Math.log(high) - Math.log(low)));
const coord = (n) => (n === null ? 'none' : String(n));
const shown = (c) => `${c.space}|${c.coords.map(coord).join(',')}|${c.alpha}`;

const rows = [];
const seen = new Set();
const counts = {};
const add = (kind, inputs, answer) => {
  const row = [[kind, ...inputs.map(String)].join('\u001f'), answer];
  if (seen.has(row[0])) return false;
  seen.add(row[0]);
  rows.push(row);
  counts[kind] = (counts[kind] ?? 0) + 1;
  return true;
};

const toLinear = (value) => { const size = Math.abs(value); return size <= 0.04045 ? value / 12.92 : Math.sign(value) * ((size + 0.055) / 1.055) ** 2.4; };
const fromLinear = (value) => { const size = Math.abs(value); return size > 0.0031308 ? Math.sign(value) * (1.055 * size ** (1 / 2.4) - 0.055) : 12.92 * value; };
const sign = () => (chance(0.5) ? 1 : -1);
const prims = {
  cbrt: [() => [pick([spread(1e-20, 1e4), random() * 2, spread(1e-6, 1)]) * sign()], (x) => Math.cbrt(x)],
  sqrt: [() => [pick([spread(1e-36, 1e4), random() * 2, spread(1e-12, 1)])], (x) => Math.sqrt(x)],
  atan2: [() => [sign() * spread(1e-7, 2), sign() * spread(1e-7, 2)], (y, x) => Math.atan2(y, x)],
  'to-linear': [() => [pick([dec(-1.5, 1.5, 6), random() * 1.2 - 0.1, sign() * spread(0.04, 20)])], toLinear],
  'from-linear': [() => [pick([dec(-1.5, 1.5, 6), random() * 1.2 - 0.1, sign() * spread(0.0032, 1e6)])], fromLinear],
};
for (const [name, [inputs, answer]] of Object.entries(prims)) {
  for (let made = 0; made < 400;) {
    const xs = inputs();
    if (add('math', [name, ...xs], String(answer(...xs)))) made += 1;
  }
}

const spaces = ['srgb', 'srgb-linear', 'display-p3', 'hsl', 'hsv', 'hwb', 'lab', 'lch', 'oklab', 'oklch', 'xyz-d65', 'xyz-d50'];
const formats = ['hex', 'srgb', 'srgb-linear', 'display-p3', 'hsl', 'hwb', 'lab', 'lch', 'oklab', 'oklch', 'xyz-d65', 'xyz-d50'];
const num = (low, high) => pick([dec(low, high, 4), dec(low, high, 2), whole(Math.ceil(low), Math.floor(high)), dec(low - (high - low) * 0.1, high + (high - low) * 0.1, 3)]);
const hueOf = () => (chance(0.1) ? null : pick([dec(0, 360, 3), whole(0, 360), dec(-30, 400, 2)]));
const colorOf = (space) => {
  const alpha = pick([1, 1, 1, dec(0, 1, 3), 0]);
  const maybe = (v) => (chance(0.04) ? null : v);
  if (space === 'srgb' || space === 'srgb-linear' || space === 'display-p3') return { space, coords: [maybe(num(0, 1)), maybe(num(0, 1)), maybe(num(0, 1))], alpha };
  if (space === 'hsl' || space === 'hsv' || space === 'hwb') return { space, coords: [hueOf(), maybe(num(0, 100)), maybe(num(0, 100))], alpha };
  if (space === 'lab') return { space, coords: [maybe(num(0, 100)), maybe(num(-110, 110)), maybe(num(-110, 110))], alpha };
  if (space === 'lch') return { space, coords: [maybe(num(0, 100)), maybe(num(0, 140)), hueOf()], alpha };
  if (space === 'oklab') return { space, coords: [maybe(num(0, 1)), maybe(num(-0.35, 0.35)), maybe(num(-0.35, 0.35))], alpha };
  if (space === 'oklch') return { space, coords: [maybe(num(0, 1)), maybe(num(0, 0.4)), hueOf()], alpha };
  return { space, coords: [maybe(num(0, 1)), maybe(num(0, 1.1)), maybe(num(0, 1.2))], alpha };
};
const colorText = (c) => [c.space, ...c.coords.map(coord), c.alpha];

const sp = () => pick([' ', ' ', ' ', '  ', '\t', '　']);
const pct = () => pick([`${whole(0, 100)}%`, `${dec(-10, 120, 2)}%`]);
const n = (low, high) => pick([String(num(low, high)), pct(), 'none', '+.5', '1e1', '-0', '.25']);
const angle = () => pick([String(whole(0, 360)), String(dec(-720, 720, 2)), `${whole(0, 400)}deg`, `${dec(0, 7, 3)}rad`, `${whole(0, 400)}grad`, `${dec(-2, 2, 3)}turn`, 'none', `${whole(0, 100)}%`]);
const alphaText = () => (chance(0.35) ? ` / ${pick([String(dec(0, 1, 2)), `${whole(0, 100)}%`, 'none', '1.5', '-0.2'])}` : '');
const wideText = () => {
  const kind = pick(['lab', 'lch', 'oklab', 'oklch', 'oklch', 'color', 'color', 'rgb', 'hsl', 'hwb', 'hex', 'named', 'legacy', 'junk']);
  const name = (base) => (chance(0.1) ? base.toUpperCase() : base);
  if (kind === 'lab') return `${name('lab')}(${[n(0, 100), n(-125, 125), n(-125, 125)].join(sp())}${alphaText()})`;
  if (kind === 'lch') return `${name('lch')}(${[n(0, 100), n(0, 150), angle()].join(sp())}${alphaText()})`;
  if (kind === 'oklab') return `oklab(${[n(0, 1), n(-0.4, 0.4), n(-0.4, 0.4)].join(sp())}${alphaText()})`;
  if (kind === 'oklch') return `oklch(${[n(0, 1), n(0, 0.4), angle()].join(sp())}${alphaText()})`;
  if (kind === 'color') return `color(${pick(['srgb', 'srgb-linear', 'display-p3', 'xyz', 'xyz-d65', 'xyz-d50', 'rec2020', 'a98-rgb'])} ${[n(0, 1), n(0, 1), n(0, 1)].join(sp())}${alphaText()})`;
  if (kind === 'rgb') return `${pick(['rgb', 'rgba'])}(${[n(0, 255), n(0, 255), n(0, 255)].join(sp())}${alphaText()})`;
  if (kind === 'hsl') return `${pick(['hsl', 'hsla'])}(${[angle(), pct(), pct()].join(sp())}${alphaText()})`;
  if (kind === 'hwb') return `hwb(${[angle(), pct(), pct()].join(' ')}${alphaText()})`;
  if (kind === 'hex') return `#${Array.from({ length: pick([3, 4, 6, 8, 5]) }, () => pick('0123456789abcdefABCDEF'.split(''))).join('')}`;
  if (kind === 'named') return pick(['red', 'RebeccaPurple', 'transparent', 'teal', 'notacolor', 'currentcolor', 'constructor']);
  if (kind === 'legacy') return `${pick(['rgb', 'rgba', 'hsl', 'lab', 'oklch'])}(${['10', '20%', '30%'].join(', ')}${chance(0.4) ? ', 0.5' : ''})`;
  return pick(['lab(50 1deg 0)', 'oklch(0.5 0.1 1 / 1 / 1)', 'color(srgb 1 0)', 'color(display-p3 1 0 0 0)', 'oklch(70% 50% 2rad)', 'lab(50% 50% -50%)', 'color(xyz 0.5 0.5 0.5)', 'oklch(1.5 -0.1 0)', 'lab(50 20)', 'color()', 'lch(50 30 30deg / 50%)', 'oklab(0.5 0.1 0.1 /)']);
};

const parsed = (text) => parseColor(text);
for (const text of ['#f00', '#ff000080', '#F0F8', '#12', 'RebeccaPurple', 'transparent', 'currentcolor', 'constructor', 'rgb(255 0 0 / 50%)', 'rgba(255, 0, 0, 0.5)', 'rgb(100% 50% 0%)', 'hsl(120deg 50% 25%)', 'hsla(0.5turn, 50%, 25%, 1)', 'hwb(200 10% 20%)', 'lab(50% 50% -50%)', 'oklch(70% 50% 2rad)', 'color(display-p3 1 0 0)', 'color(xyz 0.5 0.5 0.5)', 'oklch(0.7 0.1 none)', 'rgb(none, 0, 0)', 'rgb(300 -20 0 / 2)', 'oklch(1.5 -0.1 0)', 'color(display-p3 1.2 0 0)', '', 'red blue', 'rgb(1 2)', 'hsl(10% 50% 50%)', 'lab(50 1deg 0)', 'oklch(0.5 0.1 1 / 1 / 1)']) {
  const c = parsed(text);
  add('parse', [text], c ? shown(c) : 'none');
}
const red = parsed('red');
for (const space of ['oklab', 'oklch', 'lab', 'lch', 'display-p3', 'xyz-d65', 'srgb']) add('convert', [...colorText(red), space], shown(convertColor(red, space)));
for (const space of ['hsl', 'hsv', 'hwb']) add('convert', [...colorText(parsed('#7654cd')), space], shown(convertColor(parsed('#7654cd'), space)));
for (const [text, space] of [['white', 'oklch'], ['#808080', 'hsl'], ['black', 'lch'], ['oklch(0.7 none 120)', 'srgb'], ['oklch(0.7 0 0)', 'srgb'], ['rgb(255 0 0 / 0.5)', 'srgb'], ['rgb(255 0 0 / 0.5)', 'oklch']]) add('convert', [...colorText(parsed(text)), space], shown(convertColor(parsed(text), space)));
for (const via of ['srgb-linear', 'display-p3', 'hsl', 'hsv', 'hwb', 'lab', 'lch', 'oklab', 'oklch', 'xyz-d50']) add('trip', [...colorText(parsed('#7654cd')), via, 'srgb'], shown(convertColor(convertColor(parsed('#7654cd'), via), 'srgb')));
add('trip', [...colorText({ space: 'srgb', coords: [1.2, 1.1, 1], alpha: 1 }), 'hsl', 'srgb'], shown(convertColor(convertColor({ space: 'srgb', coords: [1.2, 1.1, 1], alpha: 1 }, 'hsl'), 'srgb')));
for (const format of ['', 'hex', 'hsl', 'oklch', 'lab', 'display-p3']) add('format', [...colorText(red), format], formatColor(red, format === '' ? undefined : format));
for (const [text, format] of [['rgb(255 0 0 / 0.5)', ''], ['rgb(0 0 0 / 0.5)', 'hex'], ['oklch(0.5 0 none)', ''], ['white', 'oklch'], ['color(display-p3 1 0 0)', 'hex']]) add('format', [...colorText(parsed(text)), format], formatColor(parsed(text), format === '' ? undefined : format));
add('precision', [...colorText(red), 'oklch', 3], formatColor(red, 'oklch', { precision: 3 }));
add('shown', [...colorText(parsed('hwb(256.8595 32.9412% 19.6078%)')), 'convert', 'srgb', 'hex'], formatColor(convertColor(parsed('hwb(256.8595 32.9412% 19.6078%)'), 'srgb'), 'hex'));
add('shown', [...colorText(parsed('hsl(120 50% 50%)')), 'convert', 'hsv', ''], formatColor(convertColor(parsed('hsl(120 50% 50%)'), 'hsv')));
for (const [text, gamut] of [['red', 'srgb'], ['color(display-p3 1 0 0)', 'srgb'], ['color(display-p3 1 0 0)', 'p3'], ['oklch(0.7 0.4 150)', 'p3'], ['oklch(0.7 0.4 150)', 'srgb'], ['oklch(1.2 0.2 30)', 'srgb'], ['lab(0 40 40)', 'srgb']]) add('gamut', [...colorText(parsed(text)), gamut], `${isInGamut(parsed(text), gamut) ? 1 : 0}|${shown(toGamut(parsed(text), gamut))}`);
for (const text of ['oklch(1.2 0.2 30)', 'lab(0 40 40)']) add('shown', [...colorText(parsed(text)), 'gamut', 'srgb', 'hex'], formatColor(toGamut(parsed(text), 'srgb'), 'hex'));
for (const [a, b] of [['black', 'white'], ['white', 'black'], ['#777', '#fff'], ['red', 'red']]) add('contrast', [...colorText(parsed(a)), ...colorText(parsed(b))], String(contrastRatio(parsed(a), parsed(b))));
for (const [a, b] of [['red', 'red'], ['red', '#fe0000'], ['black', 'white']]) add('distance', [...colorText(parsed(a)), ...colorText(parsed(b))], String(colorDistance(parsed(a), parsed(b))));
for (const [a, b, amount, space, hue] of [['white', 'black', 0.5, '', ''], ['hsl(350 100% 50%)', 'hsl(30 100% 50%)', 0.5, 'hsl', ''], ['hsl(350 100% 50%)', 'hsl(30 100% 50%)', 0.5, 'hsl', 'longer'], ['hsl(30 100% 50%)', 'hsl(350 100% 50%)', 0.5, 'hsl', 'increasing'], ['hsl(30 100% 50%)', 'hsl(350 100% 50%)', 0.5, 'hsl', 'decreasing'], ['rgb(255 0 0 / 0)', 'rgb(0 0 255)', 0.5, 'srgb', ''], ['oklch(0.6 0 none)', 'oklch(0.8 0.2 120)', 0.5, 'oklch', '']]) add('mix', [...colorText(parsed(a)), ...colorText(parsed(b)), amount, space, hue], shown(mixColor(parsed(a), parsed(b), amount, { space: space === '' ? undefined : space, hue: hue === '' ? undefined : hue })));
add('mixed', [...colorText(red), ...colorText(parsed('blue')), 0.25, 'srgb', '', ''], formatColor(mixColor(red, parsed('blue'), 0.25, { space: 'srgb' })));
for (let k = 0; counts.parse === undefined || counts.parse < 1500; k += 1) {
  const text = wideText();
  const c = parseColor(text);
  add('parse', [text], c ? shown(c) : 'none');
}
const chroma = (c) => convertColor(c, 'oklch').coords[1] ?? 0;
for (let k = 0; counts.format === undefined || counts.format < 1200; k += 1) {
  const c = colorOf(pick(spaces));
  const format = pick(['', ...formats]);
  add('format', [...colorText(c), format], formatColor(c, format === '' ? undefined : format));
}
for (let k = 0; counts.precision === undefined || counts.precision < 300; k += 1) {
  const c = colorOf(pick(spaces));
  const format = pick(formats);
  const precision = whole(0, 8);
  add('precision', [...colorText(c), format, precision], formatColor(c, format, { precision }));
}
for (let k = 0; counts.trip === undefined || counts.trip < 300; k += 1) {
  const c = colorOf(pick(spaces));
  const via = pick(spaces);
  const to = pick(spaces);
  add('trip', [...colorText(c), via, to], shown(convertColor(convertColor(c, via), to)));
}
for (let k = 0; counts.shown === undefined || counts.shown < 300; k += 1) {
  const c = colorOf(pick(spaces));
  const step = pick(['convert', 'gamut']);
  const arg = step === 'convert' ? pick(spaces) : pick(['srgb', 'p3']);
  const format = pick(['', ...formats]);
  if (step === 'gamut' && chroma(c) > 3.2767) continue;
  add('shown', [...colorText(c), step, arg, format], formatColor(step === 'convert' ? convertColor(c, arg) : toGamut(c, arg), format === '' ? undefined : format));
}
for (let k = 0; counts.mixed === undefined || counts.mixed < 200; k += 1) {
  const a = colorOf(pick(spaces));
  const b = colorOf(pick(spaces));
  const space = pick(['', 'oklab', 'oklch', 'srgb', 'hsl', 'lch']);
  const hue = pick(['', 'shorter', 'longer']);
  const amount = pick([0.5, dec(0, 1, 2)]);
  const format = pick(['', 'hex', 'srgb', 'oklch']);
  add('mixed', [...colorText(a), ...colorText(b), amount, space, hue, format], formatColor(mixColor(a, b, amount, { space: space === '' ? undefined : space, hue: hue === '' ? undefined : hue }), format === '' ? undefined : format));
}
for (let k = 0; counts.convert === undefined || counts.convert < 1500; k += 1) {
  const c = colorOf(pick(spaces));
  const to = pick(spaces);
  add('convert', [...colorText(c), to], shown(convertColor(c, to)));
}
for (let k = 0; counts.gamut === undefined || counts.gamut < 800; k += 1) {
  const c = chance(0.5) ? colorOf(pick(spaces)) : { space: 'oklch', coords: [dec(-0.05, 1.05, 4), dec(0, 0.5, 4), dec(0, 360, 2)], alpha: pick([1, 0.5]) };
  const gamut = pick(['srgb', 'p3']);
  if (chroma(c) > 3.2767) continue;
  add('gamut', [...colorText(c), gamut], `${isInGamut(c, gamut) ? 1 : 0}|${shown(toGamut(c, gamut))}`);
}
for (let k = 0; k < 200; k += 1) {
  const c = { space: 'oklch', coords: [dec(0.001, 0.999, 6), 3.2767, dec(0, 360, 3)], alpha: 1 };
  const gamut = k % 2 ? 'srgb' : 'p3';
  add('gamut', [...colorText(c), gamut], `${isInGamut(c, gamut) ? 1 : 0}|${shown(toGamut(c, gamut))}`);
}
const padded = (open, close, length, fill = '0') => `${open}${fill.repeat(length - open.length - close.length)}${close}`;
for (const text of [`rgb(${'1'.repeat(12000)}x 0 0)`, `rgb(${'1'.repeat(14000)}x 0 0)`, `oklch(0.5 0.1 ${'1'.repeat(30000)}x)`, `rgb(${'1'.repeat(50000)}x 0 0)`, padded('rgb(', '1 0 0)', 1000), padded('oklch(0.5', '0.1 120)', 1000, ' ')]) {
  const c = parseColor(text);
  add('parse', [text], c ? shown(c) : 'none');
}
for (let k = 0; counts.distance === undefined || counts.distance < 300; k += 1) {
  const a = colorOf(pick(spaces));
  const b = chance(0.3) ? convertColor(a, pick(spaces)) : colorOf(pick(spaces));
  add('distance', [...colorText(a), ...colorText(b)], String(colorDistance(a, b)));
}
for (let k = 0; counts.contrast === undefined || counts.contrast < 300; k += 1) {
  const a = colorOf(pick(spaces));
  const b = colorOf(pick(spaces));
  add('contrast', [...colorText(a), ...colorText(b)], String(contrastRatio(a, b)));
}
for (let k = 0; counts.mix === undefined || counts.mix < 600; k += 1) {
  const a = colorOf(pick(spaces));
  const b = colorOf(pick(spaces));
  const space = pick(['', 'oklab', 'oklch', 'srgb', 'hsl', 'hwb', 'lch', 'lab', 'display-p3', 'xyz-d65']);
  const hue = pick(['', 'shorter', 'longer', 'increasing', 'decreasing']);
  const amount = pick([0.5, dec(-0.2, 1.2, 3), 0, 1]);
  add('mix', [...colorText(a), ...colorText(b), amount, space, hue], shown(mixColor(a, b, amount, { space: space === '' ? undefined : space, hue: hue === '' ? undefined : hue })));
}
rmSync(tree, { recursive: true, force: true });

if (new Set(rows.map((row) => row[0])).size !== rows.length) throw new Error('the corpus repeats a case');
const text = JSON.stringify({ upstream: pins.upstream, columns: ['inputs', 'answer'], cases: rows }, null, 1) + '\n';
if (mode === '--write') writeFileSync(target, text);
else if (readFileSync(target, 'utf8') !== text) throw new Error(`${target} differs from upstream. Run color-math:update with the checkout to regenerate it.`);
console.log(`${rows.length} distinct cases answered by upstream's colour functions and Math: ${Object.entries(counts).map(([kind, count]) => `${count} ${kind}`).join(', ')}`);
