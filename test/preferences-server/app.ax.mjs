import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';

async function rendered(hint) {
  const { pageServer } = await import(pathToFileURL(join(process.env.EXACT, 'host/web-js/render.mjs')).href);
  const serve = pageServer(join(process.env.EXACT_APP_DIR, 'target/web-dist'), undefined, () => {});
  const page = await serve('/', (name) => (name === 'sec-ch-prefers-color-scheme' ? hint : undefined));
  const html = Buffer.from(page.body).toString();
  const textOf = (testId) => html.match(new RegExp(`data-testid="${testId}"[^>]*>([^<]*)<`))?.[1] ?? null;
  const line = (name) => ['choice', 'system', 'resolved'].map((part) => textOf(`${name}-${part}`));
  return { status: page.status, vary: page.headers.vary ?? '', systemDefault: line('system-default'), lightDefault: line('light-default') };
}

const LINES = `['system-default', 'light-default'].map((name) => ['choice', 'system', 'resolved'].map((part) => document.querySelector('[data-testid="' + name + '-' + part + '"]')?.textContent ?? null))`;
const RECORDER = `document.addEventListener('readystatechange', () => { if (document.readyState === 'interactive') window.__parsed = ${LINES}; })`;

async function servedDark({ carrierCall, evaluate }) {
  const home = await evaluate('location.href');
  const port = 40000 + Math.floor(Math.random() * 20000);
  const child = spawn(process.execPath, [join(process.env.EXACT, 'host/web-js/render.mjs'), join(process.env.EXACT_APP_DIR, 'target/web-dist'), '--serve', '--port', String(port)], { stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  child.stdout.on('data', (d) => { out += d; });
  child.stderr.on('data', (d) => { out += d; });
  const ev = async (expression) => (await carrierCall('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result?.value;
  const ready = async (url, agent) => { for (let i = 0; i < 100 && (await ev(`location.href === ${JSON.stringify(url)} && document.readyState === "complete" && typeof window.exact === "object" && ${agent ? 'typeof exact.agentSettled === "function"' : 'true'}`).catch(() => false)) !== true; i += 1) await sleep(100); };
  try {
    for (let i = 0; i < 100 && !out.includes(`:${port}/`); i += 1) await sleep(100);
    await carrierCall('Page.enable', {});
    await carrierCall('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
    const { identifier } = await carrierCall('Page.addScriptToEvaluateOnNewDocument', { source: RECORDER });
    await carrierCall('Page.navigate', { url: `http://127.0.0.1:${port}/` });
    await ready(`http://127.0.0.1:${port}/`, false);
    await sleep(600);
    await carrierCall('Page.removeScriptToEvaluateOnNewDocument', { identifier });
    return { parsed: await ev('window.__parsed'), running: await ev(LINES) };
  } finally {
    child.kill();
    await carrierCall('Emulation.setEmulatedMedia', { features: [] });
    await carrierCall('Page.navigate', { url: home });
    await ready(home, true);
  }
}

export default [
  {
    name: 'Colour scheme recipe on a page rendered for each request follows the system, read as light without the browser\'s hint',
    async run({ equal }) {
      const page = await rendered(undefined);
      equal(page.status, 200, 'the status of the page rendered without the hint');
      equal(page.vary.split(', ').includes('Sec-CH-Prefers-Color-Scheme'), true, `whether the page varies by the hint: ${page.vary}`);
      equal(page.systemDefault, ['system', 'light', 'light'], 'the choice, the system preference and the resolved scheme of a recipe that starts at system, rendered without the hint: Exact reads light where upstream reads unknown');
    },
  },
  {
    name: 'Colour scheme recipe on a page rendered for each request takes the system preference from the browser\'s hint, and keeps a chosen default',
    async run({ equal }) {
      for (const hint of ['dark', '"dark"']) {
        const page = await rendered(hint);
        equal(page.systemDefault, ['system', 'dark', 'dark'], `the choice, the system preference and the resolved scheme of a recipe that starts at system, rendered with the hint ${hint}`);
        equal(page.lightDefault, ['light', 'dark', 'light'], `the same of a recipe that starts at light, rendered with the hint ${hint}`);
      }
      const light = await rendered('light');
      equal([light.systemDefault, light.lightDefault], [['system', 'light', 'light'], ['light', 'light', 'light']], 'both, rendered with the hint light');
    },
  },
  {
    name: 'Colour scheme recipe on a page rendered for each request and served by render.mjs --serve shows the scheme the server drew, then takes the browser\'s own preference once the app starts',
    async run(t) {
      const { parsed, running } = await servedDark(t);
      t.equal(parsed, [['system', 'light', 'light'], ['light', 'light', 'light']], 'the served markup, drawn without the hint, before the app runs');
      t.equal(running, [['system', 'dark', 'dark'], ['light', 'dark', 'light']], 'the same lines once the app runs in a browser that prefers dark');
    },
  },
];
