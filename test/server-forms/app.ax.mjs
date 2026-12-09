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

const named = (id) => `[$(${JSON.stringify(id)}).getAttribute('aria-labelledby').split(' ').map((l) => $(l)?.textContent.trim()).join(' '), ($(${JSON.stringify(id)}).getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean).map((d) => $(d)?.textContent.trim())]`;
const fallback = (id) => `[...$(${JSON.stringify(id)}).children].filter((el) => el.localName === 'div').map((el) => el.textContent)`;

export default [
  {
    name: 'Server markup of Field names each field by its label, describes it by its hint and an error from the server, marks that field invalid, and has the roles and states of the browser\'s build',
    async run(t) {
      t.equal(await onServer(t, `[${named('username')}, $('username').getAttribute('value'), ${named('email')}, $('email').getAttribute('aria-invalid')]`), [['Username', ['Letters and digits.']], 'ada', ['Email', ['', 'This email bounced.']], 'true'], 'the fields\' names, descriptions, value and invalid state');
      await matchesBuild(t, 'username');
      await matchesBuild(t, 'email');
    },
  },
  {
    name: 'Server markup of Button disables a disabled button natively and says so, and has the roles and states of the browser\'s build',
    async run(t) {
      t.equal(await onServer(t, `[$('delete').hasAttribute('disabled'), $('delete').getAttribute('aria-disabled'), $('save').hasAttribute('disabled')]`), [true, 'true', false], 'the disabled and the enabled button');
      await matchesBuild(t, 'save');
      await matchesBuild(t, 'delete');
    },
  },
  {
    name: 'Server markup of Label and Input names the input by its label, holds its value and its clear button, and has the roles and states of the browser\'s build',
    async run(t) {
      t.equal(await onServer(t, `[$($('website').getAttribute('aria-labelledby')).textContent.trim(), $('website').getAttribute('type'), $('website').getAttribute('value'), $('website-clear').getAttribute('aria-label')]`), ['Website', 'url', 'https://example.com', 'Clear website'], 'the input, its label and its clear button');
      await matchesBuild(t, 'website');
    },
  },
  {
    name: 'Server markup of TextareaField names the textarea, describes it by its hint and its error, marks it invalid, and has the roles and states of the browser\'s build',
    async run(t) {
      t.equal(await onServer(t, `[${named('message')}, $('message').textContent, $('message').getAttribute('aria-invalid')]`), [['Message', ['We read every note.', 'Too long. No links allowed.']], 'Hello', 'true'], 'the textarea\'s name, descriptions, text and invalid state');
      await matchesBuild(t, 'message');
    },
  },
  {
    name: 'Server markup of NumberInput shows each value formatted, a decrement at the minimum disabled, and has the roles and states of the browser\'s build',
    async run(t) {
      t.equal(await onServer(t, `[$('quantity').getAttribute('value'), $('amount').getAttribute('value'), $('quantity-decrement').hasAttribute('disabled'), $('quantity-increment').getAttribute('aria-controls')]`), ['1', '$1,234.50', true, 'quantity'], 'the values and the steppers');
      await matchesBuild(t, 'quantity');
      await matchesBuild(t, 'amount');
    },
  },
  {
    name: 'Server markup of PasswordInput renders a hidden password as a password field and a shown one as text with its toggle pressed, and has the roles and states of the browser\'s build',
    async run(t) {
      t.equal(await onServer(t, `[$('password').getAttribute('type'), $('password-toggle').getAttribute('aria-pressed'), $('recovery').getAttribute('type'), $('recovery-toggle').getAttribute('aria-pressed')]`), ['password', 'false', 'text', 'true'], 'each field\'s type and its toggle');
      await matchesBuild(t, 'password');
      await matchesBuild(t, 'recovery');
    },
  },
  {
    name: 'Server markup of Checkbox and Switch names each by its label and checks the checked one, and has the roles and states of the browser\'s build',
    async run(t) {
      t.equal(await onServer(t, `[${named('terms')}[0], $('terms').getAttribute('type'), $('terms').hasAttribute('checked'), ${named('wifi')}[0], $('wifi').getAttribute('role'), $('wifi').hasAttribute('checked')]`), ['Accept the terms', 'checkbox', false, 'Wi-Fi', 'switch', true], 'the checkbox and the switch');
      await matchesBuild(t, 'terms');
      await matchesBuild(t, 'wifi');
    },
  },
  {
    name: 'Server markup of RadioGroup names each group and radio by its label, checks the chosen radio, gives each group one name so the browser makes it one tab stop, and has the roles and states of the browser\'s build',
    async run(t) {
      t.equal(await onServer(t, `['plan', 'size'].map((g) => [$($(g).getAttribute('aria-labelledby')).textContent.trim(), $$('#' + g + ' input[type="radio"]').map((r) => [$(r.getAttribute('aria-labelledby')).textContent.trim(), r.getAttribute('name'), r.hasAttribute('checked'), r.hasAttribute('disabled')])])`), [['Plan', [['Free', 'plan', false, false], ['Pro', 'plan', true, false]]], ['Size', [['Small', 'size', false, true], ['Medium', 'size', false, false], ['Large', 'size', false, false]]]], 'the groups and their radios');
      await matchesBuild(t, 'plan');
      await matchesBuild(t, 'size');
    },
  },
  {
    name: 'Server markup of Slider names it by its label, places each thumb at its value, right to left too, with its value and tab stop, and has the roles and states of the browser\'s build',
    async run(t) {
      t.equal(await onServer(t, `['volume-thumb', 'price-thumb-0', 'price-thumb-1'].map((id) => [$(id).getAttribute('aria-valuenow'), $(id).getAttribute('tabindex'), $(id).style.left])`), [['50', '0', 'calc(50% - 10px)'], ['20', '0', 'calc(80% - 10px)'], ['80', '0', 'calc(20% - 10px)']], 'each thumb\'s value, tab stop and place');
      t.equal(await onServer(t, `$($('volume-thumb').getAttribute('aria-labelledby')).textContent.trim()`), 'Volume', 'the slider named by its label');
      await matchesBuild(t, 'volume');
      await matchesBuild(t, 'price');
    },
  },
  {
    name: 'Server markup of Rating checks the score, fills each star, and has the roles, tab stops and states of the browser\'s build',
    async run(t) {
      t.equal(await onServer(t, `[$$('#quality [role="radio"][aria-checked="true"]').map((el) => el.getAttribute('aria-label')), [1, 2, 3, 4, 5].map((n) => Number($('quality-item-' + n).style.getPropertyValue('--rating-fill'))), [1, 2, 3, 4, 5].map((n) => Number($('average-item-' + n).style.getPropertyValue('--rating-fill'))), $('average').getAttribute('aria-label'), $$('#service [role="radio"][aria-checked="true"]').length, [1, 2, 3, 4, 5].map((n) => Number($('service-item-' + n).style.getPropertyValue('--rating-fill')))]`), [['3 stars'], [1, 1, 1, 0, 0], [1, 1, 1, 1, 0.2], 'Average rating: 4.2 out of 5', 0, [0, 0, 0, 0, 0]], 'the checked score and the stars\' fill');
      await matchesBuild(t, 'quality');
      await matchesBuild(t, 'average');
      await matchesBuild(t, 'service');
    },
  },
  {
    name: 'Server markup of SegmentedControl checks the chosen item in a vertical group, and has the roles, tab stops and states of the browser\'s build',
    async run(t) {
      t.equal(await onServer(t, `[$('layout').getAttribute('aria-orientation'), $$('#layout [role="radio"][aria-checked="true"]').map((el) => el.textContent.trim())]`), ['vertical', ['List']], 'the orientation and the checked item');
      await matchesBuild(t, 'layout');
    },
  },
  {
    name: 'Server markup of Toggle and ToggleGroup has one tab stop in the group, on the pressed toggle, and the roles, tab stops and states of the browser\'s build',
    async run(t) {
      t.equal(await onServer(t, `[$$('#alignment [tabindex="0"]').map((el) => el.textContent.trim()), $('bookmark').getAttribute('aria-pressed')]`), [['Right'], 'false'], 'the group\'s tab stop and the lone toggle');
      await matchesBuild(t, 'alignment');
      await matchesBuild(t, 'bookmark');
    },
  },
  {
    name: 'Server markup of Avatar shows each fallback until its image loads, and AvatarDelayed renders no fallback at first',
    async run(t) {
      t.equal(await onServer(t, `[${fallback('ada')}, ${fallback('grace')}, ${fallback('alan')}, $('ada').querySelector('img').getAttribute('alt')]`), [['AL'], ['GH'], [], 'Ada Lovelace'], 'the fallbacks in the markup');
      await matchesBuild(t, 'ada');
    },
  },
  {
    name: 'Server markup of Progress and Meter names each by its label and gives its value, and has the roles and states of the browser\'s build',
    async run(t) {
      t.equal(await onServer(t, `['upload', 'storage'].map((id) => [$(id).getAttribute('role'), $($(id).getAttribute('aria-labelledby')).textContent.trim(), $(id).getAttribute('aria-valuenow')])`), [['progressbar', 'Uploading', '40'], ['meter', 'Storage', '40']], 'the bars\' roles, names and values');
      await matchesBuild(t, 'upload');
      await matchesBuild(t, 'storage');
    },
  },
  {
    name: 'Server markup of FileInputTrigger has its button and a file input that takes several files, in its named drop zone, and has the roles and states of the browser\'s build',
    async run(t) {
      t.equal(await onServer(t, `[$('attachments-browse-input').getAttribute('type'), $('attachments-browse-input').hasAttribute('multiple'), $('attachments-browse').textContent.trim(), $('attachments-zone').getAttribute('aria-label')]`), ['file', true, 'Browse files', 'Attachments drop zone'], 'the trigger and its zone');
      await matchesBuild(t, 'attachments');
    },
  },
  {
    name: 'Server forms page served by render.mjs --serve: the browser takes it over keeping every element and the markup\'s roles, tab stops and states, and each field and control then works',
    async run(t) {
      await served(t, async (page, server) => {
        for (let i = 0; i < 30 && !(await page.q(`Boolean($$('[data-testid="alan-fallback"]').length)`)); i += 1) await page.wait(100);
        t.equal([await page.rebuilt(), await page.detached()], [['div[alan-fallback] in #alan'], ['div[ada-fallback] in #ada']], 'elements built after the server\'s, and elements the server sent that are gone, with or without an ID: only the avatars\' fallbacks, one gone once its image loads, one shown once its delay passes');
        t.equal(changed(server, await page.now()), [], 'what the takeover changed');
        t.equal(await page.q(`$('email-error').checkVisibility()`), true, 'the error from the server shown');
        t.equal(await page.q(`[${fallback('ada')}, $('ada').querySelector('img').checkVisibility({ opacityProperty: true }), [...$('grace').children].find((el) => el.localName === 'div').checkVisibility()]`), [[], true, true], 'a loaded image replaces its fallback, and a missing one keeps it');
        await page.focus('username');
        await page.key('End');
        await page.type('x');
        t.equal(await page.q(`$('username').value`), 'adax', 'typing in a field');
        await page.press('save');
        t.equal(await page.q(`$$('[data-testid="last"]')[0].textContent`), 'submitted', 'a press on a button');
        await page.press('website-clear');
        t.equal(await page.q(`$('website').value`), '', 'the clear button empties its input');
        await page.press('quantity-increment');
        t.equal(await page.q(`$('quantity').value`), '2', 'the increment button');
        await page.press('password-toggle');
        t.equal(await page.q(`$('password').getAttribute('type')`), 'text', 'the password toggle shows the password');
        await page.focus('plan-pro');
        await page.key('Tab');
        t.equal(await page.focused(), 'size-medium', 'Tab from one radio group to the first enabled radio of the next, with nothing checked');
        await page.press('terms');
        await page.press('plan-free-label');
        t.equal(await page.q(`[$('terms').checked, $('plan-free').checked, $('plan-pro').checked]`), [true, true, false], 'a press checks a checkbox and a radio');
        await page.focus('volume-thumb');
        await page.key('ArrowRight');
        t.equal(await page.q(`$('volume-thumb').getAttribute('aria-valuenow')`), '51', 'ArrowRight on a slider');
        await page.key('End');
        t.equal(await page.q(`$('volume-thumb').getAttribute('aria-valuenow')`), '100', 'End on a slider');
        await page.focus('price-thumb-0');
        await page.key('ArrowLeft');
        t.equal(await page.q(`$('price-thumb-0').getAttribute('aria-valuenow')`), '21', 'ArrowLeft on a right-to-left range slider\'s first thumb');
        await page.press('wifi');
        t.equal(await page.q(`$('wifi').checked`), false, 'a press turns the switch off');
        await page.focus('message');
        await page.key('End');
        await page.type('x');
        t.equal(await page.q(`$('message').value`), 'Hellox', 'typing in a textarea');
        await page.press('quality-radio-4');
        await page.press('layout-item-grid');
        await page.press('alignment-toggle-center');
        await page.press('bookmark');
        t.equal(await page.q(`[$('quality-radio-4').getAttribute('aria-checked'), $('layout-item-grid').getAttribute('aria-checked'), $('alignment-toggle-center').getAttribute('aria-pressed'), $('bookmark').getAttribute('aria-pressed')]`), ['true', 'true', 'true', 'true'], 'a press on a star, a segment and toggles');
        await page.press('fill');
        t.equal(await page.q(`[$('upload').getAttribute('aria-valuenow'), $('storage').getAttribute('aria-valuenow')]`), ['80', '80'], 'the bars follow their value');
        await page.q(`(() => { const zone = $('attachments-zone'); for (const type of ['dragenter', 'dragover', 'drop']) { const data = new DataTransfer(); Object.defineProperty(data, 'effectAllowed', { value: 'copy' }); data.items.add(new File(['x'], 'a.png', { type: 'image/png' })); zone.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: data })); } })()`);
        await page.wait(400);
        t.equal(await page.q(`[$('attachments-list').textContent.includes('a.png'), $$('[data-testid="last"]')[0].textContent]`), [true, 'drop'], 'a dropped file joins the list, and the change says it came from a drop');
        t.equal(await page.errors(), [], 'errors on the served page');
      });
    },
  },
];
