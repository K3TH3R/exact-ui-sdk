import { isDeepStrictEqual } from 'node:util';
import { inflateSync } from 'node:zlib';

const centerColour = (png) => {
  const bytes = Buffer.from(png);
  const width = bytes.readUInt32BE(16), height = bytes.readUInt32BE(20), channels = bytes[25] === 6 ? 4 : 3;
  const chunks = [];
  for (let at = 8; at < bytes.length;) {
    const length = bytes.readUInt32BE(at), type = bytes.toString('latin1', at + 4, at + 8);
    if (type === 'IDAT') chunks.push(bytes.subarray(at + 8, at + 8 + length));
    at += 12 + length;
  }
  const raw = inflateSync(Buffer.concat(chunks)), stride = width * channels, rows = [];
  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)], line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)), up = rows[y - 1] ?? Buffer.alloc(stride), out = Buffer.alloc(stride);
    for (let x = 0; x < stride; x += 1) {
      const a = x >= channels ? out[x - channels] : 0, b = up[x], c = x >= channels ? up[x - channels] : 0;
      const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
      out[x] = (line[x] + [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][filter]) & 255;
    }
    rows.push(out);
  }
  const x = Math.floor(width / 2) * channels;
  return [...rows[Math.floor(height / 2)].subarray(x, x + 3)];
};
const pick = (element, keys) => element && Object.fromEntries(keys.map((key) => [key, key === 'states' ? element.states : element[key]]));
const HOLD_MS = 600000;
const AVATARS = ['avatar-ada', 'avatar-grace', 'avatar-alan', 'avatar-katherine', 'avatar-hedy'];
const UNHELD_DELAYS = ['delayed-ada', 'delayed-grace', 'delayed-alan', 'delayed-hedy', 'delay-0', 'delay-300', 'delay-1000', 'delay-loaded', 'delay-late', 'delay-sources', 'delay-prop'];
const stripHash = (src) => src ? src.replace(/-[A-Za-z0-9_-]{8}(\.[^.]+)$/, '$1') : src;
const assetGlob = (file) => file === '*' ? '*' : file.replace(/(\.[^.]+)$/, '*$1');
const images = ({ evaluate, carrierCall, until }) => ({
  hold: async (files) => {
    await carrierCall('Network.enable', {});
    await carrierCall('Network.emulateNetworkConditionsByRule', { offline: false, matchedNetworkConditions: files.map((file) => ({ urlPattern: `http://127.0.0.1:*/*/assets/avatars/${assetGlob(file)}`, latency: HOLD_MS, downloadThroughput: -1, uploadThroughput: -1 })) });
  },
  listen: () => evaluate(`(() => {
    window.__heard ??= (() => { const heard = []; for (const type of ['load', 'error']) document.addEventListener(type, (event) => { if (event.target instanceof HTMLImageElement) heard.push([event.target.dataset.testid, event.target.getAttribute('src')]); }, true); return heard; })();
    window.__heard.length = 0;
  })()`),
  settled: (avatars) => until(() => evaluate(`((ids) => ids.filter((id) => { const img = document.querySelector('[data-testid="' + id + '-image"]'); return !img || !window.__heard.some(([heard, src]) => heard === id + '-image' && src === img.getAttribute('src')); }))(${JSON.stringify(avatars)})`), [], 'the avatars whose image has heard no load or error for its source since the last input'),
  loading: (avatar, src) => until(() => evaluate(`(() => { const img = document.querySelector('[data-testid="${avatar}-image"]'); return img ? [(img.getAttribute('src') ?? '').replace(/-[A-Za-z0-9_-]{8}(\\.[^.]+)$/, '$1'), img.complete] : null; })()`), [src, false], `the source of ${avatar}'s image and whether it completed, while that source is held`),
});

export default [
  {
    name: 'Avatar exposes a loaded image by its alt text and a fallback by its text, hides a failed image, and has no findings',
    async run(session) {
      const { tap, wait, ax, exposed, elements, findings, attribute, equal } = session;
      const { listen, settled } = images(session);
      await listen();
      await tap('page-avatar');
      await settled(AVATARS);
      await wait(20);
      equal(pick(await ax('avatar-ada-image'), ['role', 'name']), { role: 'image', name: 'Ada Lovelace' }, 'the loaded image Ada Lovelace');
      equal(pick(await ax('avatar-hedy-image'), ['role', 'name']), { role: 'image', name: 'Hedy Lamarr' }, 'the loaded image Hedy Lamarr');
      equal([await exposed('avatar-grace-image'), await exposed('avatar-alan-image')], [false, false], 'the failed and the empty image in the accessibility tree');
      const texts = (await elements()).filter((e) => e.role === 'StaticText' && /^avatar-(ada|grace|alan|katherine|hedy)-fallback$/.test(e.testId ?? '')).map((e) => e.name);
      equal(texts, ['GH', 'AT'], 'the fallbacks the accessibility tree exposes, in order');
      equal([await exposed('avatar-ada-fallback'), await exposed('avatar-hedy-fallback')], [false, false], 'the fallbacks of the loaded images');
      equal(await attribute('avatar-grace-image', 'aria-hidden'), 'true', 'aria-hidden on the failed image');
      equal(await findings(), [], 'findings once the images loaded or failed');
    },
  },
  {
    name: 'Avatar exposes only its fallbacks while its images load, keeps the loading images out of sight and out of the accessibility tree, and has no findings',
    async run(session) {
      const { tap, exposed, elements, findings, attribute, evaluate, equal } = session;
      const { hold, loading } = images(session);
      await hold(['*']);
      await tap('page-avatar');
      for (const [avatar, src] of [['avatar-ada', 'assets/avatars/ada.png'], ['avatar-grace', 'assets/avatars/broken.png'], ['avatar-katherine', 'assets/avatars/slow.png'], ['avatar-hedy', 'assets/avatars/private.png']]) await loading(avatar, src);
      const texts = (await elements()).filter((e) => e.role === 'StaticText' && /^avatar-[a-z]+-fallback$/.test(e.testId ?? '')).map((e) => e.name);
      equal(texts, ['AL', 'GH', 'AT', 'KJ', 'HL'], 'the fallbacks exposed while every image loads');
      equal(await exposed('avatar-ada-image'), false, 'the loading image Ada Lovelace in the accessibility tree');
      equal(await attribute('avatar-ada-image', 'aria-hidden'), 'true', 'aria-hidden on the loading image');
      equal(await evaluate(`getComputedStyle(document.querySelector('[data-testid="avatar-ada-image"]')).opacity`), '0', 'the opacity of the loading image');
      equal(await findings(), [], 'findings while the images load');
    },
  },
  {
    name: 'Avatar keeps showing a loaded image while its next source loads, shows its fallback while a source given after its removal loads, and fetches an image once',
    async run(session) {
      const { tap, realWait, wait, exposed, attribute, evaluate, text, boxOf, carrierCall, until, equal } = session;
      const { hold, listen, settled, loading } = images(session);
      const pixel = async () => {
        const box = await boxOf('avatar-ada');
        const shot = await carrierCall('Page.captureScreenshot', { format: 'png', clip: { x: box.x + box.width / 2 - 2, y: box.y + box.height / 2 - 2, width: 4, height: 4, scale: 1 } });
        return centerColour(Buffer.from(shot.data, 'base64'));
      };
      await listen();
      await tap('page-avatar');
      await settled(['avatar-ada']);
      await wait(20);
      equal(await evaluate(`performance.getEntriesByType('resource').filter((entry) => /\\/assets\\/avatars\\/ada(?:-[A-Za-z0-9_-]{8})?\\.png$/.test(entry.name)).length`), 1, 'the requests for ada.png once it showed');
      await hold(['ada-2.png']);
      await tap('avatar-change');
      await loading('avatar-ada', 'assets/avatars/ada-2.png');
      for (let read = 1; read <= 3; read += 1) {
        if (read > 1) await realWait(200);
        equal([await exposed('avatar-ada-image'), await exposed('avatar-ada-fallback'), stripHash(await attribute('avatar-ada-image', 'src')), await pixel()], [true, false, 'assets/avatars/ada-2.png', [51, 102, 153]], `the image, the fallback, the source and the colour drawn at read ${read} of 3, 200 ms apart, while the next source is held`);
      }
      await listen();
      await hold([]);
      await settled(['avatar-ada']);
      await wait(20);
      await until(async () => [await text('last-action'), await pixel()], ['ada: loaded', [220, 0, 0]], 'the status and the colour drawn once the next source loaded');
      await listen();
      await tap('avatar-remove');
      await settled(['avatar-ada']);
      await wait(20);
      equal([await exposed('avatar-ada-image'), await exposed('avatar-ada-fallback')], [false, true], 'the image and the fallback once the image was removed');
      await hold(['ada-3.png']);
      await tap('avatar-next');
      await loading('avatar-ada', 'assets/avatars/ada-3.png');
      equal([await exposed('avatar-ada-image'), await exposed('avatar-ada-fallback')], [false, true], 'the image and the fallback while a source given after the removal is held');
      await listen();
      await hold([]);
      await settled(['avatar-ada']);
      await wait(20);
      await until(async () => [await exposed('avatar-ada-image'), await exposed('avatar-ada-fallback'), await pixel()], [true, false, [0, 0, 220]], 'the image, the fallback and the colour drawn once that source loaded');
    },
  },
  {
    name: 'AvatarDelayed renders no fallback at first, shows it once its delay passes while its image still loads or after it failed, never for an image that loads first, and leaves the other avatars as upstream exposes them',
    async run(session) {
      const { tap, wait, count, elements, exposed, findings, equal } = session;
      const { hold, listen, settled, loading } = images(session);
      await hold(['slow.png']);
      const shown = async () => {
        const out = [];
        for (const id of ['delayed-katherine', 'delay-0', 'delay-300', 'delay-1000', 'delay-loaded', 'delay-late']) if (await count(`[data-testid="${id}-fallback"]`)) out.push(id);
        return out;
      };
      await listen();
      await tap('page-avatar-delays');
      equal(await shown(), ['delay-0'], 'the fallbacks rendered as the page first renders, before the clock moves');
      await loading('delayed-katherine', 'assets/avatars/slow.png');
      await settled(UNHELD_DELAYS);
      await wait(20);
      const tree = (await elements()).filter((e) => /^delay(ed)?-/.test(e.testId ?? '') && ((e.via === 'self' && ['button', 'image'].includes(e.role)) || (e.role === 'StaticText' && e.testId.endsWith('-fallback')))).map((e) => [e.role, e.name]);
      equal(tree.slice(0, 6), [['button', 'Before'], ['image', 'Ada Lovelace'], ['StaticText', 'GH'], ['StaticText', 'AT'], ['image', 'Hedy Lamarr'], ['button', 'Change image']], 'the accessibility tree of upstream\'s five avatars once the fast images loaded, 20 ms into the delays');
      equal([await exposed('delayed-katherine-image'), await exposed('delayed-katherine-fallback')], [false, false], 'the loading image and the waiting fallback of Katherine Johnson');
      await wait(260);
      equal(await shown(), ['delay-0'], 'the fallbacks 280 ms into the delays');
      await wait(60);
      equal(await shown(), ['delay-0', 'delay-300', 'delay-late'], 'the fallbacks 340 ms into the delays');
      await wait(360);
      equal(await shown(), ['delayed-katherine', 'delay-0', 'delay-300', 'delay-late'], 'the fallbacks 700 ms into the delays');
      equal((await elements()).filter((e) => e.role === 'StaticText' && e.testId === 'delayed-katherine-fallback').map((e) => e.name), ['KJ'], 'the fallback of Katherine Johnson in the accessibility tree once her delay passed');
      await wait(320);
      equal(await shown(), ['delayed-katherine', 'delay-0', 'delay-300', 'delay-1000', 'delay-late'], 'the fallbacks 1020 ms into the delays');
      await listen();
      await tap('delay-late-add');
      await settled(['delay-late']);
      await wait(20);
      equal(await shown(), ['delayed-katherine', 'delay-0', 'delay-300', 'delay-1000'], 'the fallbacks once the late image loaded');
      equal([await exposed('delay-loaded-image'), await exposed('delay-late-image')], [true, true], 'the fast and the late images in the accessibility tree');
      equal(await findings(), [], 'findings once every delay passed');
    },
  },
  {
    name: 'AvatarDelayed whose image loaded keeps it while a new source loads, shows its fallback at once when its image breaks or its source is removed, and shows a new image once it loads',
    async run(session) {
      const { tap, wait, count, exposed, evaluate, equal } = session;
      const { hold, listen, settled, loading } = images(session);
      await hold(['slow.png']);
      const card = async () => [await exposed('delay-sources-image'), await count('[data-testid="delay-sources-fallback"]')];
      const requested = () => evaluate(`(document.querySelector('[data-testid="delay-sources-image"]').getAttribute('src') ?? '').replace(/-[A-Za-z0-9_-]{8}(\\.[^.]+)$/, '$1')`);
      const settledAfter = async (button) => { await listen(); await tap(button); await settled(['delay-sources']); await wait(20); };
      await settledAfter('page-avatar-delays');
      await wait(700);
      equal(await card(), [true, 0], 'the image and the fallback once the image loaded and the delay passed');
      await tap('delay-sources-slow');
      await loading('delay-sources', 'assets/avatars/slow.png');
      await wait(20);
      equal([await requested(), ...(await card())], ['assets/avatars/slow.png', true, 0], 'the source asked for, the image and the fallback while a slow new source loads');
      await settledAfter('delay-sources-ada');
      equal(await card(), [true, 0], 'the image and the fallback once Ada\'s image loaded again');
      await tap('delay-sources-remove');
      await wait(20);
      equal(await card(), [false, 1], 'the image and the fallback once the loaded image\'s source was removed');
      await settledAfter('delay-sources-ada');
      equal(await card(), [true, 0], 'the image and the fallback once a new image loaded');
      await settledAfter('delay-sources-break');
      equal(await card(), [false, 1], 'the image and the fallback once the loaded image\'s next source failed');
    },
  },
  {
    name: 'AvatarDelayed keeps the delay it was mounted with when its fallbackDelay changes while that delay runs',
    async run({ tap, wait, count, equal }) {
      const fallback = () => count('[data-testid="delay-prop-fallback"]');
      await tap('page-avatar-delays');
      await wait(100);
      await tap('delay-prop-shorten');
      await wait(150);
      equal(await fallback(), 0, 'the fallback 250 ms after mount, its delay shortened to 200 ms at 100 ms');
      await wait(780);
      equal(await fallback(), 1, 'the fallback 1030 ms after mount');
    },
  },
  {
    name: 'Avatar page has no layout finding at the largest text size',
    async run(session) {
      const { tap, wait, largestText, equal } = session;
      const { listen, settled } = images(session);
      await listen();
      await tap('page-avatar');
      await settled(AVATARS);
      await wait(20);
      equal(await largestText('the avatar page'), [], 'largest text size findings on the avatar page');
    },
  },
  {
    name: 'WebKit: avatar shows a loaded image, keeps the fallback for a missing one, and keeps the previous image while its next source loads',
    engine: 'webkit',
    async run({ pageAt, click, equal }) {
      const page = await pageAt(null);
      let release;
      const held = new Promise((resolve) => { release = resolve; });
      await page.route('**/assets/avatars/ada-2*.png', async (route) => { await held; await route.continue(); });
      try {
        await click(page, 'page-avatar');
        const firstLoaded = async () => [await page.locator('[data-testid="avatar-ada-image"]').isVisible(), await page.locator('[data-testid="avatar-ada-fallback"]').count()];
        for (let tries = 0; tries < 50 && !isDeepStrictEqual(await firstLoaded(), [true, 0]); tries += 1) await page.waitForTimeout(100);
        const shown = (testId) => page.locator(`[data-testid="${testId}"]`).isVisible();
        equal([await shown('avatar-ada-image'), await page.locator('[data-testid="avatar-ada-fallback"]').count(), await shown('avatar-grace-fallback'), await shown('avatar-alan-fallback')], [true, 0, true, true], 'the loaded image, its fallback, and the fallbacks of the missing and the empty images');
        const asked = page.waitForRequest('**/assets/avatars/ada-2*.png', { timeout: 5000 });
        await click(page, 'avatar-change');
        await asked;
        const pixel = async () => {
          const box = await page.locator('[data-testid="avatar-ada"]').boundingBox();
          return centerColour(await page.screenshot({ clip: { x: box.x + box.width / 2 - 2, y: box.y + box.height / 2 - 2, width: 4, height: 4 } }));
        };
        for (let check = 0; check < 4; check += 1) {
          equal([await shown('avatar-ada-image'), await page.locator('[data-testid="avatar-ada-fallback"]').count(), await pixel()], [true, 0, [51, 102, 153]], `the image, the fallback and the colour drawn, check ${check} while the next source loads`);
          await page.waitForTimeout(200);
        }
        release();
        const loaded = async () => [await page.locator('[data-testid="last-action"]').textContent(), await pixel()];
        for (let tries = 0; tries < 50 && !isDeepStrictEqual(await loaded(), ['ada: loaded', [220, 0, 0]]); tries += 1) await page.waitForTimeout(100);
        equal(await loaded(), ['ada: loaded', [220, 0, 0]], 'the status and the colour drawn once the next source loaded');
      } finally {
        release();
      }
    },
  },
];
