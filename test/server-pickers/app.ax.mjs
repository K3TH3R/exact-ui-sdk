import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';

const dist = () => join(process.env.EXACT_APP_DIR, 'target/web-dist');
let markup;
const rendered = async () => {
  const { pageServer } = await import(pathToFileURL(join(process.env.EXACT, 'host/web-js/render.mjs')).href);
  const page = await pageServer(dist(), undefined, () => {})('/', () => undefined);
  if (page.status !== 200) throw new Error(`the server answered ${page.status}`);
  return Buffer.from(page.body).toString();
};
const SNAP = `((root) => [...root.querySelectorAll('[id]')].filter((el) => !el.closest('[data-exact-host]') && !/^(exact|__)/.test(el.id)).map((el) => [el.id, el.localName, ...[...el.attributes].filter((a) => /^(role|tabindex|aria-.*|disabled|hidden|type|href|for|checked|open|name)$/.test(a.name)).map((a) => a.name + '=' + a.value).sort()].join(' ')))`;
const serverDoc = async (t) => `new DOMParser().parseFromString(${JSON.stringify((markup ??= await rendered()))}, 'text/html')`;
const onServer = async (t, body) => t.evaluate(`((doc) => { const $ = (id) => doc.getElementById(id); const $$ = (selector) => [...doc.querySelectorAll(selector)]; return ${body}; })(${await serverDoc(t)})`);
const inBrowser = (t, body) => t.evaluate(`(() => { const $ = (id) => document.getElementById(id); const $$ = (selector) => [...document.querySelectorAll(selector)]; return ${body}; })()`);
const lines = (all, prefix) => all.filter((line) => line.split(' ')[0].startsWith(prefix));
const changed = (from, to) => {
  const left = new Map(from.map((line) => [line.split(' ')[0], line]));
  const right = new Map(to.map((line) => [line.split(' ')[0], line]));
  return [...new Set([...left.keys(), ...right.keys()])].filter((id) => left.get(id) !== right.get(id)).map((id) => `${left.get(id) ?? id + ' (none)'} => ${right.get(id) ?? '(none)'}`);
};
const matchesBuild = async (t, prefix, expected = []) => {
  const server = lines(await t.evaluate(`${SNAP}(${await serverDoc(t)})`), prefix);
  t.equal(server.length > 0, true, `elements whose ID starts ${prefix} in the server markup`);
  t.equal(changed(server, lines(await t.evaluate(`${SNAP}(document)`), prefix)).sort(), [...expected].sort(), `what the browser's build changes in the server markup of ${prefix}`);
};
const DESCRIBE = `((el) => { let at = el.parentElement; while (at && !at.id) at = at.parentElement; return [el.localName, el.id ? '#' + el.id : '', el.dataset.testid ? '[' + el.dataset.testid + ']' : '', ' in #', at?.id ?? ''].join(''); })`;
const RECORDER = `(() => {
  window.__served = { errors: [] };
  addEventListener('error', (e) => window.__served.errors.push(String(e.message)));
  const error = console.error.bind(console);
  console.error = (...args) => { window.__served.errors.push(args.map(String).join(' ')); error(...args); };
  document.addEventListener('readystatechange', () => {
    if (document.readyState !== 'interactive') return;
    window.__served.parsed = ${SNAP}(document);
    window.__served.boxes = Object.fromEntries([...document.querySelectorAll('[id]')].map((el) => { const r = el.getBoundingClientRect(); return [el.id, [r.left, r.top, r.width, r.height]]; }));
    window.__served.marked = [...document.body.querySelectorAll('*')];
    window.__served.described = window.__served.marked.map(${DESCRIBE});
    for (const el of window.__served.marked) el.__fromServer = true;
  });
})()`;
const KEYS = { ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, Enter: 13, ' ': 32, Home: 36, End: 35, PageDown: 34, PageUp: 33, Escape: 27, Tab: 9 };
const codeOf = (key) => (key.length === 1 ? `Key${key.toUpperCase()}` : key);
const keyCodeOf = (key) => KEYS[key] ?? key.toUpperCase().charCodeAt(0);
function allocatePort() {
  return new Promise((resolve, reject) => {
    const srv = createServer();
    srv.once('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      srv.close((err) => (err ? reject(err) : resolve(port)));
    });
  });
}
async function startServer() {
  const port = await allocatePort();
  const child = spawn(process.execPath, [join(process.env.EXACT, 'host/web-js/render.mjs'), dist(), '--serve', '--port', String(port)], { stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  let exited = null;
  child.stdout.on('data', (d) => { out += d; });
  child.stderr.on('data', (d) => { out += d; });
  child.once('exit', (code, signal) => { exited = { code, signal }; });
  for (let i = 0; i < 300 && !out.includes(`:${port}/`) && !exited; i += 1) await sleep(100);
  if (!out.includes(`:${port}/`)) {
    child.kill();
    throw new Error(`render.mjs --serve failed to listen on :${port} (exited=${JSON.stringify(exited)}): ${out.trim()}`);
  }
  return { child, url: `http://127.0.0.1:${port}/` };
}
function evaluator(carrierCall) {
  return async (expression) => {
    const r = await carrierCall('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result?.value;
  };
}
async function ready(ev, url, agent) {
  const check = `location.href === ${JSON.stringify(url)} && document.readyState === "complete" && typeof window.exact === "object" && ${agent ? 'typeof exact.agentSettled === "function"' : 'true'}`;
  for (let i = 0; i < 300; i += 1) {
    if ((await ev(check).catch(() => false)) === true) return;
    await sleep(100);
  }
  throw new Error(`page did not become ready at ${url}`);
}
function inputs(carrierCall, ev) {
  const at = (id) => ev(`(() => { const el = document.getElementById(${JSON.stringify(id)}); el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
  const send = (type, key, extra) => carrierCall('Input.dispatchKeyEvent', { type, key, code: codeOf(key), windowsVirtualKeyCode: keyCodeOf(key), ...extra });
  return {
    key: async (key, modifiers = 0) => { await send('rawKeyDown', key, { modifiers }); await send('keyUp', key, { modifiers }); await sleep(150); },
    type: async (text) => { for (const ch of text) { await send('keyDown', ch, { text: ch }); await send('keyUp', ch, {}); } await sleep(250); },
    press: async (id) => { const [x, y] = await at(id); for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await carrierCall('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 }); await sleep(250); },
    hover: async (id, ms) => { await carrierCall('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1, y: 1 }); const [x, y] = await at(id); await carrierCall('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }); await sleep(ms); },
    focus: async (id) => { await ev(`document.getElementById(${JSON.stringify(id)}).focus()`); await sleep(100); },
  };
}
function reads(ev) {
  return {
    ev,
    q: (body) => ev(`(() => { const $ = (id) => document.getElementById(id); const $$ = (selector) => [...document.querySelectorAll(selector)]; return ${body}; })()`),
    focused: () => ev('document.activeElement?.id ?? null'),
    wait: (ms) => sleep(ms),
    parsed: () => ev('window.__served.parsed'),
    moved: (ids) => ev(`${JSON.stringify(ids)}.map((id) => { const r = document.getElementById(id).getBoundingClientRect(); return Math.max(...[r.left, r.top, r.width, r.height].map((v, i) => Math.abs(v - window.__served.boxes[id][i]))); })`),
    now: () => ev(`${SNAP}(document)`),
    rebuilt: () => ev(`[...(document.getElementById('exact-root') ?? document.body).querySelectorAll('*')].filter((el) => !el.__fromServer && !el.closest('[data-exact-host]')).map(${DESCRIBE})`),
    detached: () => ev('window.__served.described.filter((_, i) => !window.__served.marked[i].isConnected)'),
    errors: () => ev('window.__served.errors'),
  };
}
async function served(t, steps) {
  const { carrierCall, evaluate } = t;
  const home = await evaluate('location.href');
  const ev = evaluator(carrierCall);
  const { child, url } = await startServer();
  try {
    await carrierCall('Page.enable', {});
    const { identifier } = await carrierCall('Page.addScriptToEvaluateOnNewDocument', { source: RECORDER });
    await carrierCall('Page.navigate', { url });
    await ready(ev, url, false);
    await sleep(600);
    await carrierCall('Page.removeScriptToEvaluateOnNewDocument', { identifier });
    const page = { ...reads(ev), ...inputs(carrierCall, ev) };
    const server = await t.evaluate(`${SNAP}(${await serverDoc(t)})`);
    t.equal(changed(server, await page.parsed()), [], 'what render.mjs --serve sent, against the server markup');
    return await steps(page, server);
  } finally {
    child.kill();
    await carrierCall('Page.navigate', { url: home });
    await ready(ev, home, true);
  }
}

const open = (id) => `$(${JSON.stringify(id)}).matches(':popover-open, [open]')`;
const loadFree = (line) => line.replace(/ (aria-busy|aria-valuemax|aria-valuenow|aria-valuetext|tabindex)=.*?(?= [a-z-]+=|$)/g, '');
const cropLoaded = (line) => /^photo(-selection|-handle-[a-z]+)? /.test(line) && loadFree(line.split(' => ')[0]) === loadFree(line.split(' => ')[1] ?? '');

export default [
  {
    name: 'Server markup of Combobox shows the chosen option\'s label in the input and a chip for each chosen option, and has the roles and states of the browser\'s build',
    async run(t) {
      t.equal(await onServer(t, `[$('ship-to').getAttribute('role'), $('ship-to').getAttribute('value'), $('ship-to').getAttribute('aria-expanded'), $$('#visited-chips [role="group"]').map((el) => el.getAttribute('aria-label'))]`), ['combobox', 'France', 'false', ['Brazil', 'France']], 'the input and the chips');
      await matchesBuild(t, 'ship-to');
      await matchesBuild(t, 'visited');
    },
  },
  {
    name: 'Server markup of Autocomplete shows its text in the input, closed, and has the roles and states of the browser\'s build',
    async run(t) {
      t.equal(await onServer(t, `[$('fruit').getAttribute('role'), $('fruit').getAttribute('value'), $('fruit').getAttribute('aria-expanded')]`), ['combobox', 'Mango', 'false'], 'the input');
      await matchesBuild(t, 'fruit');
    },
  },
  {
    name: 'Server markup of Command highlights its first option and has the roles and states of the browser\'s build, apart from a shortcut written with Mod, which the browser resolves',
    async run(t) {
      t.equal(await onServer(t, `[$('commands').getAttribute('aria-activedescendant'), $$('#commands-list [aria-selected="true"]').map((el) => el.id), $('commands-option-profile').hasAttribute('aria-keyshortcuts')]`), ['commands-option-calendar', ['commands-option-calendar'], false], 'the highlight and the shortcut');
      t.equal(await t.evaluate(`document.getElementById('commands-option-profile').getAttribute('aria-keyshortcuts')`), 'Control+P', 'the shortcut once the app runs');
      await matchesBuild(t, 'commands', ['commands-option-profile div aria-disabled=false aria-selected=false role=option tabindex=-1 => commands-option-profile div aria-disabled=false aria-keyshortcuts=Control+P aria-selected=false role=option tabindex=-1', 'commands-shortcut-profile button aria-hidden=true aria-label=Profile tabindex=-1 type=button => commands-shortcut-profile button aria-hidden=true aria-keyshortcuts=Control+P aria-label=Profile tabindex=-1 type=button']);
    },
  },
  {
    name: 'Server markup of Calendar has one tab stop, on the chosen day or with none the month\'s first, names each month, marks the caller\'s today and none without one, and has the roles, tab stops and states of the browser\'s build',
    async run(t) {
      t.equal(await onServer(t, `[$$('#booking [tabindex="0"]').map((el) => el.id), $('booking-grid-0').getAttribute('aria-label'), $$('#booking [aria-current="date"]').map((el) => el.id), $('booking-day-2026-10-20').getAttribute('aria-selected')]`), [['booking-day-2026-10-20'], 'October 2026', ['booking-day-2026-10-01'], 'true'], 'the tab stop, the month, today and the chosen day');
      t.equal(await onServer(t, `[$$('#trip [tabindex="0"]').map((el) => el.id), $$('#trip [aria-current="date"]').length, $$('#trip [role="grid"]').map((el) => el.getAttribute('aria-label'))]`), [['trip-day-2026-10-01'], 0, ['October 2026', 'November 2026']], 'with nothing chosen and no today, the first day of two months');
      await matchesBuild(t, 'booking');
      await matchesBuild(t, 'trip');
    },
  },
  {
    name: 'Server markup of DateInput and TimeInput shows each segment\'s value, and has the roles and states of the browser\'s build',
    async run(t) {
      t.equal(await onServer(t, `[['start-month', 'start-day', 'start-year', 'time-hour', 'time-minute', 'time-dayPeriod'].map((id) => $(id).getAttribute('value')), $('start').getAttribute('aria-label'), $('time').getAttribute('aria-label')]`), [['11', '02', '2026', '02', '30', 'PM'], 'Start date', 'Meeting time'], 'the segments and the groups\' names');
      await matchesBuild(t, 'start');
      await matchesBuild(t, 'time');
    },
  },
  {
    name: 'Server markup of DatePicker shows the date in its input, names its trigger by the date, and has the roles, tab stops and states of the browser\'s build',
    async run(t) {
      t.equal(await onServer(t, `[$('due-input').getAttribute('value'), $('due-trigger').getAttribute('aria-label'), $('due-trigger').getAttribute('aria-expanded'), $$('#due-content [tabindex="0"]').map((el) => el.id)]`), ['10/21/2026', 'Choose date, Oct 21, 2026', 'false', ['due-calendar-day-2026-10-21']], 'the input, the trigger and the calendar\'s tab stop');
      await matchesBuild(t, 'due');
    },
  },
  {
    name: 'Server markup of ImageCropper is busy with its image and no crop, out of the tab order, until the image loads, with the parts of the browser\'s build',
    async run(t) {
      t.equal(await onServer(t, `[$('photo').getAttribute('aria-busy'), $$('#photo img').some((img) => img.getAttribute('src')?.startsWith('data:image/svg+xml')), $('photo-selection').style.display, $('photo-selection').getAttribute('tabindex')]`), ['true', true, 'none', '-1'], 'the busy state, the image and the hidden crop, out of the tab order');
      const server = lines(await t.evaluate(`${SNAP}(${await serverDoc(t)})`), 'photo');
      t.equal(changed(server, lines(await t.evaluate(`${SNAP}(document)`), 'photo')).filter((line) => !cropLoaded(line)), [], 'what the browser\'s build changes in the cropper\'s server markup, apart from the busy state, the crop\'s values and its handles\' tab stops, which wait for the image');
    },
  },
  {
    name: 'Server markup of ColorPicker draws its parts at the value, the hue slider at its hue, and has the roles, tab stops and states of the browser\'s build',
    async run(t) {
      t.equal(await onServer(t, `[Math.round(Number($('brand-hue-thumb').getAttribute('aria-valuenow'))), $('brand-area').style.backgroundImage.includes('linear-gradient'), $('brand-input').getAttribute('value'), $$('#brand-picker [tabindex="0"]').map((el) => el.id)]`), [199, true, '#0ea5e9', ['brand-area-thumb', 'brand-hue-thumb']], 'the hue, the area, the input and the tab stops');
      await matchesBuild(t, 'brand');
    },
  },
  {
    name: 'Server pickers page served by render.mjs --serve: the browser takes it over keeping every element and the markup\'s roles and states, and each field, list, calendar, cropper and picker then works',
    async run(t) {
      await served(t, async (page, server) => {
        t.equal([await page.rebuilt(), await page.detached()], [['img[photo-image] in #photo-viewport'], ['img[photo-image] in #photo-viewport']], 'elements built after the server\'s, and elements the server sent that are gone, with or without an ID: only the cropper\'s image, placed again once it loads');
        t.equal(changed(server, await page.now()).filter((line) => !/^commands-(option|shortcut)-profile /.test(line) && !cropLoaded(line)), [], 'what the takeover changed outside the command\'s shortcut and the cropper\'s busy state, crop values and handles\' tab stops, which wait for its image');
        await page.focus('ship-to');
        await page.q(`$('ship-to').select()`);
        await page.type('ger');
        t.equal(await page.q(`[${open('ship-to-content')}, $$('#ship-to-list [role="option"]').map((el) => el.textContent.trim())]`), [true, ['Germany']], 'typing filters the combobox');
        await page.key('Escape');
        await page.focus('fruit');
        await page.q(`$('fruit').select()`);
        await page.type('gr');
        t.equal(await page.q(`$$('#fruit-list [role="option"]').filter((el) => el.checkVisibility()).map((el) => el.textContent.trim())`), ['Grape'], 'typing suggests in the autocomplete');
        await page.key('Escape');
        await page.focus('commands');
        await page.type('bill');
        t.equal(await page.q(`$$('#commands-list [role="option"]').map((el) => el.textContent.trim())`), ['Billing'], 'typing filters the command list');
        await page.focus('booking-day-2026-10-20');
        await page.key('PageDown');
        t.equal(await page.focused(), 'booking-day-2026-11-20', 'PageDown in the calendar');
        await page.press('start-month');
        await page.key('ArrowUp');
        t.equal(await page.q(`$('start-month').value`), '12', 'ArrowUp on a date segment');
        await page.press('due-trigger');
        t.equal(await page.q(open('due-content')), true, 'the trigger opens the date picker');
        await page.key('Escape');
        t.equal(await page.q(`[$('photo').getAttribute('aria-busy'), $('photo-selection').getAttribute('aria-valuetext')]`), ['false', '240 by 240 pixels, at 80, 30'], 'the cropper once its image loads');
        await page.focus('photo-selection');
        await page.key('ArrowRight');
        t.equal(await page.q(`$('photo-selection').getAttribute('aria-valuetext')`), '240 by 240 pixels, at 81, 30', 'ArrowRight moves the crop');
        const hue = Number(await page.q(`$('brand-hue-thumb').getAttribute('aria-valuenow')`));
        await page.focus('brand-hue-thumb');
        await page.key('ArrowRight');
        t.equal(Math.round(Number(await page.q(`$('brand-hue-thumb').getAttribute('aria-valuenow')`)) - hue), 1, 'ArrowRight on the hue slider');
        const area = await page.q(`$('brand-area-thumb').getAttribute('aria-valuetext')`);
        await page.focus('brand-area-thumb');
        await page.key('ArrowLeft');
        t.equal((await page.q(`$('brand-area-thumb').getAttribute('aria-valuetext')`)) !== area, true, 'ArrowLeft on the colour area moves its thumb');
        await page.focus('brand-input');
        await page.q(`$('brand-input').setSelectionRange(1, 7)`);
        await page.type('ff0000');
        await page.key('Enter');
        t.equal(Math.round(Number(await page.q(`$('brand-hue-thumb').getAttribute('aria-valuenow')`))), 0, 'a colour typed in the input moves the hue slider');
        await page.press('time-hour');
        await page.key('ArrowUp');
        t.equal(await page.q(`$('time-hour').value`), '03', 'ArrowUp on a time segment');
        t.equal(await page.errors(), [], 'errors on the served page');
      });
    },
  },
];
