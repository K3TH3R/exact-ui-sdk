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

const open = (id) => `$(${JSON.stringify(id)}).matches(':popover-open, [open]')`;

export default [
  {
    name: 'Server markup of Tooltip already describes its trigger by the closed tooltip, and has the roles and states of the browser\'s build',
    async run(t) {
      t.equal(await onServer(t, `[$('save').getAttribute('aria-describedby'), $('save-tip').getAttribute('role'), $('save-tip').textContent.trim(), $('save-tip').getAttribute('popover')]`), ['save-tip', 'tooltip', 'Save your changes', 'manual'], 'the trigger\'s description and the tooltip');
      await matchesBuild(t, 'save');
    },
  },
  {
    name: 'Server markup of HoverCard has its link and its closed card with the card\'s link, and the roles and states of the browser\'s build',
    async run(t) {
      t.equal(await onServer(t, `[$('ada-trigger').getAttribute('data-exact-href') ?? $('ada-trigger').getAttribute('href'), $('ada-content').getAttribute('popover'), $('ada-profile').getAttribute('data-exact-href') ?? $('ada-profile').getAttribute('href')]`), ['#ada-page', 'manual', '#ada-profile-page'], 'the link, the card and its link');
      await matchesBuild(t, 'ada');
    },
  },
  {
    name: 'Server markup of Popover has its closed trigger controlling a dialog named by its title, and the roles and states of the browser\'s build',
    async run(t) {
      t.equal(await onServer(t, `[$('profile-trigger').getAttribute('aria-expanded'), $('profile-trigger').getAttribute('aria-controls'), $('profile-content').getAttribute('role'), $($('profile-content').getAttribute('aria-labelledby')).textContent.trim()]`), ['false', 'profile-content', 'dialog', 'Edit profile'], 'the trigger and the dialog');
      await matchesBuild(t, 'profile');
    },
  },
  {
    name: 'Server markup of Dialog and Drawer has each closed modal dialog named by its title beside its trigger, and the roles and states of the browser\'s build',
    async run(t) {
      t.equal(await onServer(t, `['settings', 'goal'].map((id) => [$(id).localName, $(id).hasAttribute('open'), $(id).getAttribute('aria-modal'), $($(id).getAttribute('aria-labelledby')).textContent.trim(), $(id + '-trigger').getAttribute('aria-haspopup')])`), [['dialog', false, 'true', 'Profile settings', 'dialog'], ['dialog', false, 'true', 'Move goal', 'dialog']], 'the dialogs and their triggers');
      await matchesBuild(t, 'settings');
      await matchesBuild(t, 'goal');
    },
  },
  {
    name: 'Server markup of AlertDialog has its closed modal alert dialog named by its title and described by its description, with Cancel before its confirm button, and the roles and states of the browser\'s build',
    async run(t) {
      t.equal(await onServer(t, `[$('erase').localName, $('erase').getAttribute('role'), $('erase').hasAttribute('open'), $('erase').getAttribute('aria-modal'), $('erase-title').textContent.trim(), $('erase-description').textContent.trim(), $$('#erase button').map((el) => el.id)]`), ['dialog', 'alertdialog', false, 'true', 'Delete project?', 'This removes the project and its files.', ['erase-cancel', 'erase-confirm']], 'the closed dialog, its name, its description and its buttons');
      await matchesBuild(t, 'erase');
    },
  },
  {
    name: 'Server markup of Menu has its closed trigger and its menu named by the trigger, and the roles and states of the browser\'s build, apart from its plain items\' menuitem role',
    async run(t) {
      t.equal(await onServer(t, `[$('file-trigger').getAttribute('aria-haspopup'), $('file-trigger').getAttribute('aria-expanded'), $('file').getAttribute('role'), $('file').getAttribute('aria-labelledby'), $$('#file button').map((el) => [el.textContent.trim(), el.getAttribute('role'), el.getAttribute('aria-disabled')])]`), ['menu', 'false', 'menu', 'file-trigger', [['New file', null, 'false'], ['Close', null, 'true']]], 'the trigger, the menu and its items');
      await matchesBuild(t, 'file', ['file-new button aria-disabled=false type=button => file-new button aria-disabled=false role=menuitem type=button', 'file-close button aria-disabled=true type=button => file-close button aria-disabled=true role=menuitem type=button']);
    },
  },
  {
    name: 'Server markup of NavigationMenu has its closed panel\'s links and the current page\'s link, and the roles and states of the browser\'s build',
    async run(t) {
      t.equal(await onServer(t, `[$('site').getAttribute('aria-label'), $('site-trigger-products').getAttribute('aria-expanded'), $$('#site-content-products a').map((a) => a.getAttribute('data-exact-href') ?? a.getAttribute('href')), $('site-item-pricing').getAttribute('aria-current')]`), ['Main', 'false', ['#analytics', '#engagement'], 'page'], 'the menu, its closed panel and the current link');
      await matchesBuild(t, 'site');
    },
  },
  {
    name: 'Server markup of Resizable lays its panels out at their default sizes with each handle\'s value, and has the roles, tab stops and states of the browser\'s build',
    async run(t) {
      t.equal(await onServer(t, `[$('sidebar').style.flexGrow, $('main').style.flexGrow, $('editor-handle-0').getAttribute('role'), $('editor-handle-0').getAttribute('aria-valuenow'), $('editor-handle-0').getAttribute('aria-controls'), $('editor-handle-0').getAttribute('tabindex')]`), ['25', '75', 'separator', '25', 'sidebar', '0'], 'the panels\' sizes and the handle');
      t.equal(await onServer(t, `[$('code').style.flexGrow, $('terminal').style.flexGrow, $('stack-handle-0').getAttribute('aria-orientation'), $('stack-handle-0').getAttribute('aria-valuenow')]`), ['70', '30', 'horizontal', '70'], 'a vertical group\'s panels and handle');
      await matchesBuild(t, 'editor');
      await matchesBuild(t, 'sidebar');
      await matchesBuild(t, 'main');
      await matchesBuild(t, 'stack');
      await matchesBuild(t, 'code');
    },
  },
  {
    name: 'Server markup of ScrollArea names each viewport, draws the always shown scrollbar and has the classes that hide the native one, and the roles and states of the browser\'s build',
    async run(t) {
      t.equal(await onServer(t, `[$('tags-viewport').getAttribute('aria-label'), $('tags-viewport').getAttribute('role'), $('tags-scrollbar').style.display, $('chat-viewport').getAttribute('aria-label')]`), ['Tags', 'region', 'flex', 'Messages'], 'the viewports and the scrollbar');
      t.equal(await onServer(t, `$('tags-viewport').className`), await t.evaluate(`document.getElementById('tags-viewport').className`), 'the viewport\'s classes');
      t.equal(await t.evaluate(`getComputedStyle(document.getElementById('tags-viewport')).scrollbarWidth`), 'none', 'what those classes do to the native scrollbar');
      await matchesBuild(t, 'tags');
      await matchesBuild(t, 'chat');
    },
  },
  {
    name: 'Server markup of ToastRegion has its region and its live regions, empty, and the roles and states of the browser\'s build',
    async run(t) {
      t.equal(await onServer(t, `[$('toasts').getAttribute('role'), $('toasts-list').children.length, $('toasts-polite').getAttribute('aria-live'), $('toasts-assertive').getAttribute('aria-live')]`), ['region', 0, 'polite', 'assertive'], 'the region and its live regions');
      await matchesBuild(t, 'toasts');
    },
  },
  {
    name: 'Server popups page served by render.mjs --serve: the browser takes it over keeping every element, focus and the markup\'s roles and states, and each popup then opens',
    async run(t) {
      await served(t, async (page, server) => {
        t.equal([await page.rebuilt(), await page.detached()], [[], []], 'elements built after the server\'s, and elements the server sent that are gone, with or without an ID');
        t.equal(changed(server, await page.now()).filter((line) => !/^file-(new|close) /.test(line)), [], 'what the takeover changed outside the menu\'s item role');
        t.equal((await page.moved(['sidebar', 'main', 'code', 'terminal'])).filter((px) => px >= 4), [], 'the resizable panels moved or resized by 4 px or more between the parsed markup and the running app, as upstream\'s hydration test allows less');
        t.equal(await page.q(`[document.activeElement === document.body, ${open('save-tip')}, ${open('ada-content')}, ${open('profile-content')}, ${open('settings')}, ${open('goal')}, ${open('file')}, ${open('site-content-products')}]`), [true, false, false, false, false, false, false, false], 'focus and every popup closed after the takeover');
        t.equal(await page.q(`['sidebar', 'main', 'code', 'terminal'].map((id) => $(id).getAttribute('style'))`), await onServer(t, `['sidebar', 'main', 'code', 'terminal'].map((id) => $(id).getAttribute('style'))`), 'the panels\' sizes, as the server laid them out');
        t.equal(await page.q(`Math.abs($('code').getBoundingClientRect().height - ($('stack').getBoundingClientRect().height - $('stack-handle-0').getBoundingClientRect().height) * 0.7) < 2`), true, 'the vertical group\'s first panel at 70%');
        t.equal(await page.q(`[Math.abs($('sidebar').getBoundingClientRect().width - ($('editor').getBoundingClientRect().width - $('editor-handle-0').getBoundingClientRect().width) / 4) < 2, $('chat-viewport').scrollTop + $('chat-viewport').clientHeight >= $('chat-viewport').scrollHeight - 1, $('tags-scrollbar').checkVisibility()]`), [true, true, true], 'the sidebar at a quarter, the sticky area at its end and the always shown scrollbar');
        await page.hover('save', 900);
        t.equal(await page.q(open('save-tip')), true, 'hovering the trigger opens the tooltip');
        await page.hover('ada-trigger', 900);
        t.equal(await page.q(`[${open('ada-content')}, $('ada-profile').checkVisibility()]`), [true, true], 'hovering the link opens the card');
        await page.hover('site-trigger-products', 400);
        t.equal(await page.q(`[${open('site-content-products')}, $('site-link-products-0').checkVisibility(), document.activeElement === document.body]`), [true, true, true], 'hovering Products opens its panel and leaves focus alone');
        await page.key('Escape');
        await page.press('profile-trigger');
        t.equal(await page.q(`[${open('profile-content')}, $('profile-trigger').getAttribute('aria-expanded')]`), [true, 'true'], 'a press opens the popover');
        await page.press('profile-done');
        t.equal(await page.q(`[${open('profile-content')}, $('profile-trigger').getAttribute('aria-expanded')]`), [false, 'false'], 'its Done button closes the popover');
        await page.press('file-trigger');
        t.equal(await page.q(`[${open('file')}, $('file-new').getAttribute('role')]`), [true, 'menuitem'], 'a press opens the menu');
        await page.press('file-new');
        t.equal(await page.q(`[${open('file')}, $$('[data-testid="last"]')[0].textContent]`), [false, 'new file'], 'a press on an item chooses it and closes the menu');
        await page.press('settings-trigger');
        t.equal(await page.q(open('settings')), true, 'a press opens the dialog');
        await page.press('settings-cancel');
        t.equal(await page.q(open('settings')), false, 'its Cancel button closes the dialog');
        await page.press('goal-trigger');
        t.equal(await page.q(open('goal')), true, 'a press opens the drawer');
        await page.press('goal-cancel');
        await page.wait(400);
        t.equal(await page.q(open('goal')), false, 'its Cancel button closes the drawer');
        await page.press('erase-open');
        t.equal(await page.q(`[$('erase').matches(':modal'), document.activeElement?.id]`), [true, 'erase-cancel'], 'a press opens the alert dialog, on its Cancel button');
        await page.press('erase-confirm');
        t.equal(await page.q(`[${open('erase')}, $$('[data-testid="last"]')[0].textContent]`), [false, 'erased'], 'its confirm button answers and closes it');
        const thumbAt = `$('tags-thumb').getBoundingClientRect().top - $('tags-track').getBoundingClientRect().top`;
        const thumb = await page.q(thumbAt);
        await page.focus('tags-viewport');
        await page.key('End');
        t.equal(await page.q(`[$('tags-viewport').scrollTop > 0, ${thumbAt} > ${thumb}]`), [true, true], 'End scrolls the scroll area, and its thumb follows');
        await page.wait(400);
        await page.focus('editor-handle-0');
        await page.key('ArrowRight');
        t.equal(await page.q(`$('editor-handle-0').getAttribute('aria-valuenow')`), '26', 'ArrowRight on a handle');
        await page.press('send');
        t.equal(await page.q(`$('toasts-list').textContent.includes('Changes saved')`), true, 'a toast shows in the region');
        await page.press('toasts-close-saved');
        await page.wait(400);
        t.equal(await page.q(`Boolean($('toasts-toast-saved'))`), false, 'its close button dismisses the toast');
        await page.focus('chat-viewport');
        await page.key('Home');
        t.equal(await page.q(`[$('chat-viewport').scrollTop, $('chat-jump').inert]`), [0, false], 'Home scrolls the messages to the top, and the jump to the latest appears');
        await page.press('chat-jump');
        await page.wait(600);
        t.equal(await page.q(`$('chat-viewport').scrollTop + $('chat-viewport').clientHeight >= $('chat-viewport').scrollHeight - 1`), true, 'the jump scrolls back to the latest message');
        t.equal(await page.errors(), [], 'errors on the served page');
      });
    },
  },
];
