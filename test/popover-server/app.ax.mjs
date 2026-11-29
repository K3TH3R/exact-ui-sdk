import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

async function rendered() {
  const { pageServer } = await import(pathToFileURL(join(process.env.EXACT, 'host/web-js/render.mjs')).href);
  const serve = pageServer(join(process.env.EXACT_APP_DIR, 'target/web-dist'), undefined, () => {});
  const page = await serve('/', () => undefined);
  return { status: page.status, html: Buffer.from(page.body).toString() };
}

export default [
  {
    name: 'Sheet recipe on a page rendered for each request writes its dialog\'s role and the title that names it into the page\'s markup',
    async run({ equal }) {
      const page = await rendered();
      const dialog = page.html.match(/<dialog[^>]*>/)?.[0] ?? '';
      equal([page.status, /\brole="dialog"/.test(dialog), /\baria-labelledby="settings-title"/.test(dialog), /\baria-modal="true"/.test(dialog), /\bdata-presentation="sheet"/.test(dialog), /<[^>]*\bid="settings-title"[^>]*>Settings</.test(page.html)], [200, true, true, true, true, true], `the status and the dialog in the markup: ${dialog}`);
    },
  },
  {
    name: 'Sheet recipe open from the start is a modal dialog across the bottom of the window as the page appears, focused inside, and Done and its trigger close and open it again',
    async run({ evaluate, focusedId, mouseClickOn, equal }) {
      const live = () => evaluate(`(() => { const d = document.querySelector('[data-testid="settings"]'), r = d.getBoundingClientRect(); return [d.open, d.matches(':modal'), d.dataset.presentation, Math.round(r.bottom) === innerHeight, Math.round(r.width) === innerWidth]; })()`);
      equal([await live(), await focusedId()], [[true, true, 'sheet', true, true], 'settings-done'], 'the sheet and the focus as the page appears');
      await mouseClickOn('settings-done');
      equal((await live())[0], false, 'the sheet after Done');
      await mouseClickOn('settings-trigger');
      equal(await live(), [true, true, 'sheet', true, true], 'the sheet after a press on its trigger');
    },
  },
  {
    name: 'Sheet recipe page has no findings with its sheet open, and no layout finding at the largest text size',
    async run({ findings, largestText, equal }) {
      equal(await findings(), [], 'findings with the sheet open');
      equal(await largestText('the sheet recipe page'), [], 'largest text size findings with the sheet open');
    },
  },
];
