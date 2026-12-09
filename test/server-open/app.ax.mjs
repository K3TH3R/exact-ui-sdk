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
const TRIGGERS = ['site-trigger-products', 'docs-trigger-resources', 'docs-subtrigger-resources-learn'];
const PANELS = ['site-content-products', 'docs-content-resources', 'docs-subcontent-resources-learn'];
const expandedOf = (lines) => lines.filter((line) => TRIGGERS.includes(line.split(' ')[0])).map((line) => `${line.split(' ')[0]} ${/ aria-expanded=(\w+)/.exec(line)?.[1]}`);

export default [
  {
    name: 'Server markup of a NavigationMenu and a NestedNavigationMenu open from the start says each trigger is collapsed, as each panel is closed until the app runs, and the browser\'s build says expanded once its panel shows',
    async run(t) {
      t.equal(await onServer(t, `[${JSON.stringify(TRIGGERS)}.map((id) => $(id).getAttribute('aria-expanded')), ${JSON.stringify(PANELS)}.map((id) => $(id).getAttribute('popover'))]`), [['false', 'false', 'false'], ['manual', 'manual', 'manual']], 'the triggers and their manual panels in the server markup');
      t.equal(await t.evaluate(`[${JSON.stringify(TRIGGERS)}.map((id) => document.getElementById(id).getAttribute('aria-expanded')), ${JSON.stringify(PANELS)}.map((id) => document.getElementById(id).matches(':popover-open'))]`), [['true', 'true', 'true'], [true, true, true]], 'the triggers and their panels in the browser\'s build');
      await matchesBuild(t, 'site', ['site-trigger-products button aria-controls=site-content-products aria-expanded=false type=button => site-trigger-products button aria-controls=site-content-products aria-expanded=true type=button']);
      await matchesBuild(t, 'docs', ['docs-subtrigger-resources-learn button aria-controls=docs-subcontent-resources-learn aria-expanded=false type=button => docs-subtrigger-resources-learn button aria-controls=docs-subcontent-resources-learn aria-expanded=true type=button', 'docs-trigger-resources button aria-controls=docs-content-resources aria-expanded=false type=button => docs-trigger-resources button aria-controls=docs-content-resources aria-expanded=true type=button']);
    },
  },
  {
    name: 'Server open menus page served by render.mjs --serve: no trigger says expanded while its panel is hidden, from the parsed markup through the takeover, and each panel opens once the app runs, keeping every element',
    async run(t) {
      await served(t, async (page, server) => {
        t.equal(expandedOf(await page.parsed()), TRIGGERS.map((id) => `${id} false`), 'the triggers in the markup the browser parsed, before the app runs');
        t.equal([await page.rebuilt(), await page.detached()], [[], []], 'elements built after the server\'s, and elements the server sent that are gone, with or without an ID');
        t.equal(await page.q(`[${JSON.stringify(TRIGGERS)}.map((id) => $(id).getAttribute('aria-expanded')), ${JSON.stringify(PANELS)}.map((id) => $(id).matches(':popover-open')), $('site-link-products-0').checkVisibility(), document.activeElement === document.body]`), [['true', 'true', 'true'], [true, true, true], true, true], 'each panel open and its trigger expanded once the app runs, focus left alone');
        t.equal(await page.q(`$$('[aria-expanded="true"]').filter((el) => !$(el.getAttribute('aria-controls'))?.matches(':popover-open')).map((el) => el.id)`), [], 'triggers that say expanded while their panel is hidden');
        await page.key('Escape');
        t.equal(await page.errors(), [], 'errors on the served page');
      });
    },
  },
];
