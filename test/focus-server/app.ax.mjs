import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';

const dist = () => join(process.env.EXACT_APP_DIR, 'target/web-dist');
async function rendered() {
  const { pageServer } = await import(pathToFileURL(join(process.env.EXACT, 'host/web-js/render.mjs')).href);
  const page = await pageServer(dist(), undefined, () => {})('/', () => undefined);
  return { status: page.status, html: Buffer.from(page.body).toString() };
}

const stops = (html, prefix) => [...html.matchAll(/<[a-z]+\b[^>]*>/g)].map(([tag]) => [tag.match(/\bid="([^"]*)"/)?.[1] ?? '', tag.match(/\btabindex="([^"]*)"/)?.[1] ?? '']).filter(([id]) => id.startsWith(prefix)).map(([id, tabindex]) => `${id}:${tabindex}`);
const RECORDER = `(() => {
  window.__served = { log: [], errors: [] };
  addEventListener('error', (e) => window.__served.errors.push(String(e.message)));
  const error = console.error.bind(console);
  console.error = (...args) => { window.__served.errors.push(args.map(String).join(' ')); error(...args); };
  const held = new Map();
  const member = (el) => el.nodeType === 1 && /^(tag|seat)-/.test(el.id);
  const within = (n) => (n.nodeType === 1 ? [n, ...n.querySelectorAll('*')] : []);
  const stops = (prefix) => [...held].filter(([el, tabindex]) => el.id.startsWith(prefix) && tabindex === '0').map(([el]) => el.id).join(' ');
  const record = (why) => {
    const next = [why, held.size, stops('tag-'), stops('seat-'), document.activeElement?.id ?? ''];
    const last = window.__served.log.at(-1);
    if (!last || last[0] !== why || last.slice(1, 4).join('|') !== next.slice(1, 4).join('|')) window.__served.log.push(next);
  };
  const after = (records, i, el) => records.slice(i + 1).find((r) => r.type === 'attributes' && r.target === el)?.oldValue ?? el.getAttribute('tabindex');
  const addedLater = (records, i, el) => records.slice(i + 1).some((r) => r.type === 'childList' && [...r.addedNodes].some((n) => n.contains?.(el)));
  const replay = (records) => {
    records.forEach((r, i) => {
      if (r.type === 'attributes' && held.has(r.target)) held.set(r.target, after(records, i, r.target));
      if (r.type === 'childList') {
        for (const el of [...r.removedNodes].flatMap(within)) held.delete(el);
        for (const n of r.addedNodes) for (const el of within(n)) if (member(el) && (el === n || !addedLater(records, i, el))) held.set(el, after(records, i, el));
      }
      record('mutation');
    });
    record('callback');
  };
  document.addEventListener('readystatechange', () => {
    record(document.readyState);
    if (document.readyState !== 'interactive') return;
    window.__served.early = document.getElementById('tag-red');
    window.__served.early?.focus();
    record('focused');
  });
  new MutationObserver(replay).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['tabindex'], attributeOldValue: true });
})()`;
const CODES = { ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40 };

async function served({ carrierCall, evaluate }, steps) {
  const home = await evaluate('location.href');
  const port = 40000 + Math.floor(Math.random() * 20000);
  const child = spawn(process.execPath, [join(process.env.EXACT, 'host/web-js/render.mjs'), dist(), '--serve', '--port', String(port)], { stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  child.stdout.on('data', (d) => { out += d; });
  child.stderr.on('data', (d) => { out += d; });
  const ev = async (expression) => {
    const r = await carrierCall('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result?.value;
  };
  const ready = async (url, agent) => { for (let i = 0; i < 100 && (await ev(`location.href === ${JSON.stringify(url)} && document.readyState === "complete" && typeof window.exact === "object" && ${agent ? 'typeof exact.agentSettled === "function"' : 'true'}`).catch(() => false)) !== true; i += 1) await sleep(100); };
  try {
    for (let i = 0; i < 100 && !out.includes(`:${port}/`); i += 1) await sleep(100);
    await carrierCall('Page.enable', {});
    const { identifier } = await carrierCall('Page.addScriptToEvaluateOnNewDocument', { source: RECORDER });
    await carrierCall('Page.navigate', { url: `http://127.0.0.1:${port}/` });
    await ready(`http://127.0.0.1:${port}/`, false);
    await sleep(600);
    await carrierCall('Page.removeScriptToEvaluateOnNewDocument', { identifier });
    return await steps({
      ev,
      arrow: async (key) => {
        for (const type of ['rawKeyDown', 'keyUp']) await carrierCall('Input.dispatchKeyEvent', { type, key, code: key, windowsVirtualKeyCode: CODES[key] });
        await sleep(150);
      },
    });
  } finally {
    child.kill();
    await carrierCall('Page.navigate', { url: home });
    await ready(home, true);
  }
}

export default [
  {
    name: 'Roving focus and grid focus on a page rendered for each request give exactly one tab stop each in the page\'s markup: the first tag, and the first seat that isn\'t taken',
    async run({ equal }) {
      const page = await rendered();
      equal(page.status, 200, 'the status');
      equal(stops(page.html, 'tag-'), ['tag-red:0', 'tag-green:-1', 'tag-blue:-1'], 'the tags\' tabindex in the markup');
      equal(stops(page.html, 'seat-').filter((stop) => stop.endsWith(':0')), ['seat-0-1:0'], 'the seats with the tab stop in the markup');
      equal(stops(page.html, 'seat-').length, 18, 'the seats in the markup');
    },
  },
  {
    name: 'Roving focus and grid focus served by render.mjs --serve keep one tab stop each from the browser\'s first sight of them through the app\'s takeover, keep the focus taken before it, and then move with the arrow keys',
    async run(t) {
      const { equal } = t;
      await served(t, async ({ ev, arrow }) => {
        const log = await ev('window.__served.log');
        const whole = log.slice(log.findIndex(([, items]) => items === 21));
        equal(log.filter(([why]) => why === 'interactive').map(([, items, tags, seats]) => `${items} ${tags} | ${seats}`), ['21 tag-red | seat-0-1'], 'the parsed server markup, before the app runs');
        equal([...new Set(whole.filter(([why]) => why !== 'mutation').map(([, items, tags, seats]) => `${items} ${tags} | ${seats}`))], ['21 tag-red | seat-0-1'], 'the items and the tab stops between tasks, at each observer callback and ready state, from the moment every item is parsed through the takeover');
        equal(whole.filter(([why, , tags, seats]) => why === 'mutation' && (tags !== 'tag-red' || !seats.split(' ').includes('seat-0-1'))), [], 'mutation records after which a group has lost its tab stop or the tags have two, each record replayed in order');
        equal(await ev('[window.__served.early === document.getElementById("tag-red"), document.activeElement?.id ?? null]'), [true, 'tag-red'], 'the tag focused before the app ran, kept through the takeover');
        await arrow('ArrowRight');
        equal(await ev('document.activeElement?.id ?? null'), 'tag-green', 'focus after ArrowRight on red');
        await arrow('ArrowLeft');
        equal(await ev('document.activeElement?.id ?? null'), 'tag-red', 'focus after ArrowLeft on green');
        await ev(`document.getElementById('seat-0-1').focus()`);
        await arrow('ArrowDown');
        await arrow('ArrowRight');
        equal(await ev('document.activeElement?.id ?? null'), 'seat-1-3', 'focus after ArrowDown and ArrowRight from A2, past the taken B3');
        equal(await ev(`[...document.querySelectorAll('[id^="seat-"]')].filter((el) => el.getAttribute('tabindex') === '0').map((el) => el.id)`), ['seat-1-3'], 'the seats with the tab stop after the moves');
        equal(await ev('window.__served.errors'), [], 'errors on the served page');
      });
    },
  },
  {
    name: 'Focus server page has no findings',
    async run({ findings, equal }) {
      equal(await findings(), [], 'findings');
    },
  },
];
