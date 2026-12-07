import { readFileSync } from 'node:fs';

const CORPUS = JSON.parse(readFileSync(new URL('./preferences-corpus.json', import.meta.url), 'utf8'));
const CHUNK = 100;

const keyOf = (evaluate, area, name) => evaluate(`Object.keys(${area}).find((key) => key.endsWith(${JSON.stringify(`/${name}`)})) ?? null`);
const otherTab = (evaluate, area, key, value) => evaluate(`((area, key, value) => {
  const old = area.getItem(key);
  if (value === null) area.removeItem(key); else area.setItem(key, value);
  dispatchEvent(new StorageEvent('storage', { key, oldValue: old, newValue: value, storageArea: area, url: location.href }));
})(${area}, ${JSON.stringify(key)}, ${JSON.stringify(value)})`);

export default [
  {
    name: 'Preferences colorSchemeOf reads the Sec-CH-Prefers-Color-Scheme hint, quoted or not',
    async run({ tap, text, equal }) {
      await tap('page-preferences');
      equal((await text('scheme-hints')).split(' '), ['dark', 'light', 'dark'], 'colorSchemeOf of "dark" quoted, light and "dark" quoted with spaces around');
    },
  },
  {
    name: 'Preferences colorSchemeOf reads a missing or unknown hint as unknown',
    async run({ tap, text, equal }) {
      await tap('page-preferences');
      equal((await text('scheme-unknown')).split(' '), ['unknown', 'unknown'], 'colorSchemeOf of no hint and of "no-preference"');
    },
  },
  {
    name: 'Preferences pointerKindOf guesses a finger from ?1, a mouse from ?0, and nothing without the hint',
    async run({ tap, text, equal }) {
      await tap('page-preferences');
      equal((await text('pointer-hints')).split(' '), ['[coarse/none]', '[fine/hover]', '[/]'], 'pointerKindOf of ?1, ?0 and no hint');
    },
  },
  {
    name: 'Preferences colorSchemeOf and pointerKindOf answer as upstream\'s over every hint in the recorded corpus',
    async run({ tap, evaluate, equal }) {
      await tap('page-preferences-corpus');
      const wrong = [];
      for (let at = 0; at < CORPUS.cases.length; at += CHUNK) {
        const chunk = CORPUS.cases.slice(at, at + CHUNK);
        await evaluate(`((el, value) => { el.value = value; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="preferences-corpus"]'), ${JSON.stringify(chunk.map(([hint]) => hint).join('\u{1c}'))})`);
        const got = await evaluate(`[...document.querySelectorAll('[data-testid^="preferences-corpus-"]')].map((el) => el.textContent)`);
        equal(got.length, chunk.length, `the number of answers from ${JSON.stringify(chunk[0][0])}`);
        chunk.forEach(([hint, scheme, pointer, hover], i) => {
          const expected = `${scheme} [${pointer}/${hover}]`;
          if (got[i] !== expected) wrong.push(`${JSON.stringify(hint)} gave ${got[i]}, expected ${expected}`);
        });
      }
      equal(wrong, [], `hints whose answers differ from upstream's, of ${CORPUS.cases.length}`);
    },
  },
  {
    name: 'Preference recipe keeps its value in localStorage, and hears another tab write and remove it, but not another key or sessionStorage',
    async run({ tap, text, evaluate, wait, equal }) {
      await tap('page-tone');
      await tap('tone-medium');
      const key = await keyOf(evaluate, 'localStorage', 'skinTone');
      equal(key === null ? null : await evaluate(`localStorage.getItem(${JSON.stringify(key)})`), '"medium"', 'the kept skin tone');
      await otherTab(evaluate, 'localStorage', key, '"dark"');
      await wait(16);
      equal(await text('tone-shown'), 'dark', 'the tone after another tab chose dark');
      await otherTab(evaluate, 'localStorage', key.replace(/skinTone$/, 'density'), '"light"');
      await otherTab(evaluate, 'sessionStorage', key, '"light"');
      await wait(16);
      equal(await text('tone-shown'), 'dark', 'the tone after another key and sessionStorage changed');
      await otherTab(evaluate, 'localStorage', key, null);
      await wait(16);
      equal(await text('tone-shown'), 'default', 'the tone after another tab removed it');
      await tap('tone-dark');
      equal(await evaluate(`localStorage.getItem(${JSON.stringify(key)})`), '"dark"', 'the kept skin tone before forget');
      await tap('tone-forget');
      equal(await text('tone-shown'), 'default', 'the tone after forget');
      equal(await evaluate(`localStorage.getItem(${JSON.stringify(key)})`), null, 'the storage key removed by forget');
    },
  },
  {
    name: 'Preference recipe shows a chosen value when the browser refuses to save it',
    async run({ tap, text, evaluate, equal }) {
      await tap('page-tone');
      await tap('tone-medium');
      equal(await text('tone-shown'), 'medium', 'the tone once medium is saved');
      const key = await keyOf(evaluate, 'localStorage', 'skinTone');
      const kept = () => (key === null ? null : evaluate(`localStorage.getItem(${JSON.stringify(key)})`));
      equal(await kept(), '"medium"', 'the kept skin tone before the browser refuses');
      await evaluate(`Storage.prototype.setItem = function () { throw new DOMException('Full', 'QuotaExceededError'); }`);
      await tap('tone-dark');
      equal(await text('tone-shown'), 'dark', 'the tone after a choice the browser could not save');
      equal(await kept(), '"medium"', 'the kept skin tone after the refused write');
      await tap('tone-light');
      equal(await text('tone-shown'), 'light', 'the tone after a second choice');
    },
  },
  {
    name: 'Colour scheme recipe keeps a chosen scheme the browser refuses to save',
    async run({ tap, text, evaluate, equal }) {
      await tap('page-scheme');
      await evaluate(`Storage.prototype.setItem = function () { throw new DOMException('Blocked', 'SecurityError'); }`);
      await tap('scheme-dark');
      equal(await text('scheme-choice'), 'dark', 'the choice the browser could not save');
      equal(await evaluate('document.documentElement.style.colorScheme'), 'dark', 'the page\'s color-scheme');
    },
  },
  {
    name: 'Session recipe keeps a tab\'s value in sessionStorage, apart from localStorage',
    async run({ tap, type, evaluate, equal }) {
      await tap('page-draft');
      await type('draft-field', 'Notes');
      const key = await keyOf(evaluate, 'sessionStorage', '#window.draft');
      equal(key === null ? null : await evaluate(`sessionStorage.getItem(${JSON.stringify(key)})`), '"Notes"', 'the draft in sessionStorage');
      equal(await keyOf(evaluate, 'localStorage', 'draft'), null, 'a draft key in localStorage');
    },
  },
  {
    name: 'Colour scheme recipe puts the chosen scheme on the page and keeps it, and follows a choice another tab makes',
    async run({ tap, text, evaluate, wait, equal }) {
      await tap('page-scheme');
      await tap('scheme-dark');
      equal(await evaluate('document.documentElement.style.colorScheme'), 'dark', 'the page\'s color-scheme after Dark');
      equal(await evaluate(`localStorage.getItem(Object.keys(localStorage).find((key) => key.endsWith('/#scheme')) ?? '')`), '"dark"', 'the scheme Exact keeps');
      const key = await keyOf(evaluate, 'localStorage', 'scheme');
      await otherTab(evaluate, 'localStorage', key, '"light"');
      await wait(16);
      equal(await text('scheme-choice'), 'light', 'the choice after another tab chose light');
      equal(await evaluate('document.documentElement.style.colorScheme'), 'light', 'the page\'s color-scheme after another tab chose light');
      await otherTab(evaluate, 'localStorage', key, '"not a scheme"');
      await wait(16);
      equal(await text('scheme-choice'), 'system', 'the choice after another tab saved something that is no scheme');
      equal(await evaluate('document.documentElement.style.colorScheme'), '', 'the page\'s color-scheme once the choice is system');
    },
  },
  {
    name: 'Colour scheme recipe starts a new page of the app in the kept scheme, from Exact\'s script in the head',
    async run({ tap, evaluate, equal }) {
      await tap('page-scheme');
      await tap('scheme-dark');
      equal(await evaluate(`Boolean(document.head.querySelector('meta[name="exact-scheme"]') && document.head.querySelector('script[data-exact-scheme]'))`), true, 'the head\'s scheme key and script');
      const second = await evaluate(`(async () => {
        const page = new DOMParser().parseFromString(await (await fetch(location.pathname)).text(), 'text/html');
        for (const script of page.querySelectorAll('script:not([data-exact-scheme]), link[rel="modulepreload"]')) script.remove();
        const frame = document.createElement('iframe');
        frame.id = 'second-page';
        frame.style.width = '10px';
        frame.style.height = '10px';
        await new Promise((resolve) => { frame.addEventListener('load', resolve, { once: true }); frame.srcdoc = '<!doctype html>' + page.documentElement.outerHTML; document.body.append(frame); });
        const html = frame.contentDocument.documentElement;
        const seen = { scheme: html.style.colorScheme, script: Boolean(frame.contentDocument.head.querySelector('script[data-exact-scheme]')), scripts: frame.contentDocument.scripts.length, app: Boolean(frame.contentDocument.querySelector('[data-testid="page-root"]')) };
        frame.remove();
        return seen;
      })()`);
      equal(second, { scheme: 'dark', script: true, scripts: 1, app: false }, 'a second page of the app with only its head\'s scheme script, which runs before the app could: its color-scheme, whether it holds that script, how many scripts it holds and whether the app drew');
    },
  },
  {
    name: 'Viewport recipe reads how much the software keyboard covers, and lifts the composer by it',
    async run({ tap, text, evaluate, wait, equal }) {
      await tap('page-viewport');
      equal(await text('viewport-keyboard'), '0', 'the keyboard height with no keyboard');
      equal(await text('viewport-any-pointer'), 'fine hover', 'anyPointer and anyHover on the desktop browser');
      const bottoms = () => evaluate(`({ window: innerHeight, message: document.querySelector('[data-testid="viewport-message"]').getBoundingClientRect().bottom, toolbar: document.querySelector('[data-testid="viewport-toolbar"]').getBoundingClientRect().bottom })`);
      const before = await bottoms();
      equal(before.toolbar <= before.window && before.toolbar > before.window - 80, true, `whether the toolbar sits at the window's bottom before the keyboard: ${JSON.stringify(before)}`);
      await evaluate(`(() => { const keys = new EventTarget(); keys.boundingRect = { x: 0, y: innerHeight - 300, width: innerWidth, height: 300 }; keys.overlaysContent = true; Object.defineProperty(navigator, 'virtualKeyboard', { configurable: true, value: keys }); keys.dispatchEvent(new Event('geometrychange')); dispatchEvent(new Event('resize')); })()`);
      await wait(16);
      equal(await text('viewport-keyboard'), '300', 'the keyboard height with keys 300 px tall');
      const after = await bottoms();
      equal({ message: after.message, toolbar: after.toolbar }, { message: before.message - 300, toolbar: before.toolbar - 300 }, 'the bottoms of the message field and the toolbar with the keys up, 300 px higher');
      equal(after.toolbar <= after.window - 300, true, `whether the toolbar sits above the keys: ${JSON.stringify(after)}`);
    },
  },
  {
    name: 'Viewport recipe reads the safe areas the device sets',
    async run({ tap, text, evaluate, carrierCall, wait, equal }) {
      await tap('page-viewport');
      await carrierCall('Emulation.setSafeAreaInsetsOverride', { insets: { top: 47, right: 11, bottom: 34, left: 7 } });
      await evaluate(`dispatchEvent(new Event('resize'))`);
      await wait(16);
      equal(await text('viewport-safe-area'), '47 11 34 7', 'the safe areas, top, right, bottom and left');
      equal(await evaluate(`getComputedStyle(document.querySelector('[data-testid="viewport-composer"]')).paddingBottom`), '34px', 'the composer\'s bottom padding, the bottom safe area with no keyboard');
      await carrierCall('Emulation.setSafeAreaInsetsOverride', { insets: {} });
    },
  },
  {
    name: 'Preferences pages have no findings, and no layout finding at the largest text size',
    async run({ tap, findings, largestText, equal }) {
      await tap('page-scheme');
      equal(await findings(), [], 'findings on the colour scheme page');
      equal(await largestText('the colour scheme page'), [], 'largest text size findings on the colour scheme page');
    },
  },
  {
    name: 'WebKit: a preference kept in persisted state comes back after a reload',
    engine: 'webkit',
    async run({ pageAt, click, equal }) {
      const page = await pageAt('page-tone');
      await click(page, 'tone-dark');
      await page.reload();
      await page.locator('[data-testid="page-root"]').waitFor();
      await click(page, 'page-tone');
      equal(await page.locator('[data-testid="tone-shown"]').textContent(), 'dark', 'the tone after the reload');
    },
  },
];
