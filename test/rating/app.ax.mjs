import { readFileSync } from 'node:fs';

const CORPUS = JSON.parse(readFileSync(new URL('./rating-corpus.json', import.meta.url), 'utf8'));
const CODES = { ArrowUp: 38, ArrowDown: 40, ArrowLeft: 37, ArrowRight: 39, Enter: 13, ' ': 32 };

const key = async (s, name) => {
  const code = name === ' ' ? 'Space' : name;
  await s.carrierCall('Input.dispatchKeyEvent', { type: name === ' ' ? 'keyDown' : 'rawKeyDown', key: name, code, windowsVirtualKeyCode: CODES[name], ...(name === ' ' ? { text: ' ' } : {}) });
  await s.carrierCall('Input.dispatchKeyEvent', { type: 'keyUp', key: name, code, windowsVirtualKeyCode: CODES[name] });
  await s.wait(0);
};
const fills = (s, id) => s.evaluate(`[1, 2, 3, 4, 5].map((n) => { const el = document.querySelector('[data-testid="${id}-fill-' + n + '"]'); return el ? parseFloat(el.style.width) / 100 : null; })`);
const checked = (s, id) => s.evaluate(`[...document.querySelectorAll('[data-testid="${id}"] [role="radio"][aria-checked="true"]')].map((el) => el.getAttribute('aria-label'))`);
const radio = (id, score) => `${id}-radio-${score}`;
const clickAt = async (s, testId) => {
  const box = await s.boxOf(testId);
  await s.mouseClickAt(box.x + box.width / 2, box.y + box.height / 2);
};

export default [
  {
    name: 'Rating Quality checks 3 stars at first, with the first three stars full',
    async run(s) {
      await s.tap('page-rating');
      s.equal([await checked(s, 'quality'), await fills(s, 'quality')], [['3 stars'], [1, 1, 1, 0, 0]], 'the checked radios and the fills');
      s.equal((await s.ax(radio('quality', 3)))?.states?.checked ?? null, true, 'whether Chrome exposes 3 stars checked');
    },
  },
  {
    name: 'Rating a click on 4 stars checks it, reports 4 and fills four stars',
    async run(s) {
      await s.tap('page-rating');
      await clickAt(s, radio('quality', 4));
      s.equal([await checked(s, 'quality'), await s.statusText('Last action'), await fills(s, 'quality')], [['4 stars'], '4', [1, 1, 1, 1, 0]], 'the checked radios, the last action and the fills');
    },
  },
  {
    name: 'Rating a click on 2.5 stars of Value for money checks it and fills half the third star',
    async run(s) {
      await s.tap('page-rating');
      await clickAt(s, radio('value', 2.5));
      s.equal([await checked(s, 'value'), await fills(s, 'value')], [['2.5 stars'], [1, 1, 0.5, 0, 0]], 'the checked radios and the fills');
    },
  },
  {
    name: 'Rating a second click on 2 stars clears Value for money, while a click on Quality\'s checked 3 stars keeps it',
    async run(s) {
      await s.tap('page-rating');
      await clickAt(s, radio('value', 2));
      await clickAt(s, radio('value', 2));
      s.equal([await checked(s, 'value'), await fills(s, 'value')], [[], [0, 0, 0, 0, 0]], 'Value for money\'s checked radios and fills after two clicks on 2 stars');
      await clickAt(s, radio('quality', 3));
      s.equal(await checked(s, 'quality'), ['3 stars'], 'Quality\'s checked radios after a click on 3 stars');
    },
  },
  {
    name: 'Rating whose caller refuses 4 keeps 3 stars after a click on 4 stars',
    async run(s) {
      await s.tap('page-rating-cancel');
      await clickAt(s, radio('quality', 4));
      s.equal(await checked(s, 'quality'), ['3 stars'], 'the checked radios');
    },
  },
  {
    name: 'Rating Rate five checks 5 stars from outside',
    async run(s) {
      await s.tap('page-rating');
      await s.tap('rating-rate-five');
      s.equal(await checked(s, 'quality'), ['5 stars'], 'the checked radios');
    },
  },
  {
    name: 'Rating a pointer over 3.5 stars previews it, and moving away shows the score again',
    async run(s) {
      await s.tap('page-rating');
      await s.hover(radio('value', 3.5));
      s.equal(await fills(s, 'value'), [1, 1, 1, 0.5, 0], 'the fills with the pointer over 3.5 stars');
      await s.hover('rating-save');
      s.equal(await fills(s, 'value'), [0, 0, 0, 0, 0], 'the fills with the pointer over Save');
    },
  },
  {
    name: 'Rating a touch on 2 stars checks it without a preview left behind',
    async run(s) {
      await s.tap('page-rating');
      await s.touchTap(radio('value', 2));
      s.equal([await checked(s, 'value'), await fills(s, 'value')], [['2 stars'], [1, 1, 0, 0, 0]], 'the checked radios and the fills after a touch');
    },
  },
  {
    name: 'Rating Tab lands on the checked 3 stars, and the next Tab leaves for After',
    async run(s) {
      await s.tap('page-rating');
      await s.focus('rating-before');
      await s.keyAtPage('Tab');
      s.equal(await s.focusedId(), radio('quality', 3), 'the focus after Tab');
      await s.keyAtPage('Tab');
      s.equal(await s.focusedId(), 'rating-after', 'the focus after a second Tab');
    },
  },
  {
    name: 'Rating arrow keys change Quality by a step and stop at the ends',
    async run(s) {
      await s.tap('page-rating');
      await s.focus(radio('quality', 3));
      await key(s, 'ArrowRight');
      s.equal([await checked(s, 'quality'), await s.statusText('Last action')], [['4 stars'], '4'], 'the checked radios and the last action after ArrowRight');
      await key(s, 'ArrowRight');
      await key(s, 'ArrowRight');
      s.equal([await checked(s, 'quality'), await s.focusedId()], [['5 stars'], radio('quality', 5)], 'the checked radios and the focus after two more');
      await key(s, 'ArrowLeft');
      s.equal(await checked(s, 'quality'), ['4 stars'], 'the checked radios after ArrowLeft');
      await key(s, 'Enter');
      s.equal(await checked(s, 'quality'), ['4 stars'], 'the checked radios after Enter');
    },
  },
  {
    name: 'Rating Space on the checked 2 stars clears Value for money',
    async run(s) {
      await s.tap('page-rating');
      await clickAt(s, radio('value', 1.5));
      await key(s, 'ArrowRight');
      s.equal(await checked(s, 'value'), ['2 stars'], 'the checked radios after ArrowRight from 1.5 stars');
      await key(s, ' ');
      s.equal(await checked(s, 'value'), [], 'the checked radios after Space');
    },
  },
  {
    name: 'Rating read-only Average is one image named Average rating: 4.2 out of 5, with no radios, filling four stars and a fifth of the fifth',
    async run(s) {
      await s.tap('page-rating');
      const average = await s.ax('average');
      s.equal([average?.role, average?.name], ['image', 'Average rating: 4.2 out of 5'], 'the role and name Chrome exposes');
      s.equal([await s.count('[data-testid="average"] [role="radio"]'), await fills(s, 'average')], [0, [1, 1, 1, 1, 0.2]], 'its radios and fills');
    },
  },
  {
    name: 'Rating radios are named by their scores and split their star, 2.5 stars taking the first half of the third',
    async run(s) {
      await s.tap('page-rating');
      const half = await s.boxOf(radio('value', 2.5));
      const star = await s.boxOf('value-item-3');
      s.equal([await s.attribute(radio('value', 1), 'aria-label'), await s.attribute(radio('value', 2.5), 'aria-label'), await s.attribute(radio('quality', 1), 'aria-label')], ['1 star', '2.5 stars', '1 star'], 'the names of radios 1, 2.5 and Quality\'s 1');
      s.equal([Math.round(half.x - star.x), Math.round(half.width * 2 - star.width)], [0, 0], 'the 2.5 radio\'s left edge and twice its width against the third star\'s');
    },
  },
  {
    name: 'Rating helpers give the scores inside each star and in the whole rating',
    async run(s) {
      await s.tap('page-rating-helpers');
      s.equal(await s.text('rating-helpers'), '3 2.5,3 0.5,1,1.5,2,2.5,3', 'ratingItemValues of the third star by whole and half steps, and ratingScores of three half stars');
    },
  },
  {
    name: 'Rating Save shows the scores its caller holds, quality=3, then quality=3&value=2.5, and Reset returns Quality to 3 stars',
    async run(s) {
      await s.tap('page-rating');
      await s.tap('rating-save');
      s.equal(await s.statusText('Submitted'), 'quality=3', 'what Save shows at first');
      await clickAt(s, radio('value', 2.5));
      await s.tap('rating-save');
      s.equal(await s.statusText('Submitted'), 'quality=3&value=2.5', 'what Save shows after 2.5 stars');
      await clickAt(s, radio('quality', 5));
      await s.tap('rating-reset');
      s.equal(await checked(s, 'quality'), ['3 stars'], 'Quality\'s checked radios after Reset');
    },
  },
  {
    name: 'Rating disabled is aria-disabled, takes no focus from Tab and no check from a click, and Save shows nothing',
    async run(s) {
      await s.tap('page-rating-disabled');
      s.equal(await s.attribute('quality', 'aria-disabled'), 'true', 'Quality\'s aria-disabled');
      await clickAt(s, radio('quality', 5));
      s.equal([await checked(s, 'quality'), await s.focusedId()], [['3 stars'], null], 'the checked radios and the focus after a click on 5 stars');
      await s.focus('rating-before');
      await s.keyAtPage('Tab');
      s.equal(await s.focusedId(), 'rating-after', 'the focus after Tab from Before');
      await s.tap('rating-save');
      s.equal(await s.statusText('Submitted'), '', 'what Save shows');
    },
  },
  {
    name: 'Rating page exposes Quality and Value for money as radio groups of named radios and Average as an image, with no findings',
    async run(s) {
      await s.tap('page-rating');
      const all = await s.elements();
      const quality = all.find((element) => element.testId === 'quality' && element.via === 'self');
      const value = all.find((element) => element.testId === 'value' && element.via === 'self');
      s.equal([quality?.role, quality?.name, value?.role, value?.name], ['radiogroup', 'Quality', 'radiogroup', 'Value for money'], 'the groups');
      s.equal(all.filter((element) => element.role === 'radio').length, 15, 'the radios: five for Quality and ten for Value for money');
      s.equal(await s.findings(), [], 'findings');
    },
  },
  {
    name: 'Rating right to left: ArrowLeft raises Quality, and a half star fills from the right',
    async run(s) {
      await s.tap('page-rating-rtl');
      await s.focus(radio('quality', 3));
      await key(s, 'ArrowLeft');
      s.equal(await checked(s, 'quality'), ['4 stars'], 'the checked radios after ArrowLeft');
      await clickAt(s, radio('value', 2.5));
      const fill = await s.boxOf('value-fill-3');
      const star = await s.boxOf('value-item-3');
      s.equal([await checked(s, 'value'), Math.round(fill.x + fill.width - (star.x + star.width)), Math.round(fill.width * 2 - star.width)], [['2.5 stars'], 0, 0], 'the checked radios, and the third star\'s fill against its right edge and half its width');
    },
  },
  {
    name: 'Rating focus, tab stop, checked radio, fills, previews and reported scores follow upstream\'s rating over every event sequence in the recorded corpus',
    async run(s) {
      await s.tap('page-rating-corpus');
      await s.evaluate(`((el, value) => { el.value = value; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="rating-corpus"]'), ${JSON.stringify(CORPUS.cases.map((row) => row.slice(0, 3).join(';')).join('\n'))})`);
      await s.evaluate(`addEventListener('keydown', (event) => { window.__prevented = event.defaultPrevented; })`);
      const read = (i, max) => s.evaluate(`(() => {
        const row = document.querySelector('[data-testid="corpus-${i}"]');
        const prefix = 'corpus-${i}-radio-';
        const key = (el) => el.dataset.testid.slice(prefix.length);
        const active = document.activeElement;
        return [
          document.querySelector('[data-testid="corpus-${i}-asks"]').textContent,
          document.querySelector('[data-testid="corpus-${i}-last"]').textContent,
          active && row.contains(active) && active.dataset.testid?.startsWith(prefix) ? key(active) : '',
          [...row.querySelectorAll('[role="radio"][tabindex="0"]')].map(key).join('+'),
          [...row.querySelectorAll('[role="radio"][aria-checked="true"]')].map(key).join('+'),
          Array.from({ length: ${max} }, (_, n) => Number((parseFloat(document.querySelector('[data-testid="corpus-${i}-fill-' + (n + 1) + '"]').style.width) / 100).toFixed(4))).join('+'),
          window.__prevented ? '1' : '0',
        ];
      })()`);
      const mismatches = [];
      for (const [i, row] of CORPUS.cases.entries()) {
        const max = Number(row[0].split(':')[0]);
        const events = row[3].split(',');
        const expected = row[4].split(',');
        let asks = '0';
        let pointerOn = null;
        const got = [];
        const inView = () => s.evaluate(`document.querySelector('[data-testid="corpus-${i}"]').scrollIntoView({ block: 'center' })`);
        await inView();
        for (const event of events) {
          const [kind, name, mods = ''] = event.split('/');
          await s.evaluate('window.__prevented = false');
          const radio = `corpus-${i}-radio-${name}`;
          if (kind === 'tab') await s.evaluate(`document.querySelector('[data-testid="corpus-${i}"] [role="radio"][tabindex="0"]')?.focus()`);
          else if (kind === 'leave') await s.focus('corpus-outside');
          else if (kind === 'h') await s.hover(radio);
          else if (kind === 'out') await s.hover('corpus-outside');
          else if (kind === 'p') { await s.hover(radio); await s.mouseClickOn(radio); }
          else if (await s.evaluate(`Boolean(document.querySelector('[data-testid="corpus-${i}"]').contains(document.activeElement))`)) {
            const key = name === 'Space' ? ' ' : name;
            const chord = { S: 'Shift', A: 'Alt', C: 'Control', M: 'Meta' }[mods];
            await s.keyAtFocus(chord ? `${chord}+${key}` : key);
          }
          if (kind === 'h' || kind === 'p') pointerOn = radio;
          if (kind === 'out') pointerOn = null;
          await inView();
          if (pointerOn && kind !== 'h' && kind !== 'p') await s.hover(pointerOn);
          const [count, last, focused, stop, checkedNow, fillsNow, prevented] = await read(i, max);
          got.push([count !== asks ? last : '-', focused, stop, checkedNow, fillsNow, kind === 'k' ? prevented : '0'].join('/'));
          asks = count;
        }
        await s.hover('corpus-outside');
        if (got.join(',') !== expected.join(',')) mismatches.push(`${row.slice(0, 4).join(';')} gave ${got.join(',')}, expected ${expected.join(',')}`);
      }
      s.equal(mismatches, [], `event sequences whose steps differ from upstream's, of ${CORPUS.cases.length}`);
    },
  },
  {
    name: 'Rating page has no layout finding at the largest text size',
    async run(s) {
      await s.tap('page-rating');
      const findings = await s.largestText('the rating page');
      s.equal(findings.filter((line) => !/^\s*clipped\s+\w+-glyph-\d+ \[[^\]]+\]: \w+-fill-\d+ cuts /.test(line)), [], 'largest text size findings on the rating page, other than a star\'s fill cutting its glyph');
    },
  },
  {
    name: 'WebKit: rating checks 4 stars on a click and 5 stars on ArrowRight',
    engine: 'webkit',
    async run({ pageAt, click, key: press, focusedId, equal }) {
      const page = await pageAt('page-rating');
      const state = (id) => page.locator(`[data-testid="${id}"]`).getAttribute('aria-checked');
      await click(page, 'quality-radio-4');
      equal(await state('quality-radio-4'), 'true', '4 stars after a click');
      await page.locator('[data-testid="quality-radio-4"]').focus();
      await press(page, 'ArrowRight');
      equal([await state('quality-radio-5'), await focusedId(page)], ['true', 'quality-radio-5'], '5 stars and the focus after ArrowRight');
    },
  },
  {
    name: 'Rating radios take the names their caller gives, the default where it gives none, and a read-only rating without a value label is named by its score',
    async run(s) {
      await s.tap('page-rating-helpers');
      s.equal([await s.attribute('named-radio-1', 'aria-label'), await s.attribute('named-radio-2', 'aria-label'), await s.attribute('named-radio-3', 'aria-label')], ['Poor', '2 stars', 'Good'], 'the names of the three radios');
      const plain = await s.ax('plain');
      s.equal([plain?.role, plain?.name], ['image', '4.2 stars'], 'the role and name of the read-only rating');
    },
  },
  {
    name: 'Rating a touch held on 3.5 stars and moved within it previews nothing while it is down',
    async run(s) {
      await s.tap('page-rating');
      const box = await s.boxOf(radio('value', 3.5));
      const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
      await s.carrierCall('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
      await s.carrierCall('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      await s.wait(16);
      await s.carrierCall('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + 2, y }] });
      await s.wait(16);
      s.equal(await fills(s, 'value'), [0, 0, 0, 0, 0], 'the fills while the touch is down');
      await s.carrierCall('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await s.wait(16);
    },
  },
  {
    name: 'Rating a pen over 3.5 stars previews it',
    async run(s) {
      await s.tap('page-rating');
      const box = await s.boxOf(radio('value', 3.5));
      await s.carrierCall('Input.dispatchMouseEvent', { type: 'mouseMoved', x: box.x + box.width / 2, y: box.y + box.height / 2, button: 'none', pointerType: 'pen' });
      await s.wait(16);
      s.equal(await fills(s, 'value'), [1, 1, 1, 0.5, 0], 'the fills with a pen over 3.5 stars');
    },
  },
  {
    name: 'Rating left to right: a half star shows the half of its glyph at its left edge',
    async run(s) {
      await s.tap('page-rating');
      await clickAt(s, radio('value', 2.5));
      const glyph = await s.boxOf('value-glyph-3');
      const star = await s.boxOf('value-item-3');
      s.equal(Math.round(glyph.x - star.x), 0, 'the third star\'s filled glyph against the star\'s left edge');
    },
  },
  {
    name: 'Rating right to left: a half star shows the half of its glyph at its right edge',
    async run(s) {
      await s.tap('page-rating-rtl');
      await clickAt(s, radio('value', 2.5));
      const glyph = await s.boxOf('value-glyph-3');
      const star = await s.boxOf('value-item-3');
      s.equal(Math.round(glyph.x + glyph.width - (star.x + star.width)), 0, 'the third star\'s filled glyph against the star\'s right edge');
    },
  },
  {
    name: 'Rating previews the radio under a held mouse as it moves, and the score again once it leaves the rating',
    async run(s) {
      await s.tap('page-rating');
      const at = async (testId) => { const box = await s.boxOf(testId); return { x: box.x + box.width / 2, y: box.y + box.height / 2 }; };
      const mouse = async (type, point, buttons) => { await s.carrierCall('Input.dispatchMouseEvent', { type, ...point, button: type === 'mouseMoved' ? 'none' : 'left', buttons, clickCount: 1 }); await s.wait(32); };
      const one = await at(radio('value', 1));
      const half = await at(radio('value', 3.5));
      const away = await at('rating-save');
      await mouse('mouseMoved', one, 0);
      await mouse('mousePressed', one, 1);
      s.equal(await fills(s, 'value'), [1, 0, 0, 0, 0], 'the fills with the mouse held on 1 star');
      await mouse('mouseMoved', half, 1);
      s.equal(await fills(s, 'value'), [1, 1, 1, 0.5, 0], 'the fills with the held mouse moved to 3.5 stars');
      await mouse('mouseMoved', away, 1);
      await mouse('mouseReleased', away, 0);
      s.equal([await fills(s, 'value'), await checked(s, 'value')], [[0, 0, 0, 0, 0], []], 'the fills and the checked radios after release over Save');
    },
  },
  {
    name: 'Rating IDs the README lists resolve as element IDs',
    async run(s) {
      await s.tap('page-rating');
      const ids = ['quality', 'quality-item-3', 'quality-fill-3', 'quality-radio-3', 'value-radio-2.5', 'average', 'average-item-5', 'average-fill-5'];
      s.equal(await s.evaluate(`${JSON.stringify(ids)}.filter((id) => !document.getElementById(id))`), [], 'documented IDs with no element');
    },
  },
  {
    name: 'Rating stars carry upstream\'s --rating-fill variable, a number from 0 to 1',
    async run(s) {
      await s.tap('page-rating');
      await clickAt(s, radio('value', 2.5));
      await s.hover('rating-save');
      const read = (id) => s.evaluate(`[1, 2, 3, 4, 5].map((n) => getComputedStyle(document.getElementById('${id}-item-' + n)).getPropertyValue('--rating-fill').trim())`);
      s.equal([await read('value'), await read('average')], [['1', '1', '0.5', '0', '0'], ['1', '1', '1', '1', '0.2']], 'the variable on each star of Value for money and Average');
    },
  },
];
