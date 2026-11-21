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

export default [
  {
    name: 'Avatar exposes a loaded image by its alt text and a fallback by its text, hides a failed image, and has no findings',
    async run({ tap, realWait, wait, ax, exposed, elements, findings, attribute, equal }) {
      await tap('page-avatar');
      await realWait(400);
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
    async run({ tap, latency, realWait, exposed, elements, findings, attribute, evaluate, equal }) {
      await latency(3000);
      await tap('page-avatar');
      await realWait(200);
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
    async run({ tap, latency, realWait, wait, exposed, attribute, evaluate, text, boxOf, carrierCall, equal }) {
      const pixel = async () => {
        const box = await boxOf('avatar-ada');
        const shot = await carrierCall('Page.captureScreenshot', { format: 'png', clip: { x: box.x + box.width / 2 - 2, y: box.y + box.height / 2 - 2, width: 4, height: 4, scale: 1 } });
        return centerColour(Buffer.from(shot.data, 'base64'));
      };
      await tap('page-avatar');
      await realWait(400);
      await wait(20);
      equal(await evaluate(`performance.getEntriesByType('resource').filter((entry) => entry.name.endsWith('/assets/avatars/ada.png')).length`), 1, 'the requests for ada.png once it showed');
      await latency(1500);
      await tap('avatar-change');
      for (const after of [100, 400, 800]) {
        await realWait(after === 100 ? 100 : after / 2);
        equal([await exposed('avatar-ada-image'), await exposed('avatar-ada-fallback'), await attribute('avatar-ada-image', 'src'), await pixel()], [true, false, 'assets/avatars/ada-2.png', [51, 102, 153]], `the image, the fallback, the source and the colour drawn about ${after} ms after Change image`);
      }
      await realWait(1500);
      await wait(20);
      equal([await text('last-action'), await pixel()], ['ada: loaded', [220, 0, 0]], 'the status and the colour drawn once the next source loaded');
      await tap('avatar-remove');
      await realWait(100);
      await wait(20);
      equal([await exposed('avatar-ada-image'), await exposed('avatar-ada-fallback')], [false, true], 'the image and the fallback once the image was removed');
      await tap('avatar-next');
      await realWait(300);
      equal([await exposed('avatar-ada-image'), await exposed('avatar-ada-fallback')], [false, true], 'the image and the fallback while a source given after the removal loads');
      await realWait(1800);
      await wait(20);
      equal([await exposed('avatar-ada-image'), await exposed('avatar-ada-fallback'), await pixel()], [true, false, [0, 0, 220]], 'the image, the fallback and the colour drawn once that source loaded');
    },
  },
  {
    name: 'AvatarDelayed renders no fallback at first, shows it once its delay passes while its image still loads or after it failed, never for an image that loads first, and leaves the other avatars as upstream exposes them',
    async run({ tap, carrierCall, realWait, wait, count, elements, exposed, findings, equal }) {
      await carrierCall('Network.enable', {});
      await carrierCall('Network.emulateNetworkConditionsByRule', { offline: false, matchedNetworkConditions: [{ urlPattern: 'http://127.0.0.1:*/*/assets/avatars/slow.png', latency: 10000, downloadThroughput: -1, uploadThroughput: -1 }] });
      const shown = async () => {
        const out = [];
        for (const id of ['delayed-katherine', 'delay-0', 'delay-300', 'delay-1000', 'delay-loaded', 'delay-late']) if (await count(`[data-testid="${id}-fallback"]`)) out.push(id);
        return out;
      };
      await tap('page-avatar-delays');
      equal(await shown(), ['delay-0'], 'the fallbacks rendered as the page first renders, before the clock moves');
      await realWait(400);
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
      await tap('delay-late-add');
      await realWait(400);
      await wait(20);
      equal(await shown(), ['delayed-katherine', 'delay-0', 'delay-300', 'delay-1000'], 'the fallbacks once the late image loaded');
      equal([await exposed('delay-loaded-image'), await exposed('delay-late-image')], [true, true], 'the fast and the late images in the accessibility tree');
      equal(await findings(), [], 'findings once every delay passed');
    },
  },
  {
    name: 'AvatarDelayed whose image loaded keeps it while a new source loads, shows its fallback at once when its image breaks or its source is removed, and shows a new image once it loads',
    async run({ tap, carrierCall, realWait, wait, count, exposed, evaluate, equal }) {
      await carrierCall('Network.enable', {});
      await carrierCall('Network.emulateNetworkConditionsByRule', { offline: false, matchedNetworkConditions: [{ urlPattern: 'http://127.0.0.1:*/*/assets/avatars/slow.png', latency: 10000, downloadThroughput: -1, uploadThroughput: -1 }] });
      const card = async () => [await exposed('delay-sources-image'), await count('[data-testid="delay-sources-fallback"]')];
      const requested = () => evaluate(`document.querySelector('[data-testid="delay-sources-image"]').getAttribute('src')`);
      const loadedNow = async () => { await realWait(400); await wait(20); };
      await tap('page-avatar-delays');
      await loadedNow();
      await wait(700);
      equal(await card(), [true, 0], 'the image and the fallback once the image loaded and the delay passed');
      await tap('delay-sources-slow');
      await wait(20);
      equal([await requested(), ...(await card())], ['assets/avatars/slow.png', true, 0], 'the source asked for, the image and the fallback while a slow new source loads');
      await tap('delay-sources-ada');
      await loadedNow();
      equal(await card(), [true, 0], 'the image and the fallback once Ada\'s image loaded again');
      await tap('delay-sources-remove');
      await wait(20);
      equal(await card(), [false, 1], 'the image and the fallback once the loaded image\'s source was removed');
      await tap('delay-sources-ada');
      await loadedNow();
      equal(await card(), [true, 0], 'the image and the fallback once a new image loaded');
      await tap('delay-sources-break');
      await loadedNow();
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
    async run({ tap, realWait, wait, largestText, equal }) {
      await tap('page-avatar');
      await realWait(400);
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
      await page.route('**/assets/avatars/ada-2.png', async (route) => { await held; await route.continue(); });
      try {
        await click(page, 'page-avatar');
        const firstLoaded = async () => [await page.locator('[data-testid="avatar-ada-image"]').isVisible(), await page.locator('[data-testid="avatar-ada-fallback"]').count()];
        for (let tries = 0; tries < 50 && !isDeepStrictEqual(await firstLoaded(), [true, 0]); tries += 1) await page.waitForTimeout(100);
        const shown = (testId) => page.locator(`[data-testid="${testId}"]`).isVisible();
        equal([await shown('avatar-ada-image'), await page.locator('[data-testid="avatar-ada-fallback"]').count(), await shown('avatar-grace-fallback'), await shown('avatar-alan-fallback')], [true, 0, true, true], 'the loaded image, its fallback, and the fallbacks of the missing and the empty images');
        const asked = page.waitForRequest('**/assets/avatars/ada-2.png', { timeout: 5000 });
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
