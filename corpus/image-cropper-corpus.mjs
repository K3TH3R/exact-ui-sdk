import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire, registerHooks } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const [mode, checkout] = process.argv.slice(2);
if (!['--check', '--write'].includes(mode) || !checkout) {
  throw new Error('Usage: node image-cropper-corpus.mjs --check|--write <local vercel-labs/ui checkout>');
}
const dir = dirname(import.meta.dirname);
const pins = JSON.parse(readFileSync(join(dir, 'compatibility.json'), 'utf8'));
const target = join(dir, 'test/image-cropper/image-cropper-corpus.json');
const ts = createRequire(join(dir, 'package.json'))('typescript');
const tree = mkdtempSync(join(tmpdir(), 'image-cropper-corpus-'));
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

const src = (path) => pathToFileURL(join(tree, 'packages/core/src', path)).href;
const geometry = await import(src('components/image-cropper/image-cropper-geometry.ts'));
const { imageCropper } = await import(src('components/image-cropper/image-cropper.ts'));
const { bind, liveAttrs } = await import(src('foundation/kernel/part.ts'));
const { cropImage } = await import(src('foundation/image/crop.ts'));
const exactCheckout = process.env.EXACT;
if (!exactCheckout) throw new Error('Set EXACT to the pinned Expo Exact checkout (run `npm run exact:setup`).');
const exactImage = await import(pathToFileURL(join(exactCheckout, 'host/web/storage-image.js')).href);
const { initialCrop, resizeCrop, zoomCrop, rotateCrop, flipCrop, fitCrop, layoutOf, zoomOf, smallest, shownSize } = geometry;

let seed = 0x2026_1127;
const random = () => {
  seed = (seed + 0x6d2b79f5) >>> 0;
  let t = seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const pick = (items) => items[Math.floor(random() * items.length)];
const whole = (low, high) => low + Math.floor(random() * (high - low + 1));
const fraction = (low, high) => Math.round((low + random() * (high - low)) * 100) / 100;
const r6 = (n) => String(Math.round(n * 1000000) / 1000000);
const bit = (b) => (b ? '1' : '0');

const rows = [];
const seen = new Set();
const add = (inputs, answer) => {
  const key = inputs.map(String).join(';');
  if (seen.has(key)) return false;
  seen.add(key);
  rows.push([key, answer]);
  return true;
};
const fill = (count, make) => {
  let made = 0;
  for (let tries = 0; made < count; tries += 1) {
    if (tries > count * 50) throw new Error(`could not make ${count} distinct cases`);
    if (make()) made += 1;
  }
};

const cropText = (c) => [c.x, c.y, c.width, c.height, c.rotation, bit(c.flipX), bit(c.flipY)].join(',');
const cropInputs = (c) => [c.x, c.y, c.width, c.height, c.rotation, bit(c.flipX), bit(c.flipY)];
const handles = ['n', 'e', 's', 'w', 'ne', 'nw', 'se', 'sw', 'move'];
const ratios = [undefined, undefined, 1, 4 / 3, 16 / 9, 3 / 4, 9 / 16, 2.35];
const natural = () => {
  const r = random();
  if (r < 0.2) return pick([{ width: 400, height: 300 }, { width: 640, height: 420 }, { width: 200, height: 100 }, { width: 300, height: 400 }, { width: 1, height: 1 }, { width: 4000, height: 3000 }]);
  if (r < 0.3) return { width: whole(1, 40), height: whole(1, 40) };
  return { width: whole(20, 4000), height: whole(20, 4000) };
};
const ratio = () => (random() < 0.15 ? fraction(0.2, 5) : pick(ratios));
const limits = (shown) => ({
  aspect: ratio(),
  minWidth: random() < 0.6 ? 1 : random() < 0.5 ? whole(1, Math.max(1, Math.floor(shown.width / 2))) : whole(1, shown.width * 2),
  minHeight: random() < 0.6 ? 1 : random() < 0.5 ? whole(1, Math.max(1, Math.floor(shown.height / 2))) : whole(1, shown.height * 2),
  maxZoom: random() < 0.5 ? 10 : pick([1, 1.5, 2, 3, 4, 20, fraction(1, 30)]),
});
const limitInputs = (l) => [l.aspect ?? 0, l.minWidth, l.minHeight, l.maxZoom];
const crop = (nat) => {
  const rotation = pick([0, 0, 90, 180, 270]);
  const shown = shownSize(nat, rotation);
  const exact = random() < 0.85;
  const width = exact ? whole(1, shown.width) : fraction(0.5, shown.width);
  const height = exact ? whole(1, shown.height) : fraction(0.5, shown.height);
  const x = exact ? whole(0, shown.width - width) : fraction(0, shown.width - width);
  const y = exact ? whole(0, shown.height - height) : fraction(0, shown.height - height);
  return { x, y, width, height, rotation, flipX: random() < 0.2, flipY: random() < 0.2 };
};
const delta = () => (random() < 0.1 ? pick([0, 1, -1, 3, -3, 10000, -10000]) : random() < 0.6 ? whole(-600, 600) : fraction(-600, 600));

fill(300, () => {
  const nat = natural();
  const l = limits(nat);
  const how = pick(['box', 'box', 'frame']);
  return add(['initial', nat.width, nat.height, ...limitInputs(l), how], cropText(initialCrop(nat, l, how)));
});
fill(1600, () => {
  const nat = natural();
  const c = crop(nat);
  const l = limits(shownSize(nat, c.rotation));
  const handle = pick(handles);
  const keep = random() < 0.3;
  const dx = delta();
  const dy = delta();
  return add(['resize', ...cropInputs(c), nat.width, nat.height, handle, dx, dy, ...limitInputs(l), bit(keep)], cropText(resizeCrop(c, nat, handle, dx, dy, l, keep)));
});
fill(600, () => {
  const nat = natural();
  const c = crop(nat);
  const shown = shownSize(nat, c.rotation);
  const l = limits(shown);
  const zoom = random() < 0.1 ? pick([0, 0.5, 1, 100, -2]) : fraction(0.5, 25);
  const at = random() < 0.5;
  const ax = fraction(-50, shown.width + 50);
  const ay = fraction(-50, shown.height + 50);
  return add(['zoom', ...cropInputs(c), nat.width, nat.height, zoom, ...limitInputs(l), bit(at), at ? ax : 0, at ? ay : 0], cropText(zoomCrop(c, nat, zoom, l, at ? { x: ax, y: ay } : undefined)));
});
fill(500, () => {
  const nat = natural();
  const c = crop(nat);
  const l = limits(shownSize(nat, c.rotation));
  const direction = pick([1, -1]);
  return add(['rotate', ...cropInputs(c), nat.width, nat.height, direction, ...limitInputs(l)], cropText(rotateCrop(c, nat, direction, l)));
});
fill(200, () => {
  const nat = natural();
  const c = crop(nat);
  const direction = pick(['horizontal', 'vertical']);
  return add(['flip', ...cropInputs(c), nat.width, nat.height, direction], cropText(flipCrop(c, nat, direction)));
});
fill(400, () => {
  const nat = natural();
  const c = crop(nat);
  const l = limits(shownSize(nat, c.rotation));
  return add(['fit', ...cropInputs(c), nat.width, nat.height, ...limitInputs(l)], cropText(fitCrop(c, nat, l)));
});
fill(400, () => {
  const nat = natural();
  const c = crop(nat);
  const box = { left: whole(0, 40), top: whole(0, 40), width: random() < 0.7 ? whole(50, 900) : fraction(1, 900), height: random() < 0.7 ? whole(50, 900) : fraction(1, 900) };
  const how = pick(['box', 'frame']);
  const aspect = ratio();
  const at = layoutOf(c, nat, box, how, aspect);
  return add(['layout', ...cropInputs(c), nat.width, nat.height, box.left, box.top, box.width, box.height, how, aspect ?? 0], [at.scale, at.image.left, at.image.top, at.image.width, at.image.height, at.selection.left, at.selection.top, at.selection.width, at.selection.height].map(r6).join(','));
});
fill(200, () => {
  const nat = natural();
  const c = crop(nat);
  return add(['zoomof', ...cropInputs(c), nat.width, nat.height], r6(zoomOf(c, nat)));
});
fill(200, () => {
  const shown = natural();
  const l = limits(shown);
  const s = smallest(shown, l);
  return add(['smallest', shown.width, shown.height, ...limitInputs(l)], `${r6(s.width)},${r6(s.height)}`);
});

const viewport = (width, height, pad) => ({
  clientWidth: width + 2 * pad,
  clientHeight: height + 2 * pad,
  getBoundingClientRect: () => ({ left: 0, top: 0, width: width + 2 * pad, height: height + 2 * pad }),
  isConnected: true,
  clientLeft: 0,
  clientTop: 0,
  addEventListener() {},
  removeEventListener() {},
  setAttribute() {},
  removeAttribute() {},
  hasAttribute: () => false,
  getAttribute: () => null,
  style: { setProperty() {}, removeProperty() {}, getPropertyValue: () => '' },
  ownerDocument: { defaultView: { getComputedStyle: () => ({ paddingLeft: `${pad}px`, paddingTop: `${pad}px`, paddingRight: `${pad}px`, paddingBottom: `${pad}px` }) } },
});
const primitive = (setup) => {
  const heard = [];
  const cropper = imageCropper({
    id: 'c',
    src: 'photo.png',
    mode: setup.mode,
    disabled: setup.disabled,
    ...(setup.limits.aspect ? { aspectRatio: setup.limits.aspect } : {}),
    minWidth: setup.limits.minWidth,
    minHeight: setup.limits.minHeight,
    maxZoom: setup.limits.maxZoom,
    defaultCrop: setup.crop,
    onCropChange: (c, details) => heard.push(`${details.reason}`),
  });
  const element = viewport(setup.box.width, setup.box.height, setup.pad);
  const unbind = bind(cropper.part('viewport', {}), element);
  cropper.api.internal.loaded({ naturalWidth: setup.nat.width, naturalHeight: setup.nat.height });
  cropper.api.internal.measure(element);
  return { cropper, heard, element, unbind };
};
const setupOf = (how) => {
  const nat = natural();
  const c = crop(nat);
  return { nat, crop: c, limits: limits(shownSize(nat, c.rotation)), mode: how ?? pick(['box', 'box', 'frame']), box: { width: whole(40, 900), height: whole(40, 900) }, pad: pick([0, 0, 8, 24]), disabled: random() < 0.05 };
};
const setupInputs = (s) => [...cropInputs(s.crop), s.nat.width, s.nat.height, ...limitInputs(s.limits), s.mode, s.box.width, s.box.height, s.pad, bit(s.disabled)];
const keys = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', '+', '=', '-', '_', 'r', 'R', 'a', 'Enter', 'Home', 'PageUp'];
fill(1200, () => {
  const s = setupOf();
  const { cropper } = primitive(s);
  const key = pick(keys);
  const handle = s.mode === 'frame' ? 'move' : pick(handles);
  const shift = random() < 0.35;
  const modifier = random() < 0.12 ? pick(['alt', 'ctrl', 'meta']) : '';
  let prevented = false;
  cropper.api.internal.keydown({ key, shiftKey: shift, altKey: modifier === 'alt', ctrlKey: modifier === 'ctrl', metaKey: modifier === 'meta', target: null, preventDefault() { prevented = true; } }, handle);
  const answer = `${bit(prevented)}|${cropText(cropper.api.getCrop())}`;
  cropper.destroy();
  return add(['key', ...setupInputs(s), key, handle, bit(shift), modifier], answer);
});
fill(400, () => {
  const s = setupOf('frame');
  const { cropper, element } = primitive(s);
  const deltaY = random() < 0.1 ? pick([0, 1, -1, 100, -100, 3]) : fraction(-120, 120);
  const deltaMode = pick([0, 0, 0, 1, 2]);
  const clientX = whole(0, s.box.width + 2 * s.pad);
  const clientY = whole(0, s.box.height + 2 * s.pad);
  let prevented = false;
  cropper.api.internal.wheel({ deltaY, deltaMode, clientX, clientY, preventDefault() { prevented = true; } }, element);
  const answer = `${bit(prevented)}|${cropText(cropper.api.getCrop())}`;
  cropper.destroy();
  return add(['wheel', ...setupInputs(s), deltaY, deltaMode, clientX - s.pad, clientY - s.pad], answer);
});
fill(300, () => {
  const s = setupOf();
  const { cropper } = primitive(s);
  const value = random() < 0.1 ? pick([1, 0.5, 100, s.limits.maxZoom]) : fraction(1, s.limits.maxZoom);
  const el = { valueAsNumber: value, value: String(value) };
  cropper.api.internal.zoomInput({}, el);
  const answer = cropText(cropper.api.getCrop());
  cropper.destroy();
  return add(['input', ...setupInputs(s), value], answer);
});
fill(500, () => {
  const s = setupOf();
  const { cropper } = primitive(s);
  const call = pick(['setZoom', 'rotate', 'rotate-back', 'flip', 'flip-vertical', 'setCrop']);
  const given = crop(s.nat);
  const zoom = fraction(0.5, 12);
  if (call === 'setZoom') cropper.api.setZoom(zoom);
  else if (call === 'rotate') cropper.api.rotate(1);
  else if (call === 'rotate-back') cropper.api.rotate(-1);
  else if (call === 'flip') cropper.api.flip('horizontal');
  else if (call === 'flip-vertical') cropper.api.flip('vertical');
  else cropper.api.setCrop(given);
  const answer = cropText(cropper.api.getCrop());
  cropper.destroy();
  return add(['api', ...setupInputs(s), call, call === 'setZoom' ? zoom : 0, ...(call === 'setCrop' ? cropInputs(given) : [0, 0, 0, 0, 0, 0, 0])], answer);
});
fill(400, () => {
  const s = setupOf('box');
  const { cropper } = primitive(s);
  const position = pick(['n', 'e', 's', 'w', 'ne', 'nw', 'se', 'sw']);
  const selection = liveAttrs(cropper.part('selection', {}));
  const handle = liveAttrs(cropper.part('handle', { position }));
  const answer = [selection['aria-valuenow'], selection['aria-valuemax'], selection['aria-valuetext'], handle['aria-valuenow'], handle['aria-valuemin'], handle['aria-valuemax'], handle['aria-valuetext']].join('|');
  cropper.destroy();
  return add(['text', ...setupInputs(s), position], answer);
});
const multiply = ([a, b, c, d, e, f], [A, B, C, D, E, F]) => [a * A + c * B, b * A + d * B, a * C + c * D, b * C + d * D, a * E + c * F + e, b * E + d * F + f];
const upstreamDrawing = async (nat, crop, options) => {
  let matrix = [1, 0, 0, 1, 0, 0];
  let drawn = null;
  let made = null;
  const context = {
    scale: (x, y) => { matrix = multiply(matrix, [x, 0, 0, y, 0, 0]); },
    translate: (x, y) => { matrix = multiply(matrix, [1, 0, 0, 1, x, y]); },
    rotate: (angle) => { matrix = multiply(matrix, [Math.cos(angle), Math.sin(angle), -Math.sin(angle), Math.cos(angle), 0, 0]); },
    beginPath() {}, ellipse() {}, clip() {},
    drawImage: (image, x, y) => { drawn = multiply(matrix, [1, 0, 0, 1, x, y]); },
  };
  globalThis.OffscreenCanvas = class { constructor(width, height) { made = [width, height]; } getContext() { return context; } async convertToBlob({ type }) { return new Blob(['x'], { type }); } };
  globalThis.createImageBitmap = async () => ({ width: nat.width, height: nat.height, close() {} });
  try {
    await cropImage(new Blob(['x']), crop, options);
  } catch (error) {
    return { thrown: error instanceof RangeError ? 'RangeError' : String(error) };
  }
  return { made, drawn };
};
const editOf = (crop, width, height) => {
  const ok = crop.width > 0 && crop.height > 0;
  const ratio = crop.width / crop.height;
  const w = width > 0 ? width : height > 0 ? height * ratio : crop.width;
  const size = ok ? [Math.max(1, Math.round(w)), Math.max(1, Math.round(height > 0 ? height : w / ratio))] : [1, 1];
  const turn = (r) => r - Math.floor(r / 360) * 360;
  return { ok, rotate: crop.flipX && crop.flipY ? turn(crop.rotation + 180) : turn(crop.rotation), flip: crop.flipX === crop.flipY ? '' : crop.flipX ? 'horizontal' : 'vertical', crop: { x: crop.x, y: crop.y, width: crop.width, height: crop.height }, resizeWidth: size[0], resizeHeight: size[1] };
};
const editRows = [];
for (let made = 0, tries = 0; made < 600; tries += 1) {
  if (tries > 30000) throw new Error('could not make 600 distinct edit cases');
  const nat = random() < 0.3 ? pick([{ width: 400, height: 300 }, { width: 100, height: 50 }, { width: 640, height: 420 }]) : { width: whole(2, 1200), height: whole(2, 1200) };
  const rotation = pick([0, 90, 180, 270]);
  const shown = shownSize(nat, rotation);
  const empty = random() < 0.05;
  const width = empty ? pick([0, 0, whole(1, shown.width)]) : whole(1, shown.width);
  const height = empty && width > 0 ? 0 : empty ? pick([0, whole(1, shown.height)]) : whole(1, shown.height);
  const crop = { x: whole(0, shown.width - Math.max(1, width)), y: whole(0, shown.height - Math.max(1, height)), width, height, rotation, flipX: random() < 0.4, flipY: random() < 0.4 };
  const sized = pick(['own', 'own', 'width', 'height', 'both']);
  const outW = sized === 'width' || sized === 'both' ? whole(1, 2000) : 0;
  const outH = sized === 'height' || sized === 'both' ? whole(1, 2000) : 0;
  const options = { ...(outW ? { width: outW } : {}), ...(outH ? { height: outH } : {}) };
  const edit = editOf(crop, outW, outH);
  if (edit.resizeWidth > 16384 || edit.resizeHeight > 16384) continue;
  const up = await upstreamDrawing(nat, crop, options);
  const call = { rotate: edit.rotate, crop: edit.crop, resizeWidth: edit.resizeWidth, resizeHeight: edit.resizeHeight, ...(edit.flip ? { flip: edit.flip } : {}) };
  let refused = null;
  try { exactImage.editOptions('storage.fs.transformImage()', call, true); } catch (error) { refused = error instanceof TypeError ? 'TypeError' : String(error); }
  if (!edit.ok) {
    if (up.thrown !== 'RangeError' || refused !== 'TypeError') throw new Error(`edit ${JSON.stringify(crop)}: upstream ${up.thrown}, transformImage ${refused}, where both refuse a crop with no area`);
  } else {
    if (up.thrown || refused) throw new Error(`edit ${JSON.stringify(crop)}: upstream ${up.thrown}, transformImage ${refused}`);
    const g = exactImage.geometry(nat.width, nat.height, call, 'transformImage');
    const size = exactImage.resized(g.size[0], g.size[1], call.resizeWidth, call.resizeHeight);
    const exactMap = g.toOutput(size[0], size[1]);
    const upstreamMap = up.drawn;
    const near = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
    if (size[0] !== up.made[0] || size[1] !== up.made[1] || !exactMap.every((v, i) => near(v, upstreamMap[i]))) {
      throw new Error(`edit ${JSON.stringify(crop)} ${JSON.stringify(options)}: transformImage draws ${JSON.stringify([size, exactMap])}, upstream's cropImage ${JSON.stringify([up.made, upstreamMap])}`);
    }
  }
  const key = ['edit', ...cropInputs(crop), outW, outH].map(String).join(';');
  if (seen.has(key)) continue;
  seen.add(key);
  rows.push([key, `${bit(edit.ok)}|${edit.rotate}|${edit.flip}|${edit.crop.x},${edit.crop.y},${edit.crop.width},${edit.crop.height}|${edit.resizeWidth},${edit.resizeHeight}`]);
  editRows.push(key);
  made += 1;
}
rmSync(tree, { recursive: true, force: true });

const counts = {};
for (const [inputs] of rows) counts[inputs.split(';')[0]] = (counts[inputs.split(';')[0]] ?? 0) + 1;
const text = JSON.stringify({
  upstream: pins.upstream,
  columns: ['inputs', 'answer'],
  cases: rows,
}, null, 1) + '\n';
if (mode === '--write') writeFileSync(target, text);
else if (readFileSync(target, 'utf8') !== text) throw new Error(`${target} differs from upstream. Run image-cropper:update with the checkout to regenerate it.`);
console.log(`${rows.length} distinct cases (${Object.entries(counts).map(([kind, n]) => `${n} ${kind}`).join(', ')}) of upstream's image cropper geometry and primitive`);
