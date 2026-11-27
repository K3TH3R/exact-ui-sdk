import { readFileSync } from 'node:fs';
const { sets, bind } = JSON.parse(readFileSync(new URL('./bind.json', import.meta.url), 'utf8'));
const b = (k, slot) => bind[`${k}:${slot}`];
const key = async (s, key, code) => { await s.carrierCall('Input.dispatchKeyEvent', { type: 'rawKeyDown', key, code: key, windowsVirtualKeyCode: code }); await s.carrierCall('Input.dispatchKeyEvent', { type: 'keyUp', key, code: key, windowsVirtualKeyCode: code }); await s.wait(48); };
export default [
  {
    name: 'ImageCropper, FrameImageCropper, FrameImageCropperClock, ImageCropperZoom, ImageCropperRotate, ImageCropperFlip, ImageCropperGrid and ImageCropperPreview build and run around a root caller whose 86 actions, 85 of them bound to a part or the clock, are named as callers name theirs, such as e, next, value, frame, step, press and performanceNow, beside states named round, max, floor, parseNumber and the parts\' own words',
    async run(s) {
      await s.carrierCall('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
      const wrong = [];
      const expect = async (what, name, reason) => { if (!name) return; const got = await s.text('heard'); if (got !== `${name} ${reason}`) wrong.push(`${what}: ${got}, expected ${name} ${reason}`); };
      for (let k = 0; k < sets; k += 1) {
        await s.until(async () => (await s.attribute(`c${k}-selection`, 'aria-valuetext')) !== null && (await s.attribute(`f${k}-selection`, 'aria-valuetext')) !== null, true, `set ${k} loaded`);
        await s.focus(`c${k}-selection`);
        await key(s, 'ArrowRight', 39);
        await expect(`c${k} key commit`, b(k, 'commit'), 'step-key');
        await s.focus(`c${k}-handle-se`);
        await key(s, 'ArrowLeft', 37);
        await expect(`c${k} handle commit`, b(k, 'commit'), 'step-key');
        await s.focus(`f${k}-selection`);
        await key(s, 'ArrowRight', 39);
        await expect(`f${k} key commit`, b(k, 'fcommit'), 'step-key');
        const box = await s.boxOf(`f${k}-viewport`);
        await s.carrierCall('Input.dispatchMouseEvent', { type: 'mouseWheel', x: box.x + 100, y: box.y + 100, deltaX: 0, deltaY: -40 });
        await s.wait(16);
        await expect(`f${k} wheel change`, b(k, 'fchange'), 'wheel');
        await s.wait(400);
        await expect(`f${k} wheel commit`, b(k, 'fcommit'), 'wheel');
        await s.evaluate(`((el) => { el.value = '2'; el.dispatchEvent(new Event('input', { bubbles: true })); })(document.querySelector('[data-testid="c${k}-zoom"]'))`);
        await s.wait(32);
        await expect(`c${k} zoom change`, b(k, 'zchange'), 'zoom-input');
        await s.evaluate(`document.querySelector('[data-testid="c${k}-zoom"]').dispatchEvent(new Event('change', { bubbles: true }))`);
        await s.wait(32);
        await expect(`c${k} zoom commit`, b(k, 'zcommit'), 'zoom-input');
        await s.tap(`c${k}-rotate`);
        await s.wait(32);
        await expect(`c${k} rotate commit`, b(k, 'rcommit'), 'rotate-press');
        await s.tap(`c${k}-flip`);
        await s.wait(32);
        await expect(`c${k} flip commit`, b(k, 'xcommit'), 'flip-press');
        if (!(await s.visible(`c${k}-preview`))) wrong.push(`c${k} preview not shown`);
      }
      s.equal(wrong, [], 'what the caller heard');
    },
  },
];
