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
const SNAP = `((root) => [...root.querySelectorAll('[id]')].filter((el) => !el.closest('[data-exact-host]') && !/^(exact|__)/.test(el.id)).map((el) => [el.id, el.localName, ...[...el.attributes].filter((a) => /^(role|tabindex|aria-.*|disabled|hidden|type|href|for|checked|open|name)$/.test(a.name)).map((a) => a.name + '=' + (a.name === 'href' ? (el.getAttribute('data-exact-href') ?? a.value) : a.value)).sort()].join(' ')))`;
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
    rebuilt: () => ev(`[...document.body.querySelectorAll('*')].filter((el) => !el.__fromServer && !el.closest('[data-exact-host]')).map(${DESCRIBE})`),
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

const stopsIn = (role) => `$$('[role="${role}"] [tabindex="0"]').map((el) => el.id)`;
const shownPanels = `$$('[id^="members-panel-"]').filter((el) => !el.hasAttribute('hidden')).map((el) => el.id)`;

export default [
  {
    name: 'Server markup of Toolbar has one tab stop, on its first item that takes focus, a link past a disabled button that can\'t take focus and is natively disabled, and the roles, tab stops and states of the browser\'s build',
    async run(t) {
      t.equal(await onServer(t, stopsIn('toolbar')), ['editor-item-docs'], 'the toolbar\'s tab stops');
      t.equal(await onServer(t, `[$('editor-item-cut').hasAttribute('disabled'), $('editor-item-cut').getAttribute('aria-disabled'), $('editor-item-cut').getAttribute('tabindex'), $('editor-item-docs').getAttribute('data-exact-href') ?? $('editor-item-docs').getAttribute('href'), $('editor-item-italic').getAttribute('tabindex')]`), [true, 'true', '-1', '#docs', '-1'], 'the disabled button, the link and the toggle after it');
      await matchesBuild(t, 'editor');
    },
  },
  {
    name: 'Server markup of Menubar has one tab stop, on its first enabled trigger, and the roles, tab stops and states of the browser\'s build, apart from its plain items\' menuitem role and a trigger\'s shortcut written with Mod',
    async run(t) {
      t.equal(await onServer(t, stopsIn('menubar')), ['menus-trigger-file'], 'the menubar\'s tab stops');
      t.equal(await onServer(t, `['edit', 'file', 'view'].map((m) => [$('menus-trigger-' + m).getAttribute('role'), $('menus-trigger-' + m).getAttribute('tabindex'), $('menus-trigger-' + m).getAttribute('aria-disabled')])`), [['menuitem', '-1', 'true'], ['menuitem', '0', 'false'], ['menuitem', '-1', 'false']], 'the triggers, the disabled first one passed over');
      t.equal(await onServer(t, `$('menus-trigger-file').hasAttribute('aria-keyshortcuts')`), false, 'a shortcut written with Mod, which the browser resolves');
      t.equal(await t.evaluate(`document.getElementById('menus-trigger-file').getAttribute('aria-keyshortcuts')`), 'Control+Shift+F', 'the shortcut once the app runs');
      await matchesBuild(t, 'menus', ['menus-item-new button aria-disabled=false type=button => menus-item-new button aria-disabled=false role=menuitem type=button', 'menus-item-undo button aria-disabled=false type=button => menus-item-undo button aria-disabled=false role=menuitem type=button', 'menus-trigger-file button aria-controls=menus-menu-file aria-disabled=false aria-expanded=false aria-haspopup=menu role=menuitem tabindex=0 type=button => menus-trigger-file button aria-controls=menus-menu-file aria-disabled=false aria-expanded=false aria-haspopup=menu aria-keyshortcuts=Control+Shift+F role=menuitem tabindex=0 type=button']);
    },
  },
  {
    name: 'Server markup of Tree has one tab stop, on the selected item, says each item\'s level and which items are checked, and has the roles, tab stops and states of the browser\'s build',
    async run(t) {
      t.equal(await onServer(t, `$$('#files [role="treeitem"][tabindex="0"]').map((el) => el.id)`), ['files-item-index.ts'], 'the tree\'s tab stops');
      t.equal(await onServer(t, `[$('files-item-legacy.ts').getAttribute('aria-level'), $('files-item-src').getAttribute('aria-expanded'), $('picks-item-src').getAttribute('aria-checked'), $('picks-item-index.ts').getAttribute('aria-checked')]`), ['2', 'true', 'false', 'true'], 'a level, an expanded branch and the checked states');
      await matchesBuild(t, 'files');
      await matchesBuild(t, 'picks');
    },
  },
  {
    name: 'Server markup of Waterfall has one tab stop, on the selected row, each row\'s level, bar size and bar label, and the roles, tab stops and states of the browser\'s build',
    async run(t) {
      t.equal(await onServer(t, `$$('[role="treegrid"] [tabindex="0"]').map((el) => el.id)`), ['requests-row-styles'], 'the waterfall\'s tab stops');
      t.equal(await onServer(t, `[$('requests-row-script').getAttribute('aria-level'), $('requests-row-script').style.getPropertyValue('--waterfall-size'), $$('#requests-row-script [aria-label^="Starts"]').map((el) => el.getAttribute('aria-label'))]`), ['2', '24%', ['Starts at 120 ms, lasts 480 ms']], 'a row\'s level, bar size and bar label');
      await matchesBuild(t, 'requests');
    },
  },
  {
    name: 'Server markup of Tabs selects the caller\'s tab, or with none the first enabled one, shows its panel alone, and has the roles, tab stops and states of the browser\'s build',
    async run(t) {
      t.equal(await onServer(t, `[$$('#members [role="tab"][aria-selected="true"]').map((el) => el.textContent.trim()), ${shownPanels}, $('members-panel-invitations').textContent.trim()]`), [['Pending invitations'], ['members-panel-invitations'], 'Invitations not yet accepted.'], 'the selected tab and the panels shown');
      t.equal(await onServer(t, `[$$('#settings [role="tab"][aria-selected="true"]').map((el) => el.textContent.trim()), $$('[id^="settings-panel-"]').filter((el) => !el.hasAttribute('hidden')).map((el) => el.textContent.trim())]`), [['Account'], ['Manage your account details.']], 'with no value, the first enabled tab and its panel');
      await matchesBuild(t, 'members');
      await matchesBuild(t, 'settings');
    },
  },
  {
    name: 'Server markup of Accordion shows the open panels as regions named by their triggers, keeps a closed panel in the page, out of sight, and has the roles, tab stops and states of the browser\'s build',
    async run(t) {
      t.equal(await onServer(t, `['shipping', 'returns', 'support'].map((v) => [$('faq-trigger-' + v).getAttribute('aria-expanded'), $('faq-panel-' + v)?.getAttribute('role') ?? null, $('faq-panel-' + v)?.style.display === 'none', $('faq-panel-' + v)?.getAttribute('aria-labelledby') ?? null])`), [['true', 'region', false, 'faq-trigger-shipping'], ['false', 'region', true, 'faq-trigger-returns'], ['true', 'region', false, 'faq-trigger-support']], 'each item\'s trigger and panel');
      await matchesBuild(t, 'faq');
    },
  },
  {
    name: 'Server markup of Collapsible shows the open panel, its trigger controlling it, and has the roles, tab stops and states of the browser\'s build',
    async run(t) {
      t.equal(await onServer(t, `[$('order-trigger').getAttribute('aria-expanded'), $('order-trigger').getAttribute('aria-controls'), $('order-panel').hasAttribute('hidden'), $('order-panel').textContent.trim()]`), ['true', 'order-panel', false, 'Shipped on March 3.'], 'the trigger and its panel');
      await matchesBuild(t, 'order');
    },
  },
  {
    name: 'Server markup of Listbox has one tab stop, on the selected option or on the first with nothing selected, and the roles, tab stops and states of the browser\'s build',
    async run(t) {
      t.equal(await onServer(t, `[${stopsIn('listbox')}, $$('[role="listbox"] [aria-selected="true"]').map((el) => el.id)]`), [['toppings-option-onion', 'herbs-option-basil'], ['toppings-option-onion']], 'the lists\' tab stops and selection');
      await matchesBuild(t, 'toppings');
      await matchesBuild(t, 'herbs');
    },
  },
  {
    name: 'Server markup of Select shows the chosen option\'s label, its label pointing at the select, and has the roles and states of the browser\'s build',
    async run(t) {
      t.equal(await onServer(t, `[$('fruit').localName, [...$('fruit').options].filter((o) => o.selected).map((o) => o.textContent.trim()), $$('label[for="fruit"]').length + $$('[id="fruit-label"]').filter((el) => $('fruit').getAttribute('aria-labelledby') === el.id).length]`), ['select', ['Banana'], 1], 'the select, its chosen option and its label');
      await matchesBuild(t, 'fruit');
    },
  },
  {
    name: 'Server markup of Pagination marks the current page among the pages around it, gives links their addresses and an end with nowhere to go none, and has the roles, tab stops and states of the browser\'s build',
    async run(t) {
      t.equal(await onServer(t, `[$$('[id^="results-page-"], [data-testid^="results-ellipsis-"]').map((el) => el.id ? el.textContent.trim() : '…').join(' '), $$('#results [aria-current="page"]').map((el) => el.textContent.trim())]`), ['1 … 4 5 6 … 10', ['5']], 'the pages and the current one');
      t.equal(await onServer(t, `[$('pages-page-2').getAttribute('data-exact-href') ?? $('pages-page-2').getAttribute('href'), $('pages-previous').hasAttribute('href'), $('pages-next').getAttribute('data-exact-href') ?? $('pages-next').getAttribute('href')]`), ['#page-2', false, '#page-2'], 'a link\'s address, and the end that leads nowhere without one');
      await matchesBuild(t, 'results');
      await matchesBuild(t, 'pages');
    },
  },
  {
    name: 'Server markup of Timeline is one list with one tab stop, its current step and each item named by its title, and has the roles, tab stops and states of the browser\'s build',
    async run(t) {
      t.equal(await onServer(t, `[$$('#orders[role="list"], #orders [role="list"]').length, $$('#orders [role="listitem"]').length, $$('#orders [role="listitem"][tabindex="0"]').map((el) => el.id), $('orders-title-' + $$('#orders [aria-current="step"]')[0].id.slice('orders-item-'.length)).textContent.trim(), $$('#orders [role="listitem"]').every((el) => $(el.getAttribute('aria-labelledby'))?.id.startsWith('orders-title-'))]`), [1, 4, ['orders-item-shipped'], 'Shipped', true], 'the list, its tab stop, the current step and the names');
      await matchesBuild(t, 'orders');
    },
  },
  {
    name: 'Server markup of Carousel has its slides, controls and indicators, the first page selected, and every slide shown until the browser measures them',
    async run(t) {
      t.equal(await onServer(t, `[$$('[role="group"][aria-roledescription="slide"], [id^="featured-slide-"]').length, $$('[id^="featured-indicator-"][aria-selected="true"]').map((el) => el.id), $$('[id^="featured-slide-"][aria-hidden="true"]').length]`), [5, ['featured-indicator-1'], 0], 'the slides, the selected indicator and the hidden slides');
      await matchesBuild(t, 'featured', [
        'featured-indicator-1 button aria-controls=featured-slide-0 featured-slide-1 featured-slide-2 featured-slide-3 featured-slide-4 aria-label=Slide 1 aria-selected=true role=tab tabindex=0 type=button => featured-indicator-1 button aria-controls=featured-slide-0 aria-label=Slide 1 aria-selected=true role=tab tabindex=0 type=button',
        ...[2, 3, 4, 5].map((n) => `featured-indicator-${n} button aria-controls= aria-label=Slide ${n} aria-selected=false role=tab tabindex=-1 type=button => featured-indicator-${n} button aria-controls=featured-slide-${n - 1} aria-label=Slide ${n} aria-selected=false role=tab tabindex=-1 type=button`),
        ...[1, 2, 3, 4].map((n) => `featured-slide-${n} div aria-hidden=false aria-label=${n + 1} of 5 role=group tabindex=-1 => featured-slide-${n} div aria-hidden=true aria-label=${n + 1} of 5 role=group tabindex=-1`),
      ]);
    },
  },
  {
    name: 'Server markup of Separator says each rule\'s orientation, leaves a decorative one out of the accessibility tree, and has the roles and states of the browser\'s build',
    async run(t) {
      t.equal(await onServer(t, `['rule', 'rule-vertical', 'rule-decorative'].map((id) => [$(id).getAttribute('role'), $(id).getAttribute('aria-orientation')])`), [['separator', 'horizontal'], ['separator', 'vertical'], ['none', null]], 'each rule\'s role and orientation');
      await matchesBuild(t, 'rule');
    },
  },
  {
    name: 'Server lists page served by render.mjs --serve: the browser takes it over keeping every element and the markup\'s roles, tab stops and states, and each list, menu, tree, tab set, panel, pager and carousel then works',
    async run(t) {
      await served(t, async (page, server) => {
        t.equal([await page.rebuilt(), await page.detached()], [[], ['div in #requests']], 'elements built after the server\'s, and elements the server sent that are gone, with or without an ID: only the waterfall\'s marker of a tab stop not yet seen, which goes once the browser reports it');
        t.equal(changed(server, await page.now()).filter((line) => !/^featured-(slide|indicator)-|^menus-item-(new|undo) |^menus-trigger-file /.test(line)), [], 'what the takeover changed outside the carousel\'s measured pages, the menubar\'s item role and its shortcut');
        await page.focus('before');
        await page.key('Tab');
        t.equal(await page.focused(), 'editor-item-docs', 'Tab into the toolbar');
        await page.key('ArrowRight');
        t.equal(await page.focused(), 'editor-item-italic', 'ArrowRight in the toolbar');
        await page.focus('menus-trigger-file');
        await page.key('ArrowDown');
        t.equal([await page.focused(), await page.q(`$('menus-item-new').getAttribute('role')`)], ['menus-item-new', 'menuitem'], 'ArrowDown on the File trigger opens its menu');
        await page.key('Escape');
        await page.press('files-item-docs');
        t.equal(await page.q(`[$('files-item-docs').getAttribute('aria-expanded'), Boolean($('files-item-intro.md'))]`), ['true', true], 'a press expands a branch');
        await page.press('picks-check-main.ts');
        t.equal(await page.q(`$('picks-item-src').getAttribute('aria-checked')`), 'true', 'checking the last unchecked leaf checks its branch');
        await page.press('requests-indicator-script');
        t.equal(await page.q(`Boolean($('requests-row-user'))`), true, 'a waterfall indicator expands its span');
        await page.press('members-tab-people');
        t.equal(await page.q(shownPanels), ['members-panel-people'], 'a press on a tab shows its panel');
        t.equal(await page.q(`['shipping', 'support'].map((v) => Math.round($('faq-panel-' + v).getBoundingClientRect().height) === $('faq-panel-' + v).scrollHeight)`), [true, true], 'the accordion\'s open panels at full height');
        await page.press('faq-trigger-returns');
        t.equal(await page.q(`$('faq-panel-returns').checkVisibility()`), true, 'a press opens a kept panel');
        t.equal(await page.q(`Math.round($('order-panel').getBoundingClientRect().height) === $('order-panel').scrollHeight`), true, 'the open collapsible at full height');
        await page.press('order-trigger');
        t.equal(await page.q(`[$('order-trigger').getAttribute('aria-expanded'), Boolean($('order-panel'))]`), ['false', false], 'a press closes the collapsible');
        await page.press('order-trigger');
        t.equal(await page.q(`[$('order-trigger').getAttribute('aria-expanded'), $('order-panel')?.checkVisibility() ?? false]`), ['true', true], 'a press opens it again');
        await page.focus('fruit');
        await page.key('ArrowUp');
        t.equal(await page.q(`$('fruit').value`), 'apple', 'ArrowUp on the select chooses the option before');
        await page.press('toppings-option-cheese');
        t.equal(await page.q(`$$('#toppings [aria-selected="true"]').map((el) => el.id)`), ['toppings-option-cheese'], 'a press selects an option');
        await page.press('results-next');
        t.equal(await page.q(`$$('#results [aria-current="page"]').map((el) => el.textContent.trim())`), ['6'], 'Next moves to the next page');
        await page.focus('orders-item-placed');
        await page.key('ArrowDown');
        t.equal(await page.focused(), 'orders-item-packed', 'ArrowDown in the timeline');
        t.equal(await page.q(`$$('[id^="featured-slide-"][aria-hidden="false"]').map((el) => el.id)`), ['featured-slide-0'], 'the first page shown once the slides are measured');
        await page.press('featured-next');
        await page.wait(800);
        t.equal(await page.q(`$$('[id^="featured-indicator-"][aria-selected="true"]').map((el) => el.id)`), ['featured-indicator-2'], 'Next moves the carousel a page');
        await page.press('featured-previous');
        t.equal(await page.q(`$$('[id^="featured-indicator-"][aria-selected="true"]').map((el) => el.id)`), ['featured-indicator-1'], 'Previous moves it back');
        await page.press('pages-page-3');
        t.equal(await page.q(`$$('#pages [aria-current="page"]').map((el) => el.textContent.trim())`), ['3'], 'a press on a page link marks its page');
        t.equal(await page.errors(), [], 'errors on the served page');
      });
    },
  },
];
