import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, extname, join, relative } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { isDeepStrictEqual } from 'node:util';
import { pathToFileURL } from 'node:url';

if (!process.env.EXACT) throw new Error('Set EXACT to the pinned Expo Exact checkout.');
const exact = realpathSync(process.env.EXACT);
const option = (flag, needs) => {
  const at = process.argv.indexOf(flag);
  if (at === -1) return null;
  const value = process.argv[at + 1];
  if (!value || value.startsWith('--')) throw new Error(`${flag} needs ${needs}.`);
  return value;
};
const pin = option('--exact-commit', 'the Exact commit the tests require') ?? JSON.parse(readFileSync(new URL('./compatibility.json', import.meta.url), 'utf8')).exact;
const revision = execFileSync('git', ['-C', exact, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
if (revision !== pin) throw new Error(`The compatibility tests require Exact ${pin}. Found ${revision}.`);
const subject = process.cwd();
const { name } = JSON.parse(readFileSync(join(subject, 'package.json'), 'utf8'));
const fixtures = option('--fixture', 'the fixture app directory, such as test/select') ?? 'test';
const holdsApp = (path) => existsSync(join(subject, path, 'app.contract'));
const apps = holdsApp(fixtures) ? [fixtures] : existsSync(join(subject, fixtures)) ? readdirSync(join(subject, fixtures), { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => `${fixtures}/${entry.name}`).filter(holdsApp).sort() : [];
if (!apps.length) throw new Error(`${fixtures} holds no app.contract, and no directory in it does.`);
const dirs = [];
const grep = option('--grep', 'the text a test or check name contains');
const chromiumOnly = process.argv.includes('--chromium-only');
const shards = Number(process.env.TEST_TOTAL_SHARDS ?? 1);
const shard = Number(process.env.TEST_SHARD_INDEX ?? 0);
if (process.env.TEST_SHARD_STATUS_FILE) writeFileSync(process.env.TEST_SHARD_STATUS_FILE, '');

function testBlocks(app, source) {
  const lines = source.split('\n');
  const starts = lines.flatMap((line, at) => (/^test\s/.test(line) ? [at] : []));
  const shared = lines.flatMap((line, at) => (at > (starts[0] ?? lines.length) && /^\S/.test(line) && !/^test\s/.test(line) ? [at + 1] : []));
  const nameOf = (start) => {
    const declared = /^test\s+("(?:[^"\\]|\\.)*")/.exec(lines[start]);
    if (!declared) throw new Error(`${app}/app.test.contract line ${start + 1}: a test declaration this runner cannot read the name of.`);
    return JSON.parse(declared[1]);
  };
  return {
    head: lines.slice(0, starts[0] ?? lines.length),
    shared,
    blocks: starts.map((start, index) => ({ name: nameOf(start), lines: lines.slice(start, starts[index + 1] ?? lines.length) })),
  };
}

function select(app, { tests, checks, webkitChecks }) {
  const named = (unit) => grep === null || unit.name.toLowerCase().includes(grep.toLowerCase());
  const units = [
    ...tests.map((unit) => ({ kind: 'test', unit })),
    ...checks.filter((check) => !check.afterAll).map((unit) => ({ kind: 'check', unit })),
    ...webkitChecks.map((unit) => ({ kind: 'webkit', unit })),
  ];
  const matched = units.filter(({ unit }) => named(unit));
  const finals = checks.filter((check) => check.afterAll);
  const namedFinals = finals.filter(named);
  if (grep !== null && matched.length === 0 && namedFinals.length === 0) return null;
  const mine = matched.filter((_, index) => index % shards === shard);
  const of = (kind) => mine.filter((entry) => entry.kind === kind).map((entry) => entry.unit);
  const chosen = { tests: of('test'), checks: of('check'), webkitChecks: of('webkit') };
  if (chosen.checks.length) chosen.checks.push(...finals);
  else if (shard === 0) chosen.checks.push(...namedFinals);
  if (grep !== null || shards > 1) {
    const where = `${apps.length > 1 ? `${app}, ` : ''}${shards > 1 ? `shard ${shard + 1} of ${shards}` : 'this run'}`;
    console.log(`${where}: ${chosen.tests.length} of ${tests.length} web tests, ${chosen.checks.length} of ${checks.length} checks, ${chosen.webkitChecks.length} of ${webkitChecks.length} WebKit checks`);
  }
  return chosen;
}

function writable(path) {
  const stat = statSync(path);
  chmodSync(path, stat.mode | 0o200);
  if (stat.isDirectory()) for (const entry of readdirSync(path)) writable(join(path, entry));
}

let declared = null;
function declaredCopy() {
  if (declared) return declared;
  declared = mkdtempSync(join(tmpdir(), 'exact-ui-sdk-package-'));
  dirs.push(declared);
  cpSync(subject, declared, { recursive: true, dereference: true, filter: (path) => path !== join(subject, 'test') });
  return declared;
}

function fixture(appDir) {
  const dir = mkdtempSync(join(tmpdir(), 'exact-ui-sdk-test-'));
  dirs.push(dir);
  cpSync(appDir, dir, { recursive: true, dereference: true });
  writable(dir);
  const dependency = join(dir, 'node_modules', name);
  mkdirSync(dependency, { recursive: true });
  const source = process.env.TEST_TARGET ? declaredCopy() : subject;
  cpSync(join(source, 'package.json'), join(dependency, 'package.json'));
  cpSync(join(source, 'src'), join(dependency, 'src'), { recursive: true });
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'fixture', private: true, dependencies: { [name]: '*' } }));
  writeFileSync(join(dir, 'app.json'), JSON.stringify({ name: 'Controls', app: { id: 'dev.example.controls', name: 'Controls' }, web_mounted_references: true, host: { web: {} }, ...(existsSync(join(appDir, 'app.json')) ? (({ data, intents, host }) => ({ data, intents, host: { web: { head: host?.web?.head } } }))(JSON.parse(readFileSync(join(appDir, 'app.json'), 'utf8'))) : {}) }));
  return dir;
}

function resolveExactBin() {
  const candidates = [
    process.env.EXACT_BIN,
    join(exact, 'target', 'release', 'exact'),
    join(exact, 'target', 'debug', 'exact'),
  ].filter(Boolean);
  for (const bin of candidates) {
    if (existsSync(bin)) return bin;
  }
  throw new Error(`Exact 3 binary not found under ${exact}/target/{debug,release}/exact. Run \`npm run exact:setup\`.`);
}

function buildStaticWebFixture(exactBin, dir) {
  const webDist = join(dir, 'target', 'web-dist');
  const res = spawnSync(
    exactBin,
    ['--static-web', 'build', dir, '--out', webDist, '--dev', '--test-hooks', '--json'],
    { encoding: 'utf8', env: { ...process.env, EXACT_FEEDBACK: '0' } },
  );
  if (res.status !== 0) {
    console.error((res.stdout || res.stderr || '').slice(0, 1500));
  }
  return { status: res.status ?? 1, webDist };
}

async function startStaticServer(distDir) {
  const mime = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.css': 'text/css; charset=utf-8', '.wasm': 'application/wasm' };
  const server = createServer((req, res) => {
    const clean = decodeURIComponent((req.url ?? '/').split('?')[0] ?? '/').replace(/^\/+/, '');
    const file = join(distDir, clean || 'index.html');
    if (!existsSync(file) || !statSync(file).isFile()) {
      res.writeHead(404);
      res.end('Not Found');
      return;
    }
    res.writeHead(200, { 'content-type': mime[extname(file).toLowerCase()] ?? 'application/octet-stream' });
    res.end(readFileSync(file));
  });
  await new Promise((resolveListen, rejectListen) => {
    server.once('error', rejectListen);
    server.listen(0, '127.0.0.1', resolveListen);
  });
  const addr = server.address();
  return {
    origin: `http://127.0.0.1:${addr.port}`,
    close: () => new Promise((done) => server.close(() => done())),
  };
}

const KEY_INFO = {
  Tab: ['Tab', 9], Enter: ['Enter', 13, '\r'], Escape: ['Escape', 27], Backspace: ['Backspace', 8],
  Delete: ['Delete', 46], ' ': ['Space', 32, ' '], Space: ['Space', 32, ' '],
  ArrowUp: ['ArrowUp', 38], ArrowDown: ['ArrowDown', 40], ArrowLeft: ['ArrowLeft', 37], ArrowRight: ['ArrowRight', 39],
  Home: ['Home', 36], End: ['End', 35], PageUp: ['PageUp', 33], PageDown: ['PageDown', 34],
};

async function openExact3Session(webDist, { features = [] } = {}) {
  const server = await startStaticServer(webDist);
  const { cdpBrowser } = await import(pathToFileURL(join(exact, 'tools/browser/launch.mjs')).href);
  const args = ['--no-sandbox', ...(features.length ? [`--enable-features=${features.join(',')}`] : [])];
  const browser = await cdpBrowser({ args });
  const hostLog = [];
  const { sessionId } = await browser.page('about:blank');
  const call = (method, params = {}) => browser.cdp.send(method, params, sessionId);
  const evaluate = async (expression) => {
    const res = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (res.exceptionDetails) {
      throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text || 'evaluate failed');
    }
    return res.result?.value;
  };
  const onEvent = (msg) => {
    if (msg.sessionId && msg.sessionId !== sessionId) return;
    if (msg.method === 'Runtime.exceptionThrown') {
      hostLog.push(`exception: ${msg.params?.exceptionDetails?.exception?.description || msg.params?.exceptionDetails?.text || 'exception'}`);
    } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params?.type === 'error') {
      const text = (msg.params.args ?? []).map((a) => a.value ?? a.description ?? '').join(' ');
      hostLog.push(`console.error: ${text}`);
    }
  };
  browser.cdp.listeners.push(onEvent);
  await call('Page.enable');
  await call('Runtime.enable');
  await call('DOM.enable');
  await call('Accessibility.enable');
  await call('Emulation.setFocusEmulationEnabled', { enabled: true });
  await call('Emulation.setDeviceMetricsOverride', { width: 1000, height: 900, deviceScaleFactor: 1, mobile: false });
  await call('Page.navigate', { url: `${server.origin}/` });
  await evaluate(`new Promise((resolve) => {
    const ready = () => { if (document.body && document.body.children.length > 0) return resolve(true); setTimeout(ready, 15); };
    ready();
  })`);

  const settle = async () => {
    await evaluate(`(async () => {
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const finite = (document.getAnimations?.() ?? []).filter((a) => {
        const t = a.effect?.getComputedTiming?.();
        return t && Number.isFinite(t.activeDuration) && t.activeDuration > 0 && a.playState === 'running';
      });
      if (finite.length) {
        await Promise.race([
          Promise.allSettled(finite.map((a) => a.finished)),
          new Promise((r) => setTimeout(r, 500)),
        ]);
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      }
    })()`);
  };

  const queryEl = (testId) => `document.querySelector('[data-testid=${JSON.stringify(testId)}]')`;

  return {
    carrier: { evaluate, call },
    clock: async (cmd) => {
      if (cmd === 'settle') {
        await settle();
        return;
      }
      if (typeof cmd === 'string' && cmd.startsWith('+')) {
        const ms = Number(cmd.slice(1));
        await evaluate(`(async () => {
          if (typeof globalThis.exactClockNow === 'number') globalThis.exactClockNow += ${ms};
          await new Promise((r) => setTimeout(r, ${Math.min(ms, 20)}));
        })()`);
        await settle();
      }
    },
    tap: async (testId, opts = {}) => {
      const box = await evaluate(`((el) => {
        if (!el) throw new Error('tap: element not found: ' + ${JSON.stringify(testId)});
        el.scrollIntoView({ block: 'center', inline: 'center' });
        const r = el.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      })(${queryEl(testId)})`);
      const modifiers = opts.modifiers ?? 0;
      const clicks = opts.dblclick ? 2 : 1;
      for (let c = 1; c <= clicks; c += 1) {
        await call('Input.dispatchMouseEvent', { type: 'mousePressed', x: box.x, y: box.y, button: 'left', buttons: 1, clickCount: c, modifiers });
        await call('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box.x, y: box.y, button: 'left', buttons: 0, clickCount: c, modifiers });
      }
      await settle();
    },
    type: async (testId, input) => {
      await evaluate(`((el) => {
        if (!el) throw new Error('type: element not found: ' + ${JSON.stringify(testId)});
        if (document.activeElement !== el) el.focus();
      })(${queryEl(testId)})`);
      if (typeof input === 'string') {
        await call('Input.insertText', { text: input });
      } else if (input && typeof input.key === 'string') {
        const parts = input.key.split('+');
        const raw = parts.pop();
        const held = { Alt: ['AltLeft', 18, 1], Control: ['ControlLeft', 17, 2], Meta: ['MetaLeft', 91, 4], Shift: ['ShiftLeft', 16, 8] };
        let modifiers = 0;
        for (const mod of parts) {
          if (mod in held) {
            const [heldCode, heldVk, bit] = held[mod];
            modifiers |= bit;
            await call('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: mod, code: heldCode, windowsVirtualKeyCode: heldVk, modifiers });
          }
        }
        const info = KEY_INFO[raw];
        const key = raw === 'Space' ? ' ' : raw;
        const code = info ? info[0] : (raw.length === 1 && /[a-zA-Z]/.test(raw) ? `Key${raw.toUpperCase()}` : raw);
        const vk = info ? info[1] : (raw.length === 1 ? raw.toUpperCase().charCodeAt(0) : 0);
        const text = info?.[2] ?? (raw.length === 1 && modifiers === 0 ? raw : undefined);
        await call('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, modifiers, ...(text ? { text, unmodifiedText: text } : {}) });
        await call('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, modifiers });
        for (const mod of [...parts].reverse()) {
          if (mod in held) {
            const [heldCode, heldVk, bit] = held[mod];
            modifiers &= ~bit;
            await call('Input.dispatchKeyEvent', { type: 'keyUp', key: mod, code: heldCode, windowsVirtualKeyCode: heldVk, modifiers });
          }
        }
      }
      await settle();
    },
    prefer: async (facts) => {
      if (facts?.reducedMotion != null) {
        await call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: facts.reducedMotion ? 'reduce' : 'no-preference' }] });
      }
      await settle();
    },
    tree: async () => {
      const [{ root }, { nodes }] = await Promise.all([
        call('DOM.getDocument', { depth: -1, pierce: true }),
        call('Accessibility.getFullAXTree', {}),
      ]);
      const byBackend = new Map();
      const walkDom = (node) => {
        if (!node) return;
        const attrs = {};
        if (Array.isArray(node.attributes)) {
          for (let i = 0; i < node.attributes.length; i += 2) {
            attrs[node.attributes[i]] = node.attributes[i + 1];
          }
        }
        if (node.backendNodeId != null) byBackend.set(node.backendNodeId, { testId: attrs['data-testid'] ?? null, domId: attrs.id ?? null });
        if (node.children) for (const ch of node.children) walkDom(ch);
        if (node.shadowRoots) for (const sr of node.shadowRoots) walkDom(sr);
      };
      walkDom(root);
      const axIndexByNodeId = new Map();
      const elements = [];
      for (const n of nodes ?? []) {
        if (n.ignored) continue;
        const role = n.role?.value ?? '';
        if (!role || role === 'none' || role === 'generic' || role === 'InlineTextBox' || role === 'StaticText' || role === 'RootWebArea') continue;
        const domInfo = n.backendDOMNodeId != null ? byBackend.get(n.backendDOMNodeId) : null;
        const states = {};
        for (const p of n.properties ?? []) {
          if (p.value?.type === 'boolean' || p.value?.type === 'booleanOrUndefined') {
            if (p.value.value === true || p.value.value === false) states[p.name] = p.value.value;
          } else if (p.value?.type === 'tristate') {
            states[p.name] = p.value.value === 'true' ? true : p.value.value === 'false' ? false : p.value.value;
          } else if (p.value?.type === 'idref' && p.value.relatedNodes?.[0]?.backendDOMNodeId != null) {
            states[p.name] = p.value.relatedNodes[0].backendDOMNodeId;
          } else if (p.value?.value !== undefined) {
            states[p.name] = p.value.value;
          }
        }
        const i = elements.length;
        axIndexByNodeId.set(n.nodeId, i);
        elements.push({
          i,
          id: n.backendDOMNodeId ?? null,
          role: role === 'textField' ? 'textbox' : role,
          name: n.name?.value ?? '',
          ...(n.description?.value ? { description: n.description.value } : {}),
          value: n.value?.value ?? null,
          testId: domInfo?.testId ?? null,
          domId: domInfo?.domId ?? null,
          via: domInfo?.testId ? 'self' : 'none',
          parent: axIndexByNodeId.get(n.parentId) ?? null,
          states,
        });
      }
      return { ax: { elements, findings: [], truncated: false, coverage: { complete: true } } };
    },
    logs: async () => ({ host: [...hostLog], lines: [] }),
    close: async () => {
      const idx = browser.cdp.listeners.indexOf(onEvent);
      if (idx >= 0) browser.cdp.listeners.splice(idx, 1);
      await browser.close();
      await server.close();
    },
  };
}

const PAGE_ERROR = /^(console\.error|exception|error):/;
const FRAME_MS = 16;
const pageErrors = [];
const AX_LIMIT = 2000;
const TEXT = `const normal = (value) => value.replace(/[\\u200b\\u00ad]/g, '').trim().replace(/\\s+/g, ' ');
  const skip = (el) => ['SCRIPT', 'NOSCRIPT', 'STYLE'].includes(el.nodeName) || Boolean(document.head && document.head.contains(el));
  const full = (el) => {
    if (el.nodeType === 1 && skip(el)) return '';
    if (el instanceof HTMLInputElement && ['submit', 'button', 'reset'].includes(el.type)) return el.value;
    let out = '';
    for (let child = el.firstChild; child; child = child.nextSibling) {
      if (child.nodeType === 3) out += child.nodeValue || '';
      else if (child.nodeType === 1) out += full(child);
    }
    if (el.shadowRoot) out += full(el.shadowRoot);
    return out;
  };
  const exactText = (needle) => { const want = normal(needle); return (el) => normal(full(el)) === want; };
  const laxText = (needle) => { const want = normal(needle).toLowerCase(); return (el) => normal(full(el)).toLowerCase().includes(want); };
  const selfMatches = (el, matches) => !skip(el) && matches(el) && ![...el.children].some((child) => matches(child)) && !(el.shadowRoot && matches(el.shadowRoot));
  const deep = (root) => {
    const out = [];
    const walk = (node) => {
      for (const child of node.children) {
        out.push(child);
        walk(child);
        if (child.shadowRoot) walk(child.shadowRoot);
      }
    };
    walk(root);
    if (root.shadowRoot) walk(root.shadowRoot);
    return out;
  };`;
const CODES = `const codes = (root) => deep(root).filter((el) => el instanceof HTMLInputElement && el.autocomplete === 'one-time-code').map((input) => input.parentElement);
  const slotsOf = (code) => [...code.children[0].children];
  const describe = (slot) => ({ testId: slot.dataset.testid ?? null, text: slot.textContent, active: Boolean(slot.querySelector('[data-testid*="-active-"]')), caret: Boolean(slot.querySelector('[data-testid*="-caret-"]')) });`;
const VISIBLE = `const visible = (el) => {
  const style = getComputedStyle(el);
  if (style.display === 'contents') {
    for (let child = el.firstChild; child; child = child.nextSibling) {
      if (child.nodeType === 1 && visible(child)) return true;
      if (child.nodeType === 3) { const range = document.createRange(); range.selectNode(child); const box = range.getBoundingClientRect(); if (box.width > 0 && box.height > 0) return true; }
    }
    return false;
  }
  if (!el.checkVisibility() || style.visibility !== 'visible') return false;
  const box = el.getBoundingClientRect();
  return box.width > 0 && box.height > 0;
};`;
const REFUSED_TRAP = /refused action: Trap\(/;
const hostErrors = async (s) => { const logs = await s.logs({ all: true }); return [...logs.host.filter((line) => PAGE_ERROR.test(line)), ...(logs.lines ?? []).filter((line) => REFUSED_TRAP.test(line))]; };
const UNTIL_MS = 5000;
const until = async (probe, expected, what, timeout = UNTIL_MS) => {
  const end = Date.now() + timeout;
  for (;;) {
    const actual = await probe();
    if (isDeepStrictEqual(actual, expected)) return;
    if (Date.now() >= end) throw new Error(`${what}: ${JSON.stringify(actual)} after ${timeout} ms of real time, expected ${JSON.stringify(expected)}`);
    await sleep(50);
  }
};

function session(s) {
  const settle = () => s.clock('settle');
  const byTestId = (reply, testId) => reply.ax.elements.find((element) => element.testId === testId && element.via === 'self');
  const query = (testId) => `document.querySelector('[data-testid=${JSON.stringify(testId)}]')`;
  const axTree = async () => {
    const reply = await s.tree(null, { ax: true, limit: AX_LIMIT });
    if (reply.ax?.truncated || reply.ax?.coverage?.complete !== true) throw new Error(`tree --ax is incomplete: ${JSON.stringify(reply.ax?.truncated ?? reply.ax?.coverage ?? null)}`);
    return reply;
  };
  const own = (element) => (element.via === 'self' ? element.testId ?? null : null);
  const normal = (text) => String(text ?? '').replace(/[\u200b\u00ad]/g, '').trim().replace(/\s+/g, ' ');
  const nameMatches = (actual, name, exact) => (exact ? normal(actual) === normal(name) : normal(actual).toUpperCase().includes(normal(name).toUpperCase()));
  const matches = async (role, name, { exact = false } = {}) => (await axTree()).ax.elements.filter((element) => element.role === role && nameMatches(element.name, name, exact));
  const named = async (role, name, options) => (await matches(role, name, options)).map(own);
  const namedIn = async (container, role, name, options) => {
    const found = await matches(role, name, options);
    const inside = await s.carrier.evaluate(`((card, testIds) => testIds.map((tid) => { const el = tid ? document.querySelector('[data-testid=' + JSON.stringify(tid) + ']') : null; return Boolean(card && el && card.contains(el)); }))(${query(container)}, ${JSON.stringify(found.map((element) => element.testId))})`);
    return found.filter((_, index) => inside[index]).map(own);
  };
  const single = (found, what) => {
    if (found.length !== 1) throw new Error(`${what}: ${found.length} found by role and name`);
    if (found[0] === null) throw new Error(`${what}: found without a test ID of its own to drive it by`);
    return found[0];
  };
  const one = async (role, name, options) => single(await named(role, name, options), `${role} "${name}"`);
  const focusedTestId = () => s.carrier.evaluate('document.activeElement?.dataset?.testid ?? null');
  const keyFocused = async (testId, key) => {
    const focused = await focusedTestId();
    if (focused !== testId) throw new Error(`key ${JSON.stringify(key)}: focus is on ${JSON.stringify(focused)}, not ${JSON.stringify(testId)}`);
    await s.type(testId, { key });
    await settle();
  };
  const byText = (text) => s.carrier.evaluate(`((text) => {
    ${TEXT}
    const matches = exactText(text);
    return deep(document.body).filter((el) => selfMatches(el, matches)).map((el) => el.dataset?.testid ?? null);
  })(${JSON.stringify(text)})`);
  const textTarget = async (text) => {
    const found = await byText(text);
    if (found.length !== 1) throw new Error(`text "${text}": ${found.length} found by exact text`);
    if (found[0] === null) throw new Error(`text "${text}": found without a test ID to drive it by`);
    return found[0];
  };
  const card = (testId, body) => s.carrier.evaluate(`((card) => { if (!card) return null; ${body} })(${query(testId)})`);
  return {
    named,
    namedIn,
    one,
    pressIn: async (container, role, name, options) => { await s.tap(single(await namedIn(container, role, name, options), `${role} "${name}" in ${container}`)); await settle(); },
    press: async (role, name, options) => { await s.tap(await one(role, name, options)); await settle(); },
    focusNamed: async (role, name, options) => { await s.carrier.evaluate(`${query(await one(role, name, options))}.focus()`); await settle(); },
    typeNamed: async (role, name, text, options) => { await s.type(await one(role, name, options), text); await settle(); },
    keyNamed: async (role, name, key, options) => { await s.type(await one(role, name, options), { key }); await settle(); },
    keyFocused,
    keyAtFocus: async (key) => {
      const focused = await focusedTestId();
      if (focused === null) throw new Error(`key ${JSON.stringify(key)}: nothing with a test ID has focus`);
      await s.type(focused, { key });
      await settle();
    },
    evaluate: (expression) => s.carrier.evaluate(expression),
    carrierCall: (method, params) => s.carrier.call(method, params), async callTool(tool, args = {}) { const reply = await s.op({ op: 'call', tool, args: JSON.stringify(args), door: 'agent' }); await settle(); return { reply, intents: (await s.state()).intents }; },
    focusWithin: (role) => s.carrier.evaluate(`Boolean(document.activeElement?.closest(${JSON.stringify(`[role="${role}"]`)}))`),
    boxOf: (testId) => s.carrier.evaluate(`((el) => { if (el.getBoundingClientRect().bottom < 0 || el.getBoundingClientRect().top > innerHeight) el.scrollIntoView({ block: 'center' }); const { left, top, width, height } = el.getBoundingClientRect(); return { x: left, y: top, width, height }; })(${query(testId)})`),
    mouseAt: async (x, y, { button = 'left', steps = 1, to = null } = {}) => {
      const press = (kind, at) => s.carrier.call('Input.dispatchMouseEvent', { type: kind, x: at[0], y: at[1], button, buttons: kind === 'mouseReleased' ? 0 : button === 'right' ? 2 : 1, clickCount: 1 });
      await s.carrier.call('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none' });
      await press('mousePressed', [x, y]);
      let at = [x, y];
      if (to) {
        for (let step = 1; step <= steps; step += 1) {
          at = [x + ((to[0] - x) * step) / steps, y + ((to[1] - y) * step) / steps];
          await s.carrier.call('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at[0], y: at[1], button, buttons: button === 'right' ? 2 : 1 });
        }
      }
      await press('mouseReleased', at);
      await settle();
    },
    hover: async (testId) => {
      const [x, y] = await s.carrier.evaluate(`(({ left, top, width, height }) => [left + width / 2, top + height / 2])(${query(testId)}.getBoundingClientRect())`);
      await s.carrier.call('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none' });
      await settle();
    },
    byText,
    pressText: async (text) => { await s.tap(await textTarget(text)); await settle(); },
    doubleClickText: async (text) => { await s.tap(await textTarget(text), { dblclick: true }); await settle(); },
    lastAction: async () => s.carrier.evaluate(`${query(await one('status', 'Last action'))}?.textContent ?? null`),
    statusText: async (name) => s.carrier.evaluate(`${query(await one('status', name))}?.textContent ?? null`),
    mouseClickOn: async (testId) => {
      const [x, y] = await s.carrier.evaluate(`(({ left, top, width, height }) => [left + width / 2, top + height / 2])(${query(testId)}.getBoundingClientRect())`);
      await s.carrier.call('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
      await s.carrier.call('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
      await settle();
    },
    wait: async (ms) => { if (!Number.isFinite(ms) || ms < 0) throw new Error(`wait: ${ms} is not a finite, non-negative number of milliseconds`); let done = 0; do { const step = Math.min(FRAME_MS, ms - done); await s.clock(`+${step}`); done += step; } while (done < ms); await settle(); },
    realWait: (ms) => s.carrier.evaluate(`new Promise((resolve) => setTimeout(resolve, ${ms}))`),
    until,
    touchTap: async (testId) => {
      await s.carrier.call('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
      await settle();
      const [x, y] = await s.carrier.evaluate(`(({ left, top, width, height }) => [left + width / 2, top + height / 2])(${query(testId)}.getBoundingClientRect())`);
      await s.carrier.call('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      await s.carrier.call('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await settle();
    },
    prefer: async (facts) => { await s.prefer(facts); await settle(); },
    mouseClickAt: async (x, y) => {
      await s.carrier.call('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
      await s.carrier.call('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
      await settle();
    },
    keyIn: async (container, key) => {
      const input = await card(container, `const inputs = card.querySelectorAll('input'); return inputs.length === 1 && document.activeElement === inputs[0] ? inputs[0].dataset.testid ?? null : null;`);
      if (input === null) throw new Error(`key ${JSON.stringify(key)}: focus is not on the one input in ${container}`);
      await keyFocused(input, key);
    },
    insertText: async (text) => { await s.carrier.call('Input.insertText', { text }); await settle(); },
    text: (testId) => s.carrier.evaluate(`${query(testId)}?.textContent ?? null`),
    value: (testId) => s.carrier.evaluate(`${query(testId)}?.value ?? null`),
    focusedId: focusedTestId,
    count: (selector) => s.carrier.evaluate(`document.querySelectorAll(${JSON.stringify(selector)}).length`),
    shownErrors: (container) => s.carrier.evaluate(`(() => { ${VISIBLE} const root = ${container ? query(container) : 'document'}; return root ? [...root.querySelectorAll('[aria-live], [id$="-error"], [data-testid$="-error"]')].filter((node) => visible(node)).map((node) => node.dataset.testid || node.id || null) : null; })()`),
    pageErrors: async () => [...pageErrors, ...(await hostErrors(s))],
    ownErrors: () => hostErrors(s),
    focus: async (testId) => { await s.carrier.evaluate(`${query(testId)}.focus()`); await settle(); },
    blur: async () => { await s.carrier.evaluate('document.activeElement?.blur()'); await settle(); },
    visible: (testId) => s.carrier.evaluate(`(() => { ${VISIBLE} const el = ${query(testId)}; return el ? visible(el) : false; })()`),
    cardInput: (testId) => card(testId, `const inputs = card.querySelectorAll('input'); return inputs.length === 1 ? { testId: inputs[0].dataset.testid ?? null, value: inputs[0].value, disabled: inputs[0].disabled, invalid: inputs[0].getAttribute('aria-invalid'), focused: document.activeElement === inputs[0] } : { count: inputs.length };`),
    focusCardInput: async (testId) => { await card(testId, `card.querySelector('input')?.focus(); return null;`); await settle(); },
    cardSlots: (testId, id) => card(testId, `return [...card.querySelectorAll(${JSON.stringify(`[data-testid^="${id}-slot-"]`)})].map((slot) => slot.textContent).join('');`),
    cardsWithoutInput: (prefix) => s.carrier.evaluate(`[...document.querySelectorAll(${JSON.stringify(`[data-testid^="${prefix}"]`)})].filter((card) => !card.querySelector('input')).map((card) => card.dataset.testid)`),
    pasteAt: async (testId, start, end, text, { cancel = null, keep = false, direction = 'forward', followAnyway = false } = {}) => {
      await s.carrier.evaluate(`((el, text, cancel, keep, followAnyway) => {
        window.__pasteInputs = [];
        window.__pasteHear = (event) => window.__pasteInputs.push(event.target.value);
        addEventListener('input', window.__pasteHear, true);
        if (cancel) addEventListener('paste', (event) => { if (cancel !== 'stopOnly') event.preventDefault(); if (cancel !== 'prevent') event.stopImmediatePropagation(); }, { once: true, capture: true });
        if (!keep) el.setSelectionRange(${start}, ${end}, ${JSON.stringify(direction)});
        const data = new DataTransfer();
        data.setData('text/plain', text);
        if (!el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true })) && !followAnyway) return;
        if (!el.dispatchEvent(new InputEvent('beforeinput', { inputType: 'insertFromPaste', data: text, bubbles: true, cancelable: true }))) return;
        el.setRangeText(text, el.selectionStart, el.selectionEnd, 'end');
        el.dispatchEvent(new InputEvent('input', { inputType: 'insertFromPaste', data: text, bubbles: true }));
      })(${query(testId)}, ${JSON.stringify(text)}, ${JSON.stringify(cancel)}, ${keep}, ${followAnyway})`);
      await settle();
      return s.carrier.evaluate(`(() => { removeEventListener('input', window.__pasteHear, true); return window.__pasteInputs; })()`);
    },
    compose: async (text) => { await s.carrier.call('Input.imeSetComposition', { text, selectionStart: text.length, selectionEnd: text.length }); await settle(); },
    errorsContaining: (text) => s.carrier.evaluate(`((text) => { ${VISIBLE} ${TEXT} const matches = laxText(text); return deep(document.body).filter((node) => node.matches('[aria-live], [id$="-error"], [data-testid$="-error"]') && visible(node) && matches(node)).map((node) => node.dataset.testid || node.id || null); })(${JSON.stringify(text)})`),
    textWithin: (container, text) => s.carrier.evaluate(`((root, text) => {
      if (!root) return null;
      ${TEXT}
      const matches = laxText(text);
      return deep(root).filter((el) => selfMatches(el, matches)).map((el) => el.dataset?.testid ?? null);
    })(${container ? query(container) : 'document'}, ${JSON.stringify(text)})`),
    slotIn: async (container, id, index) => {
      const testId = `${id}-slot-${index}`;
      const inside = await s.carrier.evaluate(`Boolean(${query(container)}?.contains(${query(testId)}))`);
      if (!inside) throw new Error(`${testId} is not inside ${container}`);
      return testId;
    },
    codes: (container) => s.carrier.evaluate(`((root) => {
      if (!root) return null;
      ${TEXT}
      ${CODES}
      return codes(root).map((code) => ({ input: code.querySelector('input').dataset.testid ?? null, containsForm: Boolean(code.querySelector('form, [role="form"]')), slots: slotsOf(code).map(describe) }));
    })(${container ? query(container) : 'document'})`),
    slotsIn: (container) => s.carrier.evaluate(`((root) => {
      if (!root) return null;
      ${TEXT}
      ${CODES}
      return codes(root).flatMap((code) => slotsOf(code).map(describe));
    })(${container ? query(container) : 'document'})`),
    rawType: async (text) => {
      for (const character of text) {
        const upper = character.toUpperCase();
        const layout = /^[A-Za-z]$/.test(character) ? [`Key${upper}`, upper.charCodeAt(0)] : /^[0-9]$/.test(character) ? [`Digit${character}`, character.charCodeAt(0)] : character === '-' ? ['Minus', 189] : character === ' ' ? ['Space', 32] : null;
        if (!layout) {
          await s.carrier.call('Input.insertText', { text: character });
          continue;
        }
        const [code, windowsVirtualKeyCode] = layout;
        await s.carrier.call('Input.dispatchKeyEvent', { type: 'keyDown', key: character, code, windowsVirtualKeyCode, text: character, unmodifiedText: character });
        await s.carrier.call('Input.dispatchKeyEvent', { type: 'keyUp', key: character, code, windowsVirtualKeyCode });
      }
      await settle();
    },
    largestText: async (screen) => {
      const { largestText, systemAlert } = await import(pathToFileURL(join(exact, 'scripts/verify.mjs')).href);
      const unalerted = (state) => ({
        ...state,
        navigation: state?.navigation && { ...state.navigation, popover: state.navigation.popover?.kind === 'confirmation' ? null : state.navigation.popover },
        dialog: state?.dialog?.kind === 'alert' ? null : state?.dialog,
        surface: state?.surface?.kind === 'alert' ? null : state?.surface,
      });
      const view = new Proxy(s, {
        get(target, key) {
          if (key === 'state') return async (...args) => unalerted(await target.state(...args));
          const value = Reflect.get(target, key, target);
          return typeof value === 'function' ? value.bind(target) : value;
        },
      });
      if (systemAlert(await view.state())) throw new Error(`largest text size on ${screen}: the session view still reports a system alert, so verify would judge nothing`);
      const result = await largestText(view, screen);
      if (result == null) throw new Error(`largest text size on ${screen}: verify returned no reading`);
      if (result.error) throw new Error(`largest text size on ${screen}: ${result.error}`);
      if (!Array.isArray(result.lines)) throw new Error(`largest text size on ${screen}: verify returned no lines`);
      return result.lines;
    },
    keyAtPage: async (chord) => {
      const parts = chord.split('+');
      const key = parts.pop();
      const held = { Alt: ['AltLeft', 18, 1], Control: ['ControlLeft', 17, 2], Shift: ['ShiftLeft', 16, 8] };
      for (const name of parts) if (!(name in held)) throw new Error(`keyAtPage: no modifier ${name}`);
      const codes = { Tab: [9, 'Tab'], Enter: [13, 'Enter'], Escape: [27, 'Escape'], ArrowUp: [38, 'ArrowUp'], ArrowDown: [40, 'ArrowDown'], ArrowLeft: [37, 'ArrowLeft'], ArrowRight: [39, 'ArrowRight'], Home: [36, 'Home'], End: [35, 'End'], PageUp: [33, 'PageUp'], PageDown: [34, 'PageDown'], F6: [117, 'F6'], KeyT: [84, 'KeyT', 't'], KeyB: [66, 'KeyB', 'b'], KeyV: [86, 'KeyV', 'V'], KeyA: [65, 'KeyA', 'a'], Space: [32, 'Space', ' '], KeyP: [80, 'KeyP', 'P'] };
      if (!(key in codes)) throw new Error(`keyAtPage: no key code for ${key}`);
      const [windowsVirtualKeyCode, code, name = key] = codes[key];
      let modifiers = 0;
      for (const modifier of parts) {
        const [heldCode, heldKey, bit] = held[modifier];
        modifiers |= bit;
        await s.carrier.call('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: modifier, code: heldCode, windowsVirtualKeyCode: heldKey, modifiers });
      }
      await s.carrier.call('Input.dispatchKeyEvent', { type: 'keyDown', key: name, code, windowsVirtualKeyCode, nativeVirtualKeyCode: windowsVirtualKeyCode, modifiers });
      await s.carrier.call('Input.dispatchKeyEvent', { type: 'keyUp', key: name, code, windowsVirtualKeyCode, nativeVirtualKeyCode: windowsVirtualKeyCode, modifiers });
      for (const modifier of [...parts].reverse()) {
        const [heldCode, heldKey, bit] = held[modifier];
        modifiers &= ~bit;
        await s.carrier.call('Input.dispatchKeyEvent', { type: 'keyUp', key: modifier, code: heldCode, windowsVirtualKeyCode: heldKey, modifiers });
      }
      await settle();
    },
    enterAtPage: async () => {
      await s.carrier.call('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r', unmodifiedText: '\r' });
      await s.carrier.call('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
      await settle();
    },
    rawKeys: async (keys) => {
      const codes = { ArrowUp: 38, ArrowDown: 40, ArrowLeft: 37, ArrowRight: 39 };
      for (const key of keys) {
        if (!(key in codes)) throw new Error(`rawKeys: no key code for ${key}`);
        await s.carrier.call('Input.dispatchKeyEvent', { type: 'rawKeyDown', key, code: key, windowsVirtualKeyCode: codes[key] });
        await s.carrier.call('Input.dispatchKeyEvent', { type: 'keyUp', key, code: key, windowsVirtualKeyCode: codes[key] });
      }
      await settle();
    },
    rawKey: async (key) => {
      const codes = { Backspace: 8, Tab: 9, Enter: 13, ArrowLeft: 37, ArrowRight: 39 };
      if (!(key in codes)) throw new Error(`rawKey: no key code for ${key}`);
      await s.carrier.call('Input.dispatchKeyEvent', { type: 'rawKeyDown', key, code: key, windowsVirtualKeyCode: codes[key] });
      await s.carrier.call('Input.dispatchKeyEvent', { type: 'keyUp', key, code: key, windowsVirtualKeyCode: codes[key] });
      await settle();
    },
    forceInput: async (testId, text) => {
      await s.carrier.evaluate(`((el, text) => { el.value = text; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', data: text, bubbles: true })); })(${query(testId)}, ${JSON.stringify(text)})`);
      await settle();
    },
    scriptPaste: async (text) => {
      await s.carrier.evaluate(`((text) => {
        const data = new DataTransfer();
        data.setData('text/plain', text);
        document.activeElement?.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
      })(${JSON.stringify(text)})`);
      await settle();
    },
    tap: async (testId) => { await s.tap(testId); await settle(); },
    tapWith: async (testId, modifiers) => { await s.tap(testId, { modifiers }); await settle(); },
    burst: async (keys) => {
      const codes = { ArrowUp: ['ArrowUp', 38], ArrowDown: ['ArrowDown', 40], ' ': ['Space', 32], Shift: ['ShiftLeft', 16] };
      for (const [type, key, modifiers = 0] of keys) {
        if (!(key in codes)) throw new Error(`burst: no key code for ${key}`);
        const [code, windowsVirtualKeyCode] = codes[key];
        await s.carrier.call('Input.dispatchKeyEvent', { type, key, code, windowsVirtualKeyCode, modifiers, ...(type === 'keyDown' && key === ' ' ? { text: ' ' } : {}) });
      }
      await settle();
    },
    type: async (testId, text) => { await s.type(testId, text); await settle(); },
    key: async (testId, key) => { await s.type(testId, { key }); await settle(); },
    picker: async (testId) => {
      const { ax } = await axTree();
      const control = byTestId({ ax }, testId);
      if (!control) return null;
      const popup = ax.elements.find((element) => element.parent === control.i && element.via === 'ancestor');
      const options = ax.elements.filter((element) => popup && element.parent === popup.i && element.role === 'option');
      const active = popup?.states?.activedescendant;
      return {
        role: control.role,
        name: control.name,
        value: control.value ?? null,
        expanded: control.states.expanded ?? null,
        focused: control.states.focused === true,
        highlighted: active === undefined || control.states.expanded !== true ? null : options.find((option) => option.id === active)?.name ?? null,
        options: options.map((option) => [option.name, ...['selected', 'disabled'].filter((state) => option.states[state] === true)].join(' ')),
      };
    },
    ax: async (testId) => byTestId(await axTree(), testId),
    findings: async () => (await axTree()).ax.findings,
    elements: async () => (await axTree()).ax.elements,
    exposed: async (testId) => (await axTree()).ax.elements.some((element) => element.testId === testId),
    doubleClick: async (testId) => { await s.tap(testId, { dblclick: true }); await settle(); },
    dropFiles: async (testId, paths) => { await s.tap(testId, { drop: paths }); await settle(); },
    dragFilesOver: async (testId, paths) => { await s.tap(testId, { dragenter: paths }); await settle(); },
    dragFilesAway: async (testId) => { await s.tap(testId, { dragleave: true }); await settle(); },
    pasteFiles: async (testId, paths) => { await s.type(testId, { clipboard: 'paste', text: '', files: paths }); await settle(); },
    pick: async (testId, paths) => { await s.type(`@${testId}`, `${paths.join('\n')}\n`); await settle(); },
    pickCancel: async (testId) => { await s.tap(`@${testId}`, { choice: 'cancel' }); await settle(); },
    selection: () => s.carrier.evaluate('getSelection().toString()'),
    attribute: (testId, attribute) => s.carrier.evaluate(`document.querySelector('[data-testid=${JSON.stringify(testId)}]')?.getAttribute(${JSON.stringify(attribute)}) ?? null`),
    range: (testId) => s.carrier.evaluate(`(({ selectionStart, selectionEnd, selectionDirection }) => [selectionStart, selectionEnd, selectionDirection])(document.querySelector('[data-testid=${JSON.stringify(testId)}]'))`),
    select: async (testId, start, end, direction = 'forward') => { await s.carrier.evaluate(`document.querySelector('[data-testid=${JSON.stringify(testId)}]').setSelectionRange(${start}, ${end}, ${JSON.stringify(direction)})`); await settle(); },
    equal: (actual, expected, what) => {
      if (!isDeepStrictEqual(actual, expected)) throw new Error(`${what}: ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`);
    },
  };
}

function webkitSession(browser, url) {
  const stepped = new WeakSet();
  const advance = async (page, ms) => {
    if (!stepped.has(page)) throw new Error("advance: the page was not loaded with clock: 'playwright'");
    if (!Number.isFinite(ms) || ms < 0) throw new Error(`advance: ${ms} is not a finite, non-negative number of milliseconds`);
    let done = 0;
    do { const step = Math.min(FRAME_MS, ms - done); await page.clock.runFor(step); done += step; } while (done < ms);
    await page.waitForTimeout(150);
  };
  const settle = async (page) => { await page.waitForTimeout(150); if (stepped.has(page)) await advance(page, FRAME_MS); };
  const pageTime = async (page) => {
    const now = await page.evaluate(() => performance.now());
    if (!Number.isInteger(now)) throw new Error(`the page's clock reads ${now}, not a whole millisecond`);
    return now;
  };
  const advanceTo = async (page, time) => {
    const now = await pageTime(page);
    if (time < now) throw new Error(`advanceTo: ${time} is before the page's time, ${now}`);
    await advance(page, time - now);
  };
  const alignDeadline = async (page, ms, side) => {
    if (!['early', 'late'].includes(side)) throw new Error(`alignDeadline: side ${JSON.stringify(side)} is neither 'early' nor 'late'`);
    const offset = (side === 'early' ? 1 : 0) - ((await pageTime(page)) + ms);
    await advance(page, ((offset % FRAME_MS) + FRAME_MS) % FRAME_MS);
  };
  const stamp = async (page, testId, type) => {
    const key = `${testId} ${type}`;
    await page.locator(`[data-testid="${testId}"]`).evaluate((el, [key, type]) => {
      window.__stamps ??= {};
      delete window.__stamps[key];
      el.addEventListener(type, () => { window.__stamps[key] ??= performance.now(); }, { capture: true, once: true });
    }, [key, type]);
    return async () => {
      const at = await page.evaluate((key) => window.__stamps?.[key] ?? null, key);
      if (at === null) throw new Error(`no ${type} reached ${testId}`);
      return at;
    };
  };
  const contexts = [];
  const errors = [];
  const pageAt = async (button, { touch = false, clock = 'agent', init = '' } = {}) => {
    if (!['agent', 'playwright', 'real'].includes(clock)) throw new Error(`pageAt: clock ${JSON.stringify(clock)} is none of 'agent', 'playwright' and 'real'`);
    const context = await browser.newContext({ hasTouch: touch, viewport: { width: 1000, height: 900 } });
    contexts.push(context); await context.addInitScript(init);
    const address = new URL(url);
    if (clock === 'real') address.searchParams.delete('agent');
    if (clock === 'playwright') {
      address.searchParams.delete('agent');
      const epoch = Number(address.searchParams.get('epoch') ?? Date.now());
      await context.clock.install({ time: epoch - 1000 });
      await context.clock.pauseAt(epoch);
    }
    const page = await context.newPage();
    if (clock === 'playwright') stepped.add(page);
    page.on('pageerror', (error) => errors.push(`exception: ${error.message}`));
    page.on('console', (message) => message.type() === 'error' && errors.push(`console.error: ${message.text()}`));
    await page.goto(address.href); await settle(page);
    await page.locator('[data-testid="page-root"]').waitFor();
    await settle(page);
    if (button) { await page.locator(`[data-testid="${button}"]`).click(); await settle(page); }
    return page;
  };
  const at = (page, testId) => page.locator(`[data-testid="${testId}"]`);
  return {
    pageAt,
    focusedId: (page) => page.evaluate(() => (document.activeElement === document.body ? 'body' : document.activeElement?.dataset?.testid ?? null)),
    ringed: (page) => page.evaluate(() => [...document.querySelectorAll(':focus-visible')].map((el) => el.dataset.testid ?? el.nodeName)),
    checked: (page, testId) => at(page, testId).evaluate((el) => el.checked),
    focus: async (page, testId) => { await at(page, testId).focus(); await settle(page); },
    key: async (page, key) => { await page.keyboard.press(key); await settle(page); },
    click: async (page, testId, options) => { await at(page, testId).click(options); await settle(page); },
    hoverOn: async (page, testId) => { await at(page, testId).hover(); await settle(page); },
    moveAway: async (page) => { await page.mouse.move(990, 890, { steps: 4 }); await settle(page); },
    tapOn: async (page, testId) => { await at(page, testId).tap(); await settle(page); },
    scriptClick: async (page, testId) => { await at(page, testId).evaluate((el) => el.click()); await settle(page); },
    pressFromBeside: async (page, from, testId) => {
      const start = await at(page, from).boundingBox();
      const end = await at(page, testId).boundingBox();
      await page.mouse.move(start.x + start.width + 40, start.y + start.height / 2);
      await page.mouse.down();
      await page.mouse.move(end.x + 2, end.y + end.height / 2, { steps: 4 });
      await page.mouse.up();
      await settle(page);
    },
    advance,
    advanceTo,
    alignDeadline,
    frameAtOrAfter: (time) => Math.ceil(time / FRAME_MS) * FRAME_MS,
    stamp,
    errors: () => [...errors],
    close: async () => { for (const context of contexts) await context.close(); },
    equal: (actual, expected, what) => {
      if (!isDeepStrictEqual(actual, expected)) throw new Error(`${what}: ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`);
    },
  };
}

function runWebTests(exactBin, dir) {
  const files = readdirSync(dir).filter((f) => f.endsWith('.test.contract')).sort().map((f) => join(dir, f));
  let failed = 0;
  for (const file of files) {
    if (files.length > 1) console.log(`# ${relative(process.cwd(), file)}`);
    const result = spawnSync(exactBin, ['test', 'web', file], {
      cwd: dir,
      stdio: 'inherit',
      env: { ...process.env, EXACT_FEEDBACK: '0' },
    });
    if (result.error) throw result.error;
    failed = (result.status ?? 1) || failed;
  }
  return failed;
}

async function runChecks(dir, webDist, checks, webkitChecks) {
  pageErrors.length = 0;
  let failed = 0;
  for (const check of checks) {
    const s = await openExact3Session(webDist, { features: check.features ?? [] });
    let passed = false;
    try {
      await s.clock('settle');
      await check.run(session(s));
      passed = true;
    } catch (error) {
      failed += 1;
      console.log(`check "${check.name}": FAIL\n  ${error.message}`);
    } finally {
      const errors = (await hostErrors(s)).filter((line) => !(check.expectedErrors ?? []).includes(line.replace(/^(console\.error|exception|error): (exact: request \d+ )?/, '')));
      pageErrors.push(...errors.map((line) => `${check.name}: ${line}`));
      if (passed && errors.length) {
        failed += 1;
        console.log(`check "${check.name}": FAIL\n  console errors and page errors in its session: ${JSON.stringify(errors)}`);
      } else if (passed) console.log(`check "${check.name}": ok`);
      await s.close();
    }
  }
  let webkitRuns = 0;
  if (webkitChecks.length) {
    const server = await startStaticServer(webDist);
    const url = `${server.origin}/`;
    const clients = [join(exact, 'node_modules/playwright-core'), ...(process.env.EXACT_UI_SDK_WEBKIT_CLIENTS ?? '').split(':').filter(Boolean)];
    try {
      for (const client of clients) {
        const { webkit } = await import(pathToFileURL(join(client, 'index.mjs')).href);
        let browser;
        try {
          browser = await webkit.launch();
        } catch (error) {
          throw new Error(`the WebKit checks need Playwright's WebKit: node ${join(client, 'cli.js')} install webkit\n  ${error.message.split('\n')[0]}`);
        }
        const build = JSON.parse(readFileSync(join(client, 'browsers.json'), 'utf8')).browsers.find((entry) => entry.name === 'webkit').revision;
        try {
          for (const check of webkitChecks) {
            const w = webkitSession(browser, url);
            webkitRuns += 1;
            try {
              await check.run(w);
              w.equal(w.errors(), [], 'console errors and page errors in WebKit');
              console.log(`check "${check.name}" (WebKit ${build}): ok`);
            } catch (error) {
              failed += 1;
              console.log(`check "${check.name}" (WebKit ${build}): FAIL\n  ${error.message}`);
            } finally {
              await w.close();
            }
          }
        } finally {
          await browser.close();
        }
      }
    } finally {
      await server.close();
    }
  }
  console.log(`${checks.length + webkitRuns - failed} passed, ${failed} failed`);
  return failed;
}

try {
  process.env.EXACT_FEEDBACK = '0';
  const exactBin = resolveExactBin();
  const partial = grep !== null || shards > 1;
  let failed = false;
  let matched = false;
  for (const app of apps) {
    const appDir = join(subject, app);
    const testFiles = readdirSync(appDir).filter((file) => file.endsWith('.test.contract'));
    if (partial && testFiles.some((file) => file !== 'app.test.contract')) throw new Error(`--grep and shards choose web tests from ${app}/app.test.contract alone; found ${testFiles.filter((file) => file !== 'app.test.contract').join(', ')}.`);
    const testFile = join(appDir, 'app.test.contract');
    const { head, shared, blocks } = testBlocks(app, partial && existsSync(testFile) ? readFileSync(testFile, 'utf8') : '');
    const ax = join(appDir, 'app.ax.mjs');
    const all = existsSync(ax) ? (await import(pathToFileURL(ax).href)).default : [];
    if (apps.length > 1 && !partial) console.log(`${app}:`);
    const chosen = select(app, { tests: blocks, checks: all.filter((check) => !check.engine), webkitChecks: chromiumOnly ? [] : all.filter((check) => check.engine === 'webkit') });
    if (!chosen) continue;
    matched = true;
    const hasTests = Boolean(testFiles.length && (!partial || chosen.tests.length));
    const hasChecks = Boolean(chosen.checks.length || chosen.webkitChecks.length);
    if (!hasTests && !hasChecks) continue;
    const dir = fixture(appDir);
    if (hasTests && partial && chosen.tests.length < blocks.length) {
      if (shared.length) throw new Error(`${app}/app.test.contract can be run in part only while no top-level line other than a test follows its first test; found ${shared.map((line) => `line ${line}`).join(', ')}.`);
      writeFileSync(join(dir, 'app.test.contract'), [...head, ...chosen.tests.flatMap((block) => block.lines), ''].join('\n'));
    }
    const { status: built, webDist } = buildStaticWebFixture(exactBin, dir);
    if (built) {
      if (hasChecks) throw new Error('the accessibility checks could not build the fixture');
      failed = true;
      continue;
    }
    const tests = hasTests ? runWebTests(exactBin, dir) : 0;
    const checks = hasChecks ? await runChecks(dir, webDist, chosen.checks, chosen.webkitChecks) : 0;
    if (tests || checks) failed = true;
  }
  if (grep !== null && !matched) {
    if (!process.env.TEST_TARGET) throw new Error(`--grep ${JSON.stringify(grep)} matches no test or check name.`);
    console.log(`--grep ${JSON.stringify(grep)} matches no test or check name in this app.`);
  }
  process.exitCode = failed ? 1 : 0;
} finally {
  const { closeSharedCdpBrowsers } = await import(pathToFileURL(join(exact, 'tools/browser/launch.mjs')).href).catch(() => ({}));
  if (closeSharedCdpBrowsers) await closeSharedCdpBrowsers().catch(() => {});
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
}
