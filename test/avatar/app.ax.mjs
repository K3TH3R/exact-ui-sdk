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
      await page.route('**/assets/avatars/ada-2.png', async (route) => { await new Promise((resolve) => setTimeout(resolve, 1500)); await route.continue(); });
      await click(page, 'page-avatar');
      await page.waitForTimeout(500);
      const shown = (testId) => page.locator(`[data-testid="${testId}"]`).isVisible();
      equal([await shown('avatar-ada-image'), await page.locator('[data-testid="avatar-ada-fallback"]').count(), await shown('avatar-grace-fallback'), await shown('avatar-alan-fallback')], [true, 0, true, true], 'the loaded image, its fallback, and the fallbacks of the missing and the empty images');
      await click(page, 'avatar-change');
      const pixel = async () => {
        const box = await page.locator('[data-testid="avatar-ada"]').boundingBox();
        return centerColour(await page.screenshot({ clip: { x: box.x + box.width / 2 - 2, y: box.y + box.height / 2 - 2, width: 4, height: 4 } }));
      };
      for (let check = 0; check < 4; check += 1) {
        equal([await shown('avatar-ada-image'), await page.locator('[data-testid="avatar-ada-fallback"]').count(), await pixel()], [true, 0, [51, 102, 153]], `the image, the fallback and the colour drawn, check ${check} while the next source loads`);
        await page.waitForTimeout(200);
      }
      await page.waitForTimeout(1200);
      equal([await page.locator('[data-testid="last-action"]').textContent(), await pixel()], ['ada: loaded', [220, 0, 0]], 'the status and the colour drawn once the next source loaded');
    },
  },
];
