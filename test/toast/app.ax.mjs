const EXACT = { exact: true };
const pick = (element, keys) => element && Object.fromEntries(keys.map((key) => [key, key === 'states' ? element.states : element[key]]));

export default [
  {
    name: 'Toast page has no layout finding at the largest text size without toasts, other than its visually hidden live regions',
    async run({ tap, largestText, equal }) {
      const judged = (lines) => lines.filter((line) => !/^\s+clipped\s+toasts-(polite|assertive) /.test(line));
      await tap('page-toast');
      equal(judged(await largestText('the toast page')), [], 'largest text size findings on the toast page without toasts, other than the live regions clipping their text');
    },
  },
  {
    name: 'Toast has no layout finding at the largest text size, with toasts of every kind, focused or not, other than the toasts lying over the page',
    async run({ tap, press, keyAtPage, largestText, equal }) {
      const judged = (lines) => lines.filter((line) => !/^\s+clipped\s+toasts-(polite|assertive) /.test(line) && !/^\s+overlap\s+(?!toasts)/.test(line));
      await tap('page-toast');
      for (const name of ['Show toast', 'Show success', 'Show error']) await press('button', name, EXACT);
      equal(judged(await largestText('the toast page with three toasts')), [], 'largest text size findings with three toasts, other than page content under them and the live regions clipping their text');
      await keyAtPage('F6');
      equal(judged(await largestText('the toast page with a toast focused')), [], 'largest text size findings with a toast focused, other than page content under the toasts and the live regions clipping their text');
    },
  },
  {
    name: 'Toast shows its title, description and action in the Notifications region',
    async run({ tap, press, one, namedIn, visible, ax, equal }) {
      await tap('page-toast');
      await press('button', 'Show toast', EXACT);
      const toast = await one('listitem', 'Event created');
      equal(await visible(toast), true, 'the toast named Event created shown');
      const region = await one('region', 'Notifications');
      equal((await namedIn(region, 'listitem', '')).length, 1, 'the toasts in the region named Notifications');
      equal((await ax(toast)).description, 'Sunday, December 3 at 9:00 AM', 'the description of the toast');
      equal(await visible(await one('button', 'Undo')), true, 'the button named Undo shown');
      equal((await namedIn(toast, 'button', 'Undo')).length, 1, 'the button named Undo in the toast');
    },
  },
  {
    name: 'Toast shows the newest toast first',
    async run({ tap, press, one, namedIn, ax, equal }) {
      await tap('page-toast');
      await press('button', 'Show toast', EXACT);
      await press('button', 'Show success', EXACT);
      const items = await namedIn(await one('region', 'Notifications'), 'listitem', '');
      equal(items.length, 2, 'the toasts in the region');
      equal((await ax(items[0])).name, 'Changes saved', 'the name of the first toast');
    },
  },
  {
    name: 'Toast region sits on its side and alignment',
    async run({ tap, press, one, attribute, boxOf, equal }) {
      await tap('page-toast-top-start');
      await press('button', 'Show success', EXACT);
      const box = await boxOf(await one('listitem', 'Changes saved'));
      equal([box.y < 100, box.x < 100], [true, true], `the toast near the top start corner, at ${box.x}, ${box.y}`);
    },
  },
  {
    name: 'Toast region shows above the page, in the top layer',
    async run({ tap, press, one, visible, evaluate, equal }) {
      await tap('page-toast');
      await press('button', 'Show success', EXACT);
      equal(await visible(await one('listitem', 'Changes saved')), true, 'the toast named Changes saved shown');
      equal(await evaluate(`document.querySelector('[data-testid="toasts"]').matches(':popover-open')`), true, 'the region open in the top layer');
    },
  },
  {
    name: 'Toast of the loading type stays, and its caller updates it in place to the result',
    async run({ tap, press, one, named, visible, wait, equal }) {
      await tap('page-toast-400');
      await press('button', 'Save with promise', EXACT);
      equal(await visible(await one('listitem', 'Saving…')), true, 'the toast named Saving… once shown');
      await wait(300);
      equal(await visible(await one('listitem', 'Saved')), true, 'the toast named Saved once its caller updates it, past the page duration of 400 ms for the loading toast');
      equal((await named('listitem', '')).length, 1, 'the toasts after the update');
    },
  },
  {
    name: 'Toast with the ID of one showing updates it in place',
    async run({ tap, press, one, namedIn, visible, equal }) {
      await tap('page-toast');
      await press('button', 'Show Uploading', EXACT);
      await press('button', 'Show Uploaded', EXACT);
      equal(await visible(await one('listitem', 'Uploaded')), true, 'the toast named Uploaded shown');
      equal((await namedIn(await one('region', 'Notifications'), 'listitem', '')).length, 1, 'the toasts in the region');
    },
  },
  {
    name: 'Toast closes after its duration, and one that lasts forever stays',
    async run({ tap, press, one, named, visible, wait, equal }) {
      await tap('page-toast-400');
      await press('button', 'Show success', EXACT);
      equal(await visible(await one('listitem', 'Changes saved')), true, 'the toast named Changes saved shown');
      await wait(400);
      equal(await named('listitem', 'Changes saved'), [], 'the toast 400 ms after it showed');
      await tap('toast-back');
      await tap('page-toast-300');
      await press('button', 'Show Stays forever', EXACT);
      await wait(800);
      equal(await visible(await one('listitem', 'Stays')), true, 'the toast named Stays 800 ms later');
    },
  },
  {
    name: 'Toast closes on its Dismiss button',
    async run({ tap, press, pressIn, one, named, equal }) {
      await tap('page-toast');
      await press('button', 'Show toast', EXACT);
      await pressIn(await one('listitem', 'Event created'), 'button', 'Dismiss');
      equal(await named('listitem', 'Event created'), [], 'the toast named Event created after Dismiss');
    },
  },
  {
    name: 'Toast runs its action and closes',
    async run({ tap, press, pressIn, one, named, lastAction, text, equal }) {
      await tap('page-toast');
      await press('button', 'Show toast', EXACT);
      await pressIn(await one('listitem', 'Event created'), 'button', 'Undo');
      equal(await named('listitem', 'Event created'), [], 'the toast named Event created after Undo');
      equal(await lastAction(), 'action:Undo', 'the last action');
      equal(await text('toast-acts'), '1', 'the action calls after one press on Undo');
    },
  },
  {
    name: 'Toast closes on Escape while focused, unless it cannot be dismissed',
    async run({ tap, press, one, named, visible, focusNamed, keyAtPage, equal }) {
      await tap('page-toast');
      await press('button', 'Show success', EXACT);
      await focusNamed('listitem', 'Changes saved');
      await keyAtPage('Escape');
      equal(await named('listitem', 'Changes saved'), [], 'the toast named Changes saved after Escape');
      await press('button', 'Show Required', EXACT);
      await focusNamed('listitem', 'Required');
      await keyAtPage('Escape');
      equal(await visible(await one('listitem', 'Required')), true, 'the toast named Required after Escape');
    },
  },
  {
    name: 'Toast region mounted again after it left under the pointer resumes the toast timer once the pointer is elsewhere',
    async run({ tap, press, one, named, visible, hover, mouseAt, wait, equal, evaluate }) {
      await tap('page-toast-600');
      await tap('toast-region-away');
      await press('button', 'Show success', EXACT);
      await hover(await one('listitem', 'Changes saved'));
      await wait(400);
      equal(await named('listitem', 'Changes saved'), [], 'the toast while its region is gone');
      await mouseAt(0, 0);
      await evaluate(`document.querySelector('[data-testid="toast-region-back"]').click()`);
      await wait(16);
      equal(await visible(await one('listitem', 'Changes saved')), true, 'the toast as its region returns');
      await wait(1000);
      equal(await named('listitem', 'Changes saved'), [], 'the toast 1000 ms after its region returned with the pointer elsewhere');
    },
  },
  {
    name: 'Toast region mounted again after its toast\'s time ran out while it was gone closes that toast at once',
    async run({ tap, press, one, named, visible, text, count, wait, equal, evaluate }) {
      await tap('page-toast-600');
      await tap('toast-region-away');
      await press('button', 'Show success', EXACT);
      equal([await visible(await one('listitem', 'Changes saved')), await text('toast-flags')], [true, '- - -'], 'the toast and the pauses before its region leaves');
      await wait(400);
      equal(await count('[data-testid="toasts"]'), 0, 'the region 400 ms after it was asked to leave, before the toast\'s 600 ms ran out');
      await wait(600);
      equal(await named('listitem', 'Changes saved'), [], 'the toast while its region is gone');
      await evaluate(`document.querySelector('[data-testid="toast-region-back"]').click()`);
      await wait(0);
      equal([await named('listitem', 'Changes saved'), await count('[data-testid="toasts"]')], [[], 1], 'the toast and the region as the region returns, before the clock moves');
    },
  },
  {
    name: 'Toast pauses its timer while the pointer is over the region, and resumes when it leaves',
    async run({ tap, press, one, named, visible, hover, mouseAt, wait, equal }) {
      await tap('page-toast-600');
      await press('button', 'Show success', EXACT);
      await hover(await one('listitem', 'Changes saved'));
      await wait(1000);
      equal(await visible(await one('listitem', 'Changes saved')), true, 'the toast named Changes saved after 1000 ms under the pointer');
      await mouseAt(0, 0);
      await wait(600);
      equal(await named('listitem', 'Changes saved'), [], 'the toast 600 ms after the pointer left');
    },
  },
  {
    name: 'Toast pauses its timer while focus is in the region',
    async run({ tap, press, one, named, visible, focusNamed, wait, equal }) {
      await tap('page-toast-600');
      await press('button', 'Show success', EXACT);
      await focusNamed('listitem', 'Changes saved');
      await wait(1000);
      equal(await visible(await one('listitem', 'Changes saved')), true, 'the toast named Changes saved after 1000 ms with focus on it');
      await focusNamed('button', 'After', EXACT);
      await wait(600);
      equal(await named('listitem', 'Changes saved'), [], 'the toast 600 ms after focus left');
    },
  },
  {
    name: 'Toast region takes focus to the newest toast on F6, and back on F6 again',
    async run({ tap, press, one, focusNamed, keyAtPage, focusedId, equal }) {
      await tap('page-toast');
      await press('button', 'Show toast', EXACT);
      await press('button', 'Show success', EXACT);
      await focusNamed('button', 'Before', EXACT);
      await keyAtPage('F6');
      equal(await focusedId(), await one('listitem', 'Changes saved'), 'the focus after F6');
      await keyAtPage('F6');
      equal(await focusedId(), await one('button', 'Before', EXACT), 'the focus after F6 again');
    },
  },
  {
    name: 'Toast region takes the shortcut it is given and names it, and none turns it off',
    async run({ tap, press, one, focusNamed, keyAtPage, focusedId, attribute, equal }) {
      await tap('page-toast-alt-t');
      await press('button', 'Show success', EXACT);
      await focusNamed('button', 'Before', EXACT);
      await keyAtPage('Alt+KeyT');
      equal(await focusedId(), await one('listitem', 'Changes saved'), 'the focus after Alt+T');
      equal(await attribute(await one('region', 'Notifications'), 'aria-keyshortcuts'), 'Alt+T', 'aria-keyshortcuts on the region');
      await tap('toast-back');
      await tap('page-toast');
      await press('button', 'Show success', EXACT);
      equal(await attribute(await one('region', 'Notifications'), 'aria-keyshortcuts'), 'F6', 'aria-keyshortcuts on the region by default');
      await tap('toast-back');
      await tap('page-toast-no-shortcut');
      await press('button', 'Show success', EXACT);
      await focusNamed('button', 'Before', EXACT);
      await keyAtPage('F6');
      equal(await focusedId(), await one('button', 'Before', EXACT), 'the focus after F6 with no shortcut');
    },
  },
  {
    name: 'Toast moves focus to the next toast when the focused one closes, then back where it came from',
    async run({ tap, press, one, focusNamed, keyAtPage, focusedId, equal }) {
      await tap('page-toast');
      await press('button', 'Show toast', EXACT);
      await press('button', 'Show success', EXACT);
      await focusNamed('button', 'Before', EXACT);
      await keyAtPage('F6');
      equal(await focusedId(), await one('listitem', 'Changes saved'), 'the focus after F6');
      await keyAtPage('Escape');
      equal(await focusedId(), await one('listitem', 'Event created'), 'the focus after Escape');
      await keyAtPage('Escape');
      equal(await focusedId(), await one('button', 'Before', EXACT), 'the focus after Escape on the last toast');
      await press('button', 'Show toast', EXACT);
      await press('button', 'Show success', EXACT);
      await focusNamed('button', 'Before', EXACT);
      await keyAtPage('F6');
      await focusNamed('listitem', 'Event created');
      await keyAtPage('Escape');
      equal(await focusedId(), await one('listitem', 'Changes saved'), 'the focus after Escape on the oldest toast, with a newer one before it');
    },
  },
  {
    name: 'Toast region shows only as many toasts as it may, and the rest wait for room',
    async run({ tap, press, pressIn, one, named, namedIn, visible, equal }) {
      await tap('page-toast-max-2');
      for (const title of ['One', 'Two', 'Three']) await press('button', `Show ${title}`, EXACT);
      equal((await namedIn(await one('region', 'Notifications'), 'listitem', '')).length, 2, 'the toasts in the region');
      equal(await named('listitem', 'One', EXACT), [], 'the toast named One while two show');
      await pressIn(await one('listitem', 'Three'), 'button', 'Dismiss');
      equal(await visible(await one('listitem', 'One', EXACT)), true, 'the toast named One once Three is dismissed');
    },
  },
  {
    name: 'Toast closed and then updated by its caller stays closed, and the caller hears it was gone',
    async run({ tap, press, pressIn, one, named, lastAction, wait, equal }) {
      await tap('page-toast');
      await press('button', 'Save with promise', EXACT);
      await press('button', 'Dismiss all', EXACT);
      await wait(600);
      equal(await named('listitem', ''), [], 'the toasts after the loading toast closed and its update came');
      await press('button', 'Show Gone', EXACT);
      await pressIn(await one('listitem', 'Gone'), 'button', 'Dismiss');
      await press('button', 'Update Gone after it closed', EXACT);
      await wait(200);
      equal(await named('listitem', 'Back'), [], 'the toast named Back after the update');
      equal(await lastAction(), 'update after close: false', 'whether the toast was still there');
    },
  },
  {
    name: 'Toast pauses its timer while the window has no focus or the page is hidden, each on its own',
    async run({ tap, press, one, named, visible, prefer, focusNamed, wait, equal }) {
      await tap('page-toast-500');
      await press('button', 'Show success', EXACT);
      await prefer({ 'has-focus': 'false' });
      await wait(900);
      equal(await visible(await one('listitem', 'Changes saved')), true, 'the toast after 900 ms without the window focus');
      await prefer({ 'has-focus': 'true' });
      await wait(500);
      equal(await named('listitem', 'Changes saved'), [], 'the toast 500 ms after the window took focus back');
      await press('button', 'Show success', EXACT);
      await prefer({ 'visibility-state': 'hidden' });
      await wait(900);
      equal(await visible(await one('listitem', 'Changes saved')), true, 'the toast after 900 ms with the page hidden');
      await prefer({ 'visibility-state': 'visible' });
      await wait(500);
      equal(await named('listitem', 'Changes saved'), [], 'the toast 500 ms after the page showed again');
      await press('button', 'Show success', EXACT);
      await focusNamed('listitem', 'Changes saved');
      await prefer({ 'has-focus': 'false' });
      await prefer({ 'has-focus': 'true' });
      await wait(900);
      equal(await visible(await one('listitem', 'Changes saved')), true, 'the toast with focus in the region after the window took focus back');
    },
  },
  {
    name: 'Toast region leaves F6 to the browser while it has no toasts',
    async run({ tap, evaluate, equal }) {
      await tap('page-toast');
      const prevented = await evaluate(`(() => {
        let prevented = false;
        window.addEventListener('keydown', (event) => (prevented = event.defaultPrevented));
        document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'F6', bubbles: true, cancelable: true }));
        return prevented;
      })()`);
      equal(prevented, false, 'whether F6 was prevented with no toasts');
    },
  },
  {
    name: 'Toast region has no findings without toasts, with toasts of every kind, or with a toast focused',
    async run({ tap, press, one, namedIn, keyAtPage, focusedId, findings, equal }) {
      await tap('page-toast');
      equal(await findings(), [], 'findings without toasts');
      for (const name of ['Show toast', 'Show success', 'Show error']) await press('button', name, EXACT);
      equal((await namedIn(await one('region', 'Notifications'), 'listitem', '')).length, 3, 'the toasts in the region');
      equal(await findings(), [], 'findings with toasts of every kind');
      await keyAtPage('F6');
      equal(await focusedId(), await one('listitem', 'Upload failed'), 'the focus after F6');
      equal(await findings(), [], 'findings with a toast focused');
    },
  },
  {
    name: 'Toast is named by its title and described by its description',
    async run({ tap, press, one, namedIn, ax, equal }) {
      await tap('page-toast');
      await press('button', 'Show toast', EXACT);
      const [toast] = await namedIn(await one('region', 'Notifications'), 'listitem', 'Event created');
      equal(pick(await ax(toast), ['role', 'name', 'description']), { role: 'listitem', name: 'Event created', description: 'Sunday, December 3 at 9:00 AM' }, 'the toast');
    },
  },
  {
    name: 'Toast region exposes a list of toasts, each with its text and buttons, newest first',
    async run({ tap, press, elements, equal }) {
      await tap('page-toast');
      await press('button', 'Show toast', EXACT);
      await press('button', 'Show error', EXACT);
      const all = await elements();
      const start = all.findIndex((element) => element.role === 'region' && element.name === 'Notifications');
      equal(start >= 0, true, 'the region named Notifications');
      const inside = all.slice(start + 1).filter((element) => (element.testId ?? '').startsWith('toasts') && element.role !== 'generic').map((element) => [element.role, element.name]);
      equal(inside, [['list', ''], ['listitem', 'Upload failed'], ['StaticText', 'Upload failed'], ['StaticText', 'The file is too large.'], ['button', 'Dismiss'], ['listitem', 'Event created'], ['StaticText', 'Event created'], ['StaticText', 'Sunday, December 3 at 9:00 AM'], ['button', 'Undo'], ['button', 'Dismiss']], 'the list, toasts, their text and buttons in the region');
    },
  },
  {
    name: 'Toast caller can tell whether a toast it would update is still there',
    async run({ tap, press, pressIn, one, lastAction, equal }) {
      await tap('page-toast');
      await press('button', 'Show Gone', EXACT);
      await pressIn(await one('listitem', 'Gone'), 'button', 'Dismiss');
      await press('button', 'Update Gone after it closed', EXACT);
      equal(await lastAction(), 'update after close: false', 'whether the toast was still there');
    },
  },
  {
    name: 'Toast beyond the visible count keeps all its time until it shows',
    async run({ tap, press, one, named, visible, wait, equal }) {
      await tap('page-toast-max-1');
      await press('button', 'Show First', EXACT);
      await press('button', 'Show Second', EXACT);
      equal(await named('listitem', 'First'), [], 'the toast named First while Second shows');
      await wait(1500);
      equal(await visible(await one('listitem', 'First')), true, 'the toast named First once Second expires');
      await wait(1000);
      equal(await visible(await one('listitem', 'First')), true, 'the toast named First 1000 ms after it showed');
    },
  },
  {
    name: 'Toast region is no Notifications landmark while it has no toasts',
    async run({ tap, press, named, equal }) {
      await tap('page-toast');
      equal(await named('region', 'Notifications'), [], 'the region before any toast');
      await press('button', 'Show success', EXACT);
      equal((await named('region', 'Notifications')).length, 1, 'the region with a toast');
      await press('button', 'Dismiss all', EXACT);
      equal(await named('region', 'Notifications'), [], 'the region once every toast is dismissed');
    },
  },
  {
    name: 'Toast moves focus to the next toast when one focused by a mouse press closes',
    async run({ tap, press, pressIn, one, mouseClickOn, namedIn, focusedId, equal }) {
      await tap('page-toast');
      await press('button', 'Show toast', EXACT);
      await press('button', 'Show success', EXACT);
      const [dismiss] = await namedIn(await one('listitem', 'Changes saved'), 'button', 'Dismiss');
      await mouseClickOn(dismiss);
      equal(await focusedId(), await one('listitem', 'Event created'), 'the focus after a mouse press on Dismiss');
    },
  },
  {
    name: 'Toast announcements have live regions before the first toast, polite with its title and description, and assertive for an error',
    async run({ tap, press, count, evaluate, wait, equal }) {
      await tap('page-toast');
      equal([await count('[aria-live="polite"]:not([data-testid$="-error"])'), await count('[aria-live="assertive"]')], [1, 1], 'the polite and assertive live regions');
      const text = (which) => evaluate(`document.querySelector('[data-testid="toasts-${which}"]').textContent`);
      equal(await text('polite'), '', 'the polite region before any toast');
      equal([await evaluate(`document.querySelector('[data-testid="toasts-polite"]').getAttribute('aria-live')`), await evaluate(`document.querySelector('[data-testid="toasts-assertive"]').getAttribute('aria-live')`)], ['polite', 'assertive'], 'aria-live on the live regions');
      await press('button', 'Show toast', EXACT);
      await wait(200);
      equal(await text('polite'), 'Event created. Sunday, December 3 at 9:00 AM', 'the polite region 200 ms after Show toast');
      await press('button', 'Show error', EXACT);
      await wait(200);
      equal(await text('assertive'), 'Upload failed. The file is too large.', 'the assertive region 200 ms after Show error');
    },
  },
  {
    name: 'Toast announcements read toasts that arrive together as one, the newest first, without replacing the first before it is written',
    async run({ tap, press, wait, evaluate, equal }) {
      await tap('page-toast');
      await evaluate(`(() => { window.__heard = []; const region = document.querySelector('[data-testid="toasts-polite"]'); new MutationObserver(() => window.__heard.push(region.textContent)).observe(region, { childList: true, characterData: true, subtree: true }); })()`);
      await press('button', 'Show Saved', EXACT);
      await press('button', 'Show Synced', EXACT);
      await wait(200);
      equal(await evaluate(`document.querySelector('[data-testid="toasts-polite"]').textContent`), 'Synced. Saved', 'the polite region once both toasts are in');
      equal(await evaluate('window.__heard'), ['Synced. Saved'], 'every text the polite region held');
    },
  },
  {
    name: 'Toast announcements write a toast updated before its text is written once, with the new text',
    async run({ tap, press, wait, named, evaluate, equal }) {
      const watch = () => evaluate(`(() => { window.__heard = []; const region = document.querySelector('[data-testid="toasts-polite"]'); new MutationObserver(() => window.__heard.push(region.textContent)).observe(region, { childList: true, characterData: true, subtree: true }); })()`);
      const heard = () => evaluate('window.__heard');
      await tap('page-toast');
      await watch();
      await press('button', 'Update Uploading before it is read', EXACT);
      await wait(300);
      equal(await heard(), ['Uploaded'], 'every text the polite region held');
    },
  },
  {
    name: 'Toast announcements write nothing for a toast dismissed before its text is written',
    async run({ tap, press, wait, named, evaluate, equal }) {
      const watch = () => evaluate(`(() => { window.__heard = []; const region = document.querySelector('[data-testid="toasts-polite"]'); new MutationObserver(() => window.__heard.push(region.textContent)).observe(region, { childList: true, characterData: true, subtree: true }); })()`);
      const heard = () => evaluate('window.__heard');
      await tap('page-toast');
      await watch();
      await press('button', 'Add Flash and dismiss it at once', EXACT);
      await wait(300);
      equal([await heard(), await named('listitem', '')], [[], []], 'every text the polite region held, and the toasts');
    },
  },
  {
    name: 'Toast announcements write nothing for a toast that expired before its text is written',
    async run({ tap, press, wait, named, evaluate, equal }) {
      const watch = () => evaluate(`(() => { window.__heard = []; const region = document.querySelector('[data-testid="toasts-polite"]'); new MutationObserver(() => window.__heard.push(region.textContent)).observe(region, { childList: true, characterData: true, subtree: true }); })()`);
      const heard = () => evaluate('window.__heard');
      await tap('page-toast');
      await watch();
      await press('button', 'Show Brief', EXACT);
      await wait(300);
      equal([await heard(), await named('listitem', 'Brief')], [[], []], 'every text the polite region held, and the toast named Brief');
    },
  },
  {
    name: 'Toast announcements write three toasts added 50 ms apart as one',
    async run({ tap, press, wait, evaluate, equal }) {
      const watch = () => evaluate(`(() => { window.__heard = []; const region = document.querySelector('[data-testid="toasts-polite"]'); new MutationObserver(() => window.__heard.push(region.textContent)).observe(region, { childList: true, characterData: true, subtree: true }); })()`);
      const heard = () => evaluate('window.__heard');
      await tap('page-toast-max-6');
      await watch();
      await press('button', 'Add three toasts 50 ms apart', EXACT);
      await wait(1000);
      equal(await heard(), ['Spaced 3. Spaced 2. Spaced 1'], 'every text the polite region held');
    },
  },
  {
    name: 'Toast focused when the caller adds another that pushes it out of view moves focus to the new one',
    async run({ tap, press, one, focusNamed, keyAtPage, focusedId, evaluate, wait, equal }) {
      await tap('page-toast-max-1');
      await press('button', 'Show First', EXACT);
      await focusNamed('button', 'Before', EXACT);
      await keyAtPage('F6');
      equal(await focusedId(), await one('listitem', 'First'), 'the focus after F6');
      await evaluate(`document.querySelector('[data-testid="toast-second"]').click()`);
      await wait(17);
      equal(await focusedId(), await one('listitem', 'Second'), 'the focus once the caller added Second');
    },
  },
  {
    name: 'Toast focused when the caller dismisses it moves focus to the waiting toast it reveals',
    async run({ tap, press, one, focusNamed, keyAtPage, focusedId, evaluate, wait, equal }) {
      await tap('page-toast-max-1');
      await press('button', 'Show First', EXACT);
      await press('button', 'Show Second', EXACT);
      await focusNamed('button', 'Before', EXACT);
      await keyAtPage('F6');
      equal(await focusedId(), await one('listitem', 'Second'), 'the focus after F6');
      await evaluate(`document.querySelector('[data-testid="toast-dismiss-newest"]').click()`);
      await wait(17);
      equal(await focusedId(), await one('listitem', 'First'), 'the focus once the caller dismissed Second');
    },
  },
  {
    name: 'Toast focused when the caller dismisses it after another arrived above it moves focus to the toast it reveals',
    async run({ tap, press, one, focusNamed, keyAtPage, focusedId, evaluate, wait, equal }) {
      const callerPress = (testId) => evaluate(`document.querySelector('[data-testid="${testId}"]').click()`);
      await tap('page-toast-max-2');
      await press('button', 'Show One', EXACT);
      await press('button', 'Show Two', EXACT);
      await focusNamed('button', 'Before', EXACT);
      await keyAtPage('F6');
      equal(await focusedId(), await one('listitem', 'Two', EXACT), 'the focus after F6');
      await callerPress('toast-three');
      await wait(17);
      equal(await focusedId(), await one('listitem', 'Two', EXACT), 'the focus once the caller added Three');
      await callerPress('toast-dismiss-focused');
      await wait(17);
      equal(await focusedId(), await one('listitem', 'One', EXACT), 'the focus once the caller dismissed Two, revealing One');
    },
  },
  {
    name: 'Toast updated after it expired but before a frame ran stays closed',
    async run({ tap, press, named, equal }) {
      await tap('page-toast');
      await press('button', 'Race an update past expiry', EXACT);
      equal(await named('listitem', 'Race'), [], 'the toasts named Race after an update 50 ms into a 40 ms toast');
    },
  },
  {
    name: 'Toast closed by Escape with one waiting moves focus to the toast that now shows',
    async run({ tap, press, one, focusNamed, keyAtPage, focusedId, equal }) {
      await tap('page-toast-max-1');
      await press('button', 'Show First', EXACT);
      await press('button', 'Show Second', EXACT);
      await focusNamed('button', 'Before', EXACT);
      await keyAtPage('F6');
      equal(await focusedId(), await one('listitem', 'Second'), 'the focus after F6');
      await keyAtPage('Escape');
      equal(await focusedId(), await one('listitem', 'First'), 'the focus after Escape, once First shows');
    },
  },
  {
    name: 'Toast focused when its caller removes it sends focus back where it came from, by one dismissal or all',
    async run({ tap, press, one, focusNamed, keyAtPage, focusedId, evaluate, wait, named, equal }) {
      const callerPress = (testId) => evaluate(`document.querySelector('[data-testid="${testId}"]').click()`);
      await tap('page-toast-600');
      await press('button', 'Show success', EXACT);
      await focusNamed('button', 'Before', EXACT);
      await keyAtPage('F6');
      equal(await focusedId(), await one('listitem', 'Changes saved'), 'the focus after F6');
      await callerPress('toast-dismiss-newest');
      await wait(17);
      equal(await focusedId(), await one('button', 'Before', EXACT), 'the focus after the caller dismissed the focused toast');
      await press('button', 'Show toast', EXACT);
      await press('button', 'Show success', EXACT);
      await focusNamed('button', 'Before', EXACT);
      await keyAtPage('F6');
      await callerPress('toast-dismiss-all');
      await wait(17);
      equal(await focusedId(), await one('button', 'Before', EXACT), 'the focus after the caller dismissed every toast');
      await press('button', 'Show success', EXACT);
      await wait(700);
      equal(await named('listitem', 'Changes saved'), [], 'a toast 700 ms after the focused toasts were removed');
    },
  },
  {
    name: 'Toast announcements wait while their caller holds them for its dialog, and are written once it releases them',
    async run({ tap, press, wait, elements, evaluate, equal }) {
      const polite = () => evaluate(`document.querySelector('[data-testid="toasts-polite"]').textContent`);
      await tap('page-toast');
      await press('button', 'Open dialog holding announcements', EXACT);
      await press('button', 'Notify while held', EXACT);
      await wait(400);
      equal(await polite(), '', 'the polite region 400 ms into the held dialog');
      await press('button', 'Close held', EXACT);
      await wait(200);
      equal(await polite(), 'Code sent. Check your email.', 'the polite region 200 ms after the dialog closed');
      equal((await elements()).some((element) => element.testId === 'toasts-polite'), true, 'the polite region in the accessibility tree then');
    },
  },
  {
    name: 'Toast announcements from a dialog that closes before they are written are written after it closes',
    async run({ tap, press, wait, elements, evaluate, equal }) {
      await tap('page-toast');
      await press('button', 'Open dialog', EXACT);
      await press('button', 'Notify from dialog', EXACT);
      await press('button', 'Close', EXACT);
      await wait(300);
      equal(await evaluate(`document.querySelector('[data-testid="toasts-polite"]').textContent`), 'Event created. Sunday, December 3 at 9:00 AM', 'the polite region 300 ms after the dialog closed');
      equal((await elements()).some((element) => element.testId === 'toasts-polite'), true, 'the polite region in the accessibility tree then');
    },
  },
  {
    name: 'Toast IDs such as list, polite and shortcut make no element ID twice, and an element outside whose ID starts with the region ID is outside',
    async run({ tap, press, one, named, visible, focusNamed, wait, evaluate, equal }) {
      const twice = () => evaluate(`(() => { const ids = [...document.querySelectorAll('[id]')].map((el) => el.id); return [...new Set(ids.filter((id, index) => ids.indexOf(id) !== index))]; })()`);
      await tap('page-toast-600');
      for (const name of ['Show List', 'Show Polite', 'Show Shortcut']) await press('button', name, EXACT);
      equal(await twice(), [], 'element IDs used twice with toasts whose IDs are list, polite and shortcut');
      equal((await named('listitem', '')).length, 3, 'the toasts shown');
      await press('button', 'Dismiss all', EXACT);
      await press('button', 'Show success', EXACT);
      await focusNamed('listitem', 'Changes saved');
      await focusNamed('button', 'Outside the region', EXACT);
      await wait(600);
      equal(await named('listitem', 'Changes saved'), [], 'the toast 600 ms after focus moved to the element whose ID is toasts-outside');
    },
  },
  {
    name: 'Toast region and its live regions are out of the accessibility tree while a modal dialog is open, and back once it closes',
    async run({ tap, press, elements, wait, keyAtPage, evaluate, equal }) {
      await tap('page-toast');
      await press('button', 'Open dialog', EXACT);
      await press('button', 'Notify from dialog', EXACT);
      await wait(300);
      const exposed = async () => (await elements()).filter((element) => ['toasts', 'toasts-polite'].includes(element.testId)).map((element) => element.testId);
      equal(await evaluate(`document.querySelector('[data-testid="toasts-polite"]').textContent`), 'Event created. Sunday, December 3 at 9:00 AM', 'the polite region text under the dialog');
      equal(await exposed(), [], 'the region and the polite live region in the accessibility tree while the dialog is open');
      await press('button', 'Close', EXACT);
      equal((await exposed()).includes('toasts-polite'), true, 'the polite live region in the accessibility tree once the dialog closes');
    },
  },
  {
    name: 'Toast region is no live region itself, so nothing is read twice',
    async run({ tap, press, one, visible, evaluate, equal }) {
      await tap('page-toast');
      await press('button', 'Show toast', EXACT);
      const region = await one('region', 'Notifications');
      equal(await visible(region), true, 'the region shown');
      equal(await evaluate(`document.querySelector('[data-testid="toasts"]').querySelectorAll('[aria-live], [role=status], [role=alert]').length`), 0, 'live regions inside the region');
      equal(await evaluate(`document.querySelector('[data-testid="toasts"]').getAttribute('aria-live')`), null, 'aria-live on the region');
    },
  },
  {
    name: 'Toast region sends Tab past the last toast back where F6 came from',
    async run({ tap, press, one, namedIn, focusNamed, keyAtPage, focusedId, equal }) {
      await tap('page-toast');
      await press('button', 'Show success', EXACT);
      await focusNamed('button', 'Before', EXACT);
      await keyAtPage('F6');
      equal(await focusedId(), await one('listitem', 'Changes saved'), 'the focus after F6');
      await keyAtPage('Tab');
      const [dismiss] = await namedIn(await one('listitem', 'Changes saved'), 'button', 'Dismiss');
      equal(await focusedId(), dismiss, 'the focus after Tab');
      await keyAtPage('Tab');
      equal(await focusedId(), await one('button', 'Before', EXACT), 'the focus after Tab past the last toast');
    },
  },
  {
    name: 'Toast text a mouse drags across is selected, and the toast stays',
    async run({ tap, press, one, boxOf, mouseAt, visible, selection, equal }) {
      await tap('page-toast');
      await press('button', 'Show Stays forever', EXACT);
      const title = await one('listitem', 'Stays');
      const box = await boxOf(title.replace("toasts-toast-", "toasts-title-"));
      await mouseAt(box.x + 2, box.y + box.height / 2, { steps: 8, to: [box.x + 122, box.y + box.height / 2] });
      equal(await visible(title), true, 'the toast named Stays after the drag');
      equal((await selection()) !== '', true, 'the selection after the drag');
    },
  },
  {
    name: 'WebKit: toast closed by Escape returns focus and leaves the next toast timed, and so does its caller removing every toast while one has focus',
    engine: 'webkit',
    async run({ pageAt, advance, advanceTo, alignDeadline, frameAtOrAfter, stamp, focusedId, focus, key, equal }) {
      const page = await pageAt('page-toast-300', { clock: 'playwright' });
      await page.mouse.move(0, 0);
      const toasts = () => page.locator('[role="listitem"]').count();
      const expires = async (side, which) => {
        await alignDeadline(page, 300, side);
        const pressed = await stamp(page, 'toast-success', 'click');
        await page.locator('[data-testid="toast-success"]').click();
        const start = await pressed();
        equal((start + 300) % 16, side === 'early' ? 1 : 0, `where the 300 ms deadline of ${which} toast falls in its 16 ms frame, for a press at ${start} ms`);
        const due = start + 300;
        await advanceTo(page, due - 1);
        equal(await toasts(), 1, `the toasts 299 ms after ${which} 300 ms toast showed, 1 ms before its 300 ms deadline`);
        await advanceTo(page, due);
        equal(await toasts(), 0, `the toasts 300 ms after ${which} 300 ms toast showed, at its 300 ms deadline`);
      };
      await page.locator('[data-testid="toast-stays"]').click();
      await focus(page, 'toast-before');
      await key(page, 'F6');
      equal(await focusedId(page), 'toasts-toast-toast-1', 'the focus after F6');
      await key(page, 'Escape');
      equal(await focusedId(page), 'toast-before', 'the focus after Escape');
      await expires('early', 'a');
      await page.locator('[data-testid="toast-stays"]').click();
      await focus(page, 'toast-before');
      await key(page, 'F6');
      equal(await focusedId(page), 'toasts-toast-toast-3', 'the focus after F6 on the third toast');
      await page.locator('[data-testid="toast-dismiss-all"]').evaluate((el) => el.click());
      await advance(page, 150);
      await expires('late', 'another');
    },
  },
  {
    name: 'WebKit: toast focused when the caller adds another that pushes it out of view lets the new one expire, and one the caller dismisses hands focus to the toast it reveals',
    engine: 'webkit',
    async run({ pageAt, advance, focusedId, focus, key, equal }) {
      const page = await pageAt('page-toast-max-1', { clock: 'playwright' });
      await page.mouse.move(0, 0);
      const named = (title) => page.locator('[role="listitem"]', { hasText: title }).count();
      const callerPress = (testId) => page.locator(`[data-testid="${testId}"]`).evaluate((el) => el.click());
      await page.locator('[data-testid="toast-first"]').click();
      await focus(page, 'toast-before');
      await key(page, 'F6');
      equal(await focusedId(page), 'toasts-toast-toast-1', 'the focus after F6');
      await callerPress('toast-second');
      await advance(page, 150);
      equal(await focusedId(page), 'toasts-toast-toast-2', 'the focus once the caller added Second');
      await focus(page, 'toast-before');
      await advance(page, 2000);
      equal(await named('Second'), 0, 'the toast named Second 2000 ms after focus left it');
      await callerPress('toast-dismiss-all');
      await page.locator('[data-testid="toast-first"]').click();
      await page.locator('[data-testid="toast-second"]').click();
      await focus(page, 'toast-before');
      await key(page, 'F6');
      equal(await focusedId(page), 'toasts-toast-toast-4', 'the focus after F6 on the newest');
      await callerPress('toast-dismiss-newest');
      await advance(page, 150);
      equal(await focusedId(page), 'toasts-toast-toast-3', 'the focus once the caller dismissed it, revealing the one waiting');
    },
  },
  {
    name: 'WebKit: toast focused when the caller dismisses it after another arrived above it hands focus to the toast it reveals',
    engine: 'webkit',
    async run({ pageAt, advance, focusedId, focus, key, equal }) {
      const page = await pageAt('page-toast-max-2', { clock: 'playwright' });
      const callerPress = (testId) => page.locator(`[data-testid="${testId}"]`).evaluate((el) => el.click());
      await page.locator('[data-testid="toast-one"]').click();
      await page.locator('[data-testid="toast-two"]').click();
      await focus(page, 'toast-before');
      await key(page, 'F6');
      equal(await focusedId(page), 'toasts-toast-toast-2', 'the focus after F6');
      await callerPress('toast-three');
      await advance(page, 150);
      equal(await focusedId(page), 'toasts-toast-toast-2', 'the focus once the caller added Three');
      await callerPress('toast-dismiss-focused');
      await advance(page, 150);
      equal(await focusedId(page), 'toasts-toast-toast-1', 'the focus once the caller dismissed Two, revealing One');
    },
  },
  {
    name: 'WebKit: toast focused when the caller dismisses it hands focus to the next one shown',
    engine: 'webkit',
    async run({ pageAt, advance, focusedId, focus, key, equal }) {
      const page = await pageAt('page-toast', { clock: 'playwright' });
      await page.locator('[data-testid="toast-first"]').click();
      await page.locator('[data-testid="toast-second"]').click();
      await focus(page, 'toast-before');
      await key(page, 'F6');
      equal(await focusedId(page), 'toasts-toast-toast-2', 'the focus after F6');
      await page.locator('[data-testid="toast-dismiss-newest"]').evaluate((el) => el.click());
      await advance(page, 150);
      equal(await focusedId(page), 'toasts-toast-toast-1', 'the focus once the caller dismissed the focused toast');
    },
  },
  {
    name: 'WebKit: toast announcements write three toasts added 130 ms apart one after another, and three 50 ms apart as one',
    engine: 'webkit',
    async run({ pageAt, advance, equal }) {
      for (const [button, expected] of [['toast-spaced-130', ['Spaced 1', '', 'Spaced 2', '', 'Spaced 3']], ['toast-spaced-50', ['Spaced 3. Spaced 2. Spaced 1']]]) {
        const page = await pageAt('page-toast-max-6', { clock: 'playwright' });
        await page.evaluate(() => { window.__heard = []; const region = document.querySelector('[data-testid="toasts-polite"]'); new MutationObserver(() => window.__heard.push(region.textContent)).observe(region, { childList: true, characterData: true, subtree: true }); });
        await page.locator(`[data-testid="${button}"]`).click();
        await advance(page, 1500);
        equal(await page.evaluate(() => window.__heard), expected, `every text the polite region held after ${button}`);
      }
    },
  },
  {
    name: 'Toast announcements clear the polite region and write it again when the same toast shows after the first expired',
    async run({ tap, press, wait, evaluate, equal }) {
      const watch = () => evaluate(`(() => {
        window.__heard = { polite: [], assertive: [] };
        for (const which of ['polite', 'assertive']) {
          const region = document.querySelector('[data-testid="toasts-' + which + '"]');
          new MutationObserver(() => window.__heard[which].push(region.textContent)).observe(region, { childList: true, characterData: true, subtree: true });
        }
      })()`);
      const heard = () => evaluate('window.__heard');
      await tap('page-toast-400');
      await watch();
      await press('button', 'Show success', EXACT);
      await wait(600);
      await press('button', 'Show success', EXACT);
      await wait(200);
      equal((await heard()).polite, ['Changes saved', '', 'Changes saved'], 'the polite region as the same toast shows again after the first expired');
    },
  },
  {
    name: 'Toast announcements write the same polite text again after an error in between',
    async run({ tap, press, wait, evaluate, equal }) {
      const watch = () => evaluate(`(() => {
        window.__heard = { polite: [], assertive: [] };
        for (const which of ['polite', 'assertive']) {
          const region = document.querySelector('[data-testid="toasts-' + which + '"]');
          new MutationObserver(() => window.__heard[which].push(region.textContent)).observe(region, { childList: true, characterData: true, subtree: true });
        }
      })()`);
      const heard = () => evaluate('window.__heard');
      await tap('page-toast-400');
      await watch();
      await press('button', 'Show success', EXACT);
      await wait(200);
      await press('button', 'Show error', EXACT);
      await wait(200);
      await press('button', 'Show success', EXACT);
      await wait(200);
      equal((await heard()).polite, ['Changes saved', '', 'Changes saved'], 'the polite region as the same text comes again after an error');
      equal((await heard()).assertive, ['Upload failed. The file is too large.'], 'the assertive region with the error between');
    },
  },
  {
    name: 'Toast announcements clear the assertive region and write it again for the same error',
    async run({ tap, press, wait, evaluate, equal }) {
      const watch = () => evaluate(`(() => {
        window.__heard = { polite: [], assertive: [] };
        for (const which of ['polite', 'assertive']) {
          const region = document.querySelector('[data-testid="toasts-' + which + '"]');
          new MutationObserver(() => window.__heard[which].push(region.textContent)).observe(region, { childList: true, characterData: true, subtree: true });
        }
      })()`);
      const heard = () => evaluate('window.__heard');
      await tap('page-toast-400');
      await watch();
      await press('button', 'Show error', EXACT);
      await wait(200);
      await press('button', 'Show error', EXACT);
      await wait(200);
      equal((await heard()).assertive, ['Upload failed. The file is too large.', '', 'Upload failed. The file is too large.'], 'the assertive region as the same error comes twice');
    },
  },
  {
    name: 'Toast announcements write an update again, even with the same text',
    async run({ tap, press, wait, evaluate, equal }) {
      const watch = () => evaluate(`(() => {
        window.__heard = { polite: [], assertive: [] };
        for (const which of ['polite', 'assertive']) {
          const region = document.querySelector('[data-testid="toasts-' + which + '"]');
          new MutationObserver(() => window.__heard[which].push(region.textContent)).observe(region, { childList: true, characterData: true, subtree: true });
        }
      })()`);
      const heard = () => evaluate('window.__heard');
      await tap('page-toast-400');
      await watch();
      await press('button', 'Show Uploading', EXACT);
      await wait(200);
      await press('button', 'Show Uploaded', EXACT);
      await wait(200);
      await press('button', 'Show Uploaded', EXACT);
      await wait(200);
      equal((await heard()).polite, ['Uploading', '', 'Uploaded', '', 'Uploaded'], 'the polite region as a toast is updated, then updated with the same text');
    },
  },
  {
    name: 'Toast announcements write two toasts added 125 ms apart one after the other, whenever the frames run',
    async run({ tap, press, wait, named, evaluate, equal }) {
      const watch = () => evaluate(`(() => { window.__heard = []; const region = document.querySelector('[data-testid="toasts-polite"]'); new MutationObserver(() => window.__heard.push(region.textContent)).observe(region, { childList: true, characterData: true, subtree: true }); })()`);
      const heard = () => evaluate('window.__heard');
      await tap('page-toast');
      await watch();
      await press('button', 'Add two toasts 125 ms apart', EXACT);
      await wait(600);
      equal(await heard(), ['Apart one', '', 'Apart two'], 'every text the polite region held');
    },
  },
  {
    name: 'Toast announcements write three toasts added 130 ms apart one after another',
    async run({ tap, press, wait, evaluate, equal }) {
      const watch = () => evaluate(`(() => { window.__heard = []; const region = document.querySelector('[data-testid="toasts-polite"]'); new MutationObserver(() => window.__heard.push(region.textContent)).observe(region, { childList: true, characterData: true, subtree: true }); })()`);
      const heard = () => evaluate('window.__heard');
      await tap('page-toast-max-6');
      await watch();
      await press('button', 'Add three toasts 130 ms apart', EXACT);
      await wait(1000);
      equal(await heard(), ['Spaced 1', '', 'Spaced 2', '', 'Spaced 3'], 'every text the polite region held');
    },
  },
  {
    name: 'Toast announcements write six toasts added 90 ms apart as one batch up to 400 ms after the first, then the rest',
    async run({ tap, press, wait, evaluate, equal }) {
      const watch = () => evaluate(`(() => { window.__heard = []; const region = document.querySelector('[data-testid="toasts-polite"]'); new MutationObserver(() => window.__heard.push(region.textContent)).observe(region, { childList: true, characterData: true, subtree: true }); })()`);
      const heard = () => evaluate('window.__heard');
      await tap('page-toast-max-6');
      await watch();
      await press('button', 'Add six toasts 90 ms apart', EXACT);
      await wait(1000);
      equal(await heard(), ['Spaced 5. Spaced 4. Spaced 3. Spaced 2. Spaced 1', '', 'Spaced 6'], 'every text the polite region held');
    },
  },
  {
    name: 'Toast Escape on a focused dismissible toast stops propagation so a page Escape listener does not fire',
    async run({ tap, press, keyAtPage, keyAtFocus, named, text, evaluate, equal }) {
      await tap('page-toast');
      await press('button', 'Show toast', EXACT);
      await keyAtPage('F6');
      await evaluate(`(() => { window.__pageEscapePrevented = []; window.__onPageEsc = (e) => { if (e.key === 'Escape') window.__pageEscapePrevented.push(e.defaultPrevented); }; document.addEventListener('keydown', window.__onPageEsc); })()`);
      const beforeEscapes = await text('page-escapes');
      await keyAtFocus('Escape');
      const prevented = await evaluate(`(() => { document.removeEventListener('keydown', window.__onPageEsc); return window.__pageEscapePrevented; })()`);
      equal([await named('listitem', 'Event created'), await text('page-escapes'), prevented], [[], beforeEscapes, [true]], 'the toast dismissed, ancestor key handler did not fire, and Escape was defaultPrevented');
    },
  },
];
