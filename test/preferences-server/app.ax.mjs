import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

async function rendered(hint) {
  const { pageServer } = await import(pathToFileURL(join(process.env.EXACT, 'host/web-js/render.mjs')).href);
  const serve = pageServer(join(process.env.EXACT_APP_DIR, 'target/web-dist'), undefined, () => {});
  const page = await serve('/', (name) => (name === 'sec-ch-prefers-color-scheme' ? hint : undefined));
  const html = Buffer.from(page.body).toString();
  const textOf = (testId) => html.match(new RegExp(`data-testid="${testId}"[^>]*>([^<]*)<`))?.[1] ?? null;
  const line = (name) => ['choice', 'system', 'resolved'].map((part) => textOf(`${name}-${part}`));
  return { status: page.status, vary: page.headers.vary ?? '', systemDefault: line('system-default'), lightDefault: line('light-default') };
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
];
