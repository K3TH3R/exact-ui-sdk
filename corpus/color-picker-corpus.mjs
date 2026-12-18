import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire, registerHooks } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const [mode, checkout] = process.argv.slice(2);
if (!['--check', '--write'].includes(mode) || !checkout) {
  throw new Error('Usage: node color-picker-corpus.mjs --check|--write <local vercel-labs/ui checkout>');
}
const dir = dirname(import.meta.dirname);
const pins = JSON.parse(readFileSync(join(dir, 'compatibility.json'), 'utf8'));
const target = join(dir, 'test/color-picker/color-picker-corpus.json');
const ts = createRequire(join(dir, 'package.json'))('typescript');
const tree = mkdtempSync(join(tmpdir(), 'color-picker-corpus-'));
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

class Stub {
  constructor(rtl = false) { this.rtl = rtl; this.listeners = {}; this.ownerDocument = doc; }
  getBoundingClientRect() { return { left: 0, top: 0, width: 200, height: 100, right: 200, bottom: 100 }; }
  querySelector() { return null; }
  setPointerCapture() {}
  hasPointerCapture() { return false; }
  releasePointerCapture() {}
  addEventListener() {}
  removeEventListener() {}
}
const listeners = {};
const doc = {
  defaultView: { requestAnimationFrame: (f) => { frames.push(f); return frames.length; }, cancelAnimationFrame: () => {}, setTimeout: () => 0, clearTimeout: () => {}, addEventListener() {}, removeEventListener() {} },
  addEventListener: (type, f) => { (listeners[type] ??= []).push(f); },
  removeEventListener: (type, f) => { listeners[type] = (listeners[type] ?? []).filter((g) => g !== f); },
  pointerLockElement: null,
};
const frames = [];
globalThis.window = { addEventListener() {}, removeEventListener() {} };
globalThis.document = doc;
globalThis.Element = Stub;
globalThis.HTMLElement = Stub;
globalThis.getComputedStyle = (el) => ({ direction: el.rtl ? 'rtl' : 'ltr' });

const src = (path) => pathToFileURL(join(tree, 'packages/core/src', path)).href;
const { parseColor } = await import(src('foundation/color/parse.ts'));
const { formatColor } = await import(src('foundation/color/format.ts'));
const { convertColor } = await import(src('foundation/color/convert.ts'));
const { isInGamut } = await import(src('foundation/color/gamut.ts'));
const C = await import(src('components/color-picker/color-picker-channels.ts'));
const { colorPicker } = await import(src('components/color-picker/color-picker.ts'));
const { attrs } = await import(src('foundation/kernel/part.ts'));

const generator = (start) => { let state = start >>> 0; return () => { state = (state + 0x6d2b79f5) >>> 0; let x = Math.imul(state ^ (state >>> 15), 1 | state); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; };
const random = generator(20261127);
const pick = (items) => items[Math.floor(random() * items.length)];
const whole = (low, high) => low + Math.floor(random() * (high - low + 1));
const chance = (p) => random() < p;
const dec = (low, high, places) => Number((low + random() * (high - low)).toFixed(places));
const bit = (b) => (b ? '1' : '0');
const coord = (n) => (n === null ? 'none' : String(n));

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

const spaces = ['hsv', 'hsl', 'srgb'];
const formats = ['hex', 'srgb', 'hsl', 'hwb'];
const named = ['red', 'rebeccapurple', 'White', 'BLACK', 'transparent', 'cornflowerblue', 'gray', 'grey', 'teal', 'tomato', 'lightgoldenrodyellow', 'navy', 'gold', 'notacolor', 'reds', 'blue2'];
const hexDigit = () => pick('0123456789abcdefABCDEF'.split(''));
const spacesBetween = () => pick([' ', ' ', ' ', '  ', '\t', '  ', '　']);
const num = () => pick([String(whole(0, 255)), String(dec(0, 255, 2)), String(dec(-20, 300, 1)), `${whole(0, 100)}%`, `${dec(0, 100, 3)}%`, '.5', '1.', '+12', '1e2', '-0', String(whole(0, 1))]);
const pct = () => pick([`${whole(0, 100)}%`, `${dec(0, 100, 2)}%`, String(whole(0, 100)), `${dec(-10, 120, 1)}%`, '0%', '100%']);
const hue = () => pick([String(whole(0, 360)), String(dec(-720, 720, 2)), `${whole(0, 400)}deg`, `${dec(0, 7, 3)}rad`, `${whole(0, 400)}grad`, `${dec(-2, 2, 3)}turn`, 'none', `${whole(0, 100)}%`]);
const alphaText = () => pick([String(dec(0, 1, 2)), `${whole(0, 100)}%`, '0', '1', '0.5', 'none', '1.5', '-0.2']);
const colorText = () => {
  const kind = pick(['hex', 'hex', 'named', 'rgb', 'rgb', 'rgba', 'hsl', 'hsl', 'hsla', 'hwb', 'color', 'legacyRgb', 'legacyHsl', 'junk']);
  if (kind === 'hex') return `#${Array.from({ length: pick([3, 4, 6, 8, 6, 6, 5, 7, 9]) }, hexDigit).join('')}`;
  if (kind === 'named') return pick(named);
  const alpha = chance(0.35) ? ` / ${alphaText()}` : '';
  if (kind === 'rgb' || kind === 'rgba') return `${kind}(${[num(), num(), num()].join(spacesBetween())}${alpha})`;
  if (kind === 'hsl' || kind === 'hsla') return `${kind}(${[hue(), pct(), pct()].join(spacesBetween())}${alpha})`;
  if (kind === 'hwb') return `hwb(${[hue(), pct(), pct()].join(' ')}${alpha})`;
  if (kind === 'color') return `color(${pick(['srgb', 'srgb', 'display-p3', 'srgb-linear'])} ${[String(dec(0, 1, 3)), String(dec(0, 1, 2)), pick(['0', '1', '50%', '0.25'])].join(' ')}${alpha})`;
  if (kind === 'legacyRgb') return `${pick(['rgb', 'rgba'])}(${[num(), num(), num()].join(pick([',', ', ', ' , ']))}${chance(0.4) ? `, ${alphaText()}` : ''})`;
  if (kind === 'legacyHsl') return `${pick(['hsl', 'hsla'])}(${[hue(), pct(), pct()].join(', ')}${chance(0.4) ? `, ${alphaText()}` : ''})`;
  return pick(['rgb(1 2)', 'rgb(1 2 3 4)', 'rgb(1 2 3 / 0.5 / 1)', 'hsl(1, 2%)', 'hwb(10, 20%, 30%)', 'lab(50 20 30)', 'oklch(0.7 0.1 150)', 'rgb(1px 2 3)', 'rgb(1 2 3', '#ggg', '', ' ', 'rgb(1 2 3)', 'rgb (1 2 3)', 'RGB(10 20 30)', 'hsl(120deg 50% 50%)', '  #FFF  ', 'color(srgb 1 0)', 'rgb(1 2 3 /)', 'rgb(none 0 0)', 'hsl(none 0% 50%)', 'rgba(1, 2, 3, none)', 'rgb(10, 20, 30, 0.5, 1)']);
};
const supported = (text) => {
  const parsed = parseColor(text);
  if (!parsed) return true;
  if (!['srgb', 'hsl', 'hwb'].includes(parsed.space)) return false;
  if (parsed.coords[1] === null || parsed.coords[2] === null) return false;
  return isInGamut(parsed, 'srgb');
};

for (let k = 0; rows.length < 1500 && k < 20000; k += 1) {
  const text = colorText();
  if (!supported(text)) continue;
  const space = pick(spaces);
  const format = pick(formats);
  const c = C.colorIn(text, space);
  add('parse', [text, space, format], c ? `${formatColor(C.shown(c, 'srgb'), format)}|${c.space}|${c.coords.map(coord).join(',')}|${c.alpha}` : 'none');
}
for (const text of [`rgb(${'1'.repeat(12000)}x 0 0)`, `rgb(${'0'.repeat(990)}1 0 0)`]) {
  const c = C.colorIn(text, 'hsv');
  add('parse', [text, 'hsv', 'hex'], c ? `${formatColor(C.shown(c, 'srgb'), 'hex')}|${c.space}|${c.coords.map(coord).join(',')}|${c.alpha}` : 'none');
}

const colorOf = (space) => {
  if (space === 'srgb') return { space, coords: [dec(-0.2, 1.2, 4), dec(0, 1, 5), pick([0, 1, dec(0, 1, 3)])], alpha: pick([1, 1, dec(0, 1, 3), 0]) };
  const first = chance(0.15) ? null : pick([dec(0, 360, 3), whole(0, 360), dec(-30, 400, 2)]);
  return { space, coords: [first, pick([dec(0, 100, 4), whole(0, 100), dec(-5, 105, 2)]), pick([dec(0, 100, 4), whole(0, 100), 0, 100])], alpha: pick([1, 1, dec(0, 1, 4), 0]) };
};
for (let k = 0; k < 600; k += 1) {
  const c = colorOf(pick(['hsv', 'hsl', 'srgb', 'hwb']));
  const format = pick(formats);
  add('format', [c.space, ...c.coords.map(coord), c.alpha, format], formatColor(c, format));
}
for (let k = 0; k < 400; k += 1) {
  const c = colorOf(pick(['hsv', 'hsl', 'srgb', 'hwb']));
  const to = pick(['hsv', 'hsl', 'srgb', 'hwb']);
  const out = convertColor(c, to);
  add('convert', [c.space, ...c.coords.map(coord), c.alpha, to], `${out.coords.map(coord).join(',')}|${out.alpha}`);
}

const key = (name, shiftKey, rtl) => ({ key: name, shiftKey, altKey: false, ctrlKey: false, metaKey: false, defaultPrevented: false, target: new Stub(rtl), preventDefault() { this.defaultPrevented = true; } });
const channelsOf = { hsv: ['hue', 'saturation', 'brightness', 'alpha'], hsl: ['hue', 'saturation', 'lightness', 'alpha'], srgb: ['red', 'green', 'blue', 'alpha'] };
const keys = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'Home', 'End', 'Tab', 'a'];
const startText = () => pick([colorText(), colorText(), pick(['#3b82f6', '#808080', '#000000', '#ffffff', 'hsl(200 50% 50%)', 'rgb(10 20 30)', '#bf8040', 'hsl(0 100% 50% / 0.5)', '#ff000080'])]);
const make = (space, format, text, log) => colorPicker({ id: 'c', space, format: format === '' ? undefined : format, defaultValue: text, onValueChange: (value, d) => log.push(`change:${value}:${d.reason}`), onValueCommit: (value, d) => log.push(`commit:${value}:${d.reason}`) });
const reading = (p, part) => {
  if (part.kind === 'area') {
    const a = attrs(p.part('area-thumb', { x: part.x || undefined, y: part.y || undefined }));
    return `${a['aria-valuenow']}|${a['aria-valuetext']}`;
  }
  const a = attrs(p.part('slider-thumb', { channel: part.channel || undefined }));
  return `${a['aria-valuenow']}|${a['aria-valuetext']}`;
};
const partOf = (space) => (chance(0.4) ? { kind: 'area', x: chance(0.75) ? '' : pick(channelsOf[space]), y: chance(0.75) ? '' : pick(channelsOf[space]) } : { kind: 'slider', channel: chance(0.1) ? pick(['chroma', 'bogus', '']) : pick(channelsOf[space]) });
const partText = (part) => (part.kind === 'area' ? `area/${part.x}/${part.y}` : `slider/${part.channel}/`);
const opOf = (space) => {
  const kind = pick(['key', 'key', 'key', 'choose', 'text', 'channel', 'sync']);
  if (kind === 'key') return { kind, part: partOf(space), key: pick(keys), shift: chance(0.3), rtl: chance(0.2) };
  if (kind === 'choose') return { kind, text: startText() };
  if (kind === 'text') return { kind, text: chance(0.8) ? startText() : pick(['not a color', '', 'rgb(']) };
  if (kind === 'channel') return { kind, channel: pick(channelsOf[space]), value: pick([whole(0, 300), dec(-10, 400, 2), 0, 50]) };
  return { kind, text: startText() };
};
const opText = (op) => op.kind === 'key' ? `key/${partText(op.part)}/${op.key}/${bit(op.shift)}/${bit(op.rtl)}` : op.kind === 'channel' ? `channel/${op.channel}/${op.value}` : `${op.kind}/${op.text}`;
const apply = (state, op) => {
  const p = state.picker;
  const x = (part) => (part.x === '' ? undefined : part.x);
  const y = (part) => (part.y === '' ? undefined : part.y);
  if (op.kind === 'key') {
    if (op.part.kind === 'area') p.api.internal.areaKeydown(key(op.key, op.shift, op.rtl), x(op.part), y(op.part));
    else p.api.internal.sliderKeydown(key(op.key, op.shift, op.rtl), op.part.channel === '' ? undefined : op.part.channel);
  } else if (op.kind === 'choose') p.api.internal.choose(op.text, { reason: 'item-press' });
  else if (op.kind === 'text') { p.api.internal.setText(op.text); p.api.internal.commitText(); }
  else if (op.kind === 'channel') p.api.internal.setChannelValue(op.channel, op.value, {});
  else p.setOptions({ ...state.options, value: op.text });
};
const supportedOp = (op) => !('text' in op) || supported(op.text);
const startable = (text) => text.trim() !== '' && supported(text);
for (let k = 0; counts.ops === undefined || counts.ops < 1600; k += 1) {
  const space = pick(spaces);
  const format = pick(['', '', ...formats]);
  const text = startText();
  if (!startable(text)) continue;
  const ops = Array.from({ length: pick([1, 1, 2]) }, () => opOf(space));
  if (!ops.every(supportedOp)) continue;
  const part = ops.find((op) => op.kind === 'key')?.part ?? partOf(space);
  const log = [];
  const options = { id: 'c', space, format: format === '' ? undefined : format, defaultValue: text };
  const picker = make(space, format, text, log);
  const state = { picker, options };
  for (const op of ops) {
    if (op.kind === 'sync') {
      state.options = { ...state.options, value: op.text, onValueChange: (value, d) => { log.push(`change:${value}:${d.reason}`); state.options = { ...state.options, value }; picker.setOptions(state.options); }, onValueCommit: (value, d) => log.push(`commit:${value}:${d.reason}`) };
    }
    apply(state, op);
  }
  if (!add('ops', [text, space, format, partText(part), ...ops.map(opText)], `${picker.api.getValue()}|${log.join(',')}|${reading(picker, part)}`)) continue;
}

const fire = (type, clientX, clientY) => { for (const f of [...(listeners[type] ?? [])]) f({ type, pointerId: 1, pointerType: 'mouse', button: 0, buttons: type === 'pointerup' ? 0 : 1, clientX, clientY, isPrimary: true, defaultPrevented: false, preventDefault() {} }); while (frames.length) frames.shift()(); };
for (let k = 0; counts.press === undefined || counts.press < 500; k += 1) {
  const space = pick(spaces);
  const format = pick(['', ...formats]);
  const text = startText();
  if (!startable(text)) continue;
  const part = partOf(space);
  const rtl = chance(0.25);
  const vertical = part.kind === 'slider' && chance(0.3);
  const at = [pick([dec(-20, 220, 2), whole(0, 200), 0, 200]), pick([dec(-20, 120, 2), whole(0, 100), 0, 100])];
  const to = chance(0.5) ? [pick([dec(-20, 220, 2), whole(0, 200)]), pick([dec(-20, 120, 2), whole(0, 100)])] : null;
  const log = [];
  const picker = make(space, format, text, log);
  const el = new Stub(rtl);
  const down = { type: 'pointerdown', pointerId: 1, pointerType: 'mouse', button: 0, buttons: 1, clientX: at[0], clientY: at[1], isPrimary: true, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
  if (part.kind === 'area') picker.api.internal.areaPointerdown(down, el, part.x === '' ? undefined : part.x, part.y === '' ? undefined : part.y);
  else picker.api.internal.sliderPointerdown(down, el, part.channel === '' ? undefined : part.channel, vertical ? 'vertical' : 'horizontal');
  if (to) fire('pointermove', to[0], to[1]);
  fire('pointerup', to ? to[0] : at[0], to ? to[1] : at[1]);
  for (const type of Object.keys(listeners)) listeners[type] = [];
  add('press', [text, space, format, partText(part), bit(rtl), bit(vertical), ...at, ...(to ?? [])], `${picker.api.getValue()}|${log.join(',')}|${reading(picker, part)}`);
}

for (let k = 0; counts.gradient === undefined || counts.gradient < 400; k += 1) {
  const space = pick(spaces);
  const text = startText();
  if (!supported(text)) continue;
  const c = C.colorIn(text, space) ?? C.black(space);
  if (chance(0.5)) {
    const channel = pick(channelsOf[space]);
    const direction = pick(['to right', 'to left', 'to top']);
    add('gradient', [text, space, channel, direction], C.channelGradient(c, C.channelOf(space, channel), direction));
  } else {
    const x = chance(0.8) ? C.defaultAxes[space].x : pick(channelsOf[space]);
    const y = chance(0.8) ? C.defaultAxes[space].y : pick(channelsOf[space]);
    const rtl = chance(0.3);
    add('area', [text, space, x, y, bit(rtl)], C.areaGradient(c, x, y, rtl) ?? 'none');
  }
}

const respell = (text, space) => { const c = C.colorIn(text, space); return c ? formatColor(c, pick(formats)) : text; };
const byte = () => whole(0, 255);
const hexOf = (bytes, alpha) => `#${bytes.map((b) => b.toString(16).padStart(2, '0')).join('')}${alpha === undefined ? '' : Math.round(alpha * 255).toString(16).padStart(2, '0')}`;
const stepped = () => {
  const bytes = [byte(), byte(), byte()];
  const alpha = chance(0.3) ? dec(0.05, 1, 3) : 1;
  const steps = pick([0, 1, 1, 2, 2, 3, 3]);
  const moved = bytes.slice();
  const at = whole(0, 2);
  moved[at] = moved[at] + steps <= 255 ? moved[at] + steps : moved[at] - steps;
  if (chance(0.25)) { const other = (at + 1) % 3; moved[other] = Math.max(0, Math.min(255, moved[other] + pick([-1, 1]))); }
  const near = chance(0.3) ? Math.max(0, Math.min(1, Number((alpha + pick([-1, 1]) * dec(0.003, 0.007, 4)).toFixed(4)))) : alpha;
  const write = (b, a) => (a === 1 ? pick([hexOf(b), `rgb(${b.join(' ')})`]) : `rgb(${b.join(' ')} / ${a})`);
  return [write(bytes, alpha), write(moved, near)];
};
const swatchRow = (kind, space, current, value) => {
  const picker = colorPicker({ id: 'c', space, defaultValue: current });
  const a = attrs(picker.part('swatch-item', { value }));
  return add(kind, [current, space, value], `${a['aria-selected'] === 'true' ? 1 : 0}|${a['aria-label']}`);
};
for (let k = 0; counts.select === undefined || counts.select < 900; k += 1) {
  const space = pick(spaces);
  const [current, near] = chance(0.75) ? stepped() : [startText(), null];
  if (!startable(current)) continue;
  const swatch = near ?? (chance(0.5) ? respell(current, space) : startText());
  if (!supported(swatch)) continue;
  swatchRow('select', space, current, swatch);
}
const nameText = () => pick([hexOf([byte(), byte(), byte()]), hexOf([byte(), byte(), byte()]), `rgb(${[byte(), byte(), byte()].join(' ')} / ${pick([0, 0.5, dec(0, 1, 2)])})`, `hsl(${whole(0, 360)} ${whole(0, 100)}% ${whole(0, 100)}%)`, `hwb(${whole(0, 360)} ${whole(0, 100)}% ${whole(0, 100)}%)`, hexOf([byte(), byte(), byte()], dec(0, 1, 2)), startText()]);
for (let k = 0; counts.name === undefined || counts.name < 3000; k += 1) {
  const value = nameText();
  if (!supported(value)) continue;
  swatchRow('name', pick(spaces), pick(['#3b82f6', '#000000', 'hsl(0 100% 50%)']), value);
}
for (let k = 0; counts.named === undefined || counts.named < 400; k += 1) {
  const space = pick(spaces);
  const text = chance(0.7) ? nameText() : startText();
  if (!startable(text)) continue;
  add('named', [text, space], attrs(colorPicker({ id: 'c', space, defaultValue: text }).part('swatch', {}))['aria-label']);
}

const oklchChannels = ['lightness', 'chroma', 'hue', 'alpha'];
const gamuts = ['', 'srgb', 'p3', 'none'];
const gamutOf = (g) => (g === '' ? undefined : g === 'none' ? false : g);
const oklchFormats = ['', 'oklch', 'oklab', 'hex', 'srgb', 'hsl', 'hwb', 'display-p3'];
const wide = () => pick([`oklch(${dec(0, 1, 3)} ${dec(0, 0.4, 3)} ${dec(0, 360, 1)})`, `oklch(${dec(0, 1, 2)} ${dec(0, 0.4, 3)} ${dec(0, 360, 1)} / ${dec(0, 1, 2)})`, `oklch(${dec(0.2, 0.9, 3)} ${dec(0.25, 0.4, 3)} ${dec(0, 360, 1)})`, `lab(${dec(0, 100, 2)} ${dec(-100, 100, 2)} ${dec(-100, 100, 2)})`, `color(display-p3 ${dec(0, 1, 3)} ${dec(0, 1, 3)} ${dec(0, 1, 3)})`, `oklch(0.62 0.19 259)`, `oklch(0.7 0.1 150)`, 'oklch(0.7 0.3 150)', 'oklch(1 0 none)', 'oklch(0.5 0.1 none)', startText()]);
const oklchText = () => (chance(0.7) ? wide() : startText());
const oklchPicker = (format, gamut, text, log, extra = {}) => colorPicker({ id: 'c', space: 'oklch', format: format === '' ? undefined : format, gamut: gamutOf(gamut), defaultValue: text, onValueChange: (value, d) => log.push(`change:${value}:${d.reason}`), onValueCommit: (value, d) => log.push(`commit:${value}:${d.reason}`), ...extra });
const outOf = (p) => (attrs(p.part('root', {}))['data-out-of-gamut'] === undefined ? '0' : '1');
const cssOf = (p) => /--color-picker-color:([^;]*)/.exec(attrs(p.part('root', {})).style ?? '')?.[1] ?? '';
for (let k = 0; counts.oinit === undefined || counts.oinit < 500; k += 1) {
  const text = oklchText();
  const format = pick(oklchFormats);
  const gamut = pick(gamuts);
  if (text.trim() === '') continue;
  const answer = (() => { const p = oklchPicker(format, gamut, text, []); return `${p.api.getValue()}|${oklchChannels.map((ch) => attrs(p.part('slider-thumb', { channel: ch }))['aria-valuenow']).join(',')}|${outOf(p)}|${attrs(p.part('swatch', {}))['aria-label']}|${cssOf(p)}`; })();
  if (answer) add('oinit', [text, format, gamut], answer);
}
const oklchPart = () => (chance(0.4) ? { kind: 'area', x: chance(0.75) ? '' : pick(oklchChannels), y: chance(0.75) ? '' : pick(oklchChannels) } : { kind: 'slider', channel: chance(0.1) ? pick(['saturation', '']) : pick(oklchChannels) });
const oklchOp = () => {
  const kind = pick(['key', 'key', 'key', 'choose', 'text', 'channel', 'sync']);
  if (kind === 'key') return { kind, part: oklchPart(), key: pick(keys), shift: chance(0.3), rtl: chance(0.2) };
  if (kind === 'channel') { const channel = pick(oklchChannels); return { kind, channel, value: channel === 'chroma' ? pick([dec(0, 0.5, 4), 0.4, 0]) : channel === 'lightness' ? pick([dec(-5, 110, 2), 50]) : pick([whole(0, 300), dec(-10, 400, 2)]) }; }
  if (kind === 'text') return { kind, text: chance(0.85) ? oklchText() : pick(['not a color', '', 'oklch(']) };
  return { kind, text: oklchText() };
};
for (let k = 0; counts.oops === undefined || counts.oops < 1500; k += 1) {
  const format = pick(oklchFormats);
  const gamut = pick(gamuts);
  const text = oklchText();
  if (text.trim() === '') continue;
  const ops = Array.from({ length: pick([1, 1, 2]) }, oklchOp);
  const part = ops.find((op) => op.kind === 'key')?.part ?? oklchPart();
  const answer = (() => {
    const log = [];
    const options = { id: 'c', space: 'oklch', format: format === '' ? undefined : format, gamut: gamutOf(gamut), defaultValue: text };
    const picker = oklchPicker(format, gamut, text, log);
    const state = { picker, options };
    for (const op of ops) {
      if (op.kind === 'sync') state.options = { ...state.options, value: op.text, onValueChange: (value, d) => { log.push(`change:${value}:${d.reason}`); state.options = { ...state.options, value }; picker.setOptions(state.options); }, onValueCommit: (value, d) => log.push(`commit:${value}:${d.reason}`) };
      apply(state, op);
    }
    return `${picker.api.getValue()}|${log.join(',')}|${reading(picker, part)}|${outOf(picker)}`;
  })();
  if (answer) add('oops', [text, format, gamut, partText(part), ...ops.map(opText)], answer);
}
for (let k = 0; counts.opress === undefined || counts.opress < 500; k += 1) {
  const format = pick(oklchFormats);
  const gamut = pick(gamuts);
  const text = oklchText();
  if (text.trim() === '') continue;
  const part = oklchPart();
  const axis = (name, fallback) => (name === '' ? fallback : oklchChannels.includes(name) ? name : 'hue');
  if (part.kind === 'area' && axis(part.x, 'chroma') === axis(part.y, 'lightness')) continue;
  const rtl = chance(0.25);
  const vertical = part.kind === 'slider' && chance(0.3);
  const at = [pick([dec(-20, 220, 2), whole(0, 200), 0, 200]), pick([dec(-20, 120, 2), whole(0, 100), 0, 100])];
  const to = chance(0.5) ? [pick([dec(-20, 220, 2), whole(0, 200)]), pick([dec(-20, 120, 2), whole(0, 100)])] : null;
  const answer = (() => {
    const log = [];
    const picker = oklchPicker(format, gamut, text, log);
    const el = new Stub(rtl);
    const down = { type: 'pointerdown', pointerId: 1, pointerType: 'mouse', button: 0, buttons: 1, clientX: at[0], clientY: at[1], isPrimary: true, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
    if (part.kind === 'area') picker.api.internal.areaPointerdown(down, el, part.x === '' ? undefined : part.x, part.y === '' ? undefined : part.y);
    else picker.api.internal.sliderPointerdown(down, el, part.channel === '' ? undefined : part.channel, vertical ? 'vertical' : 'horizontal');
    if (to) fire('pointermove', to[0], to[1]);
    fire('pointerup', to ? to[0] : at[0], to ? to[1] : at[1]);
    for (const type of Object.keys(listeners)) listeners[type] = [];
    return `${picker.api.getValue()}|${log.join(',')}|${reading(picker, part)}|${outOf(picker)}`;
  })();
  for (const type of Object.keys(listeners)) listeners[type] = [];
  if (answer) add('opress', [text, format, gamut, partText(part), bit(rtl), bit(vertical), ...at, ...(to ?? [])], answer);
}
for (let k = 0; counts.oswatch === undefined || counts.oswatch < 600; k += 1) {
  const gamut = pick(gamuts);
  const current = oklchText();
  if (current.trim() === '') continue;
  const value = chance(0.3) ? current : chance(0.5) ? wide() : nameText();
  const chosen = chance(0.4);
  const answer = (() => {
    const p = oklchPicker('', gamut, current, []);
    if (chosen) p.api.internal.choose(value, { reason: 'item-press' });
    const a = attrs(p.part('swatch-item', { value }));
    return `${a['aria-selected'] === 'true' ? 1 : 0}|${a['aria-label']}|${p.api.getValue()}`;
  })();
  if (answer) add('oswatch', [current, gamut, value, bit(chosen)], answer);
}
for (let k = 0; counts.ogradient === undefined || counts.ogradient < 300; k += 1) {
  const text = oklchText();
  const c = C.colorIn(text, 'oklch') ?? C.black('oklch');
  const channel = pick(oklchChannels);
  const direction = pick(['to right', 'to left', 'to top']);
  add('ogradient', [text, channel, direction], C.channelGradient(c, C.channelOf('oklch', channel), direction));
}
rmSync(tree, { recursive: true, force: true });

if (new Set(rows.map((row) => row[0])).size !== rows.length) throw new Error('the corpus repeats a case');
const text = JSON.stringify({ upstream: pins.upstream, columns: ['inputs', 'answer'], cases: rows }, null, 1) + '\n';
if (mode === '--write') writeFileSync(target, text);
else if (readFileSync(target, 'utf8') !== text) throw new Error(`${target} differs from upstream. Run color-picker:update with the checkout to regenerate it.`);
console.log(`${rows.length} distinct cases answered by upstream's colour functions and color picker primitive: ${Object.entries(counts).map(([kind, count]) => `${count} ${kind}`).join(', ')}`);
