const EXACT = { exact: true };
const pick = (element, keys) => element && Object.fromEntries(keys.map((key) => [key, key === 'states' ? element.states : element[key]]));

export default [
  {
    name: 'Announcements have a polite status and an assertive alert region before the first announcement, and read text 100 ms later, politely unless asked to interrupt',
    async run({ tap, press, ax, attribute, text, wait, findings, equal }) {
      await tap('page-announce');
      equal([pick(await ax('announcements-polite'), ['role']), pick(await ax('announcements-assertive'), ['role'])], [{ role: 'status' }, { role: 'alert' }], 'the live regions before the first announcement');
      equal([await attribute('announcements-polite', 'aria-live'), await attribute('announcements-polite', 'aria-atomic'), await attribute('announcements-assertive', 'aria-live'), await attribute('announcements-assertive', 'aria-atomic')], ['polite', 'true', 'assertive', 'true'], 'aria-live and aria-atomic on the live regions');
      equal([await text('announcements-polite'), await text('announcements-assertive')], ['', ''], 'the live regions before the first announcement');
      await press('button', 'Copy', EXACT);
      equal(await text('announcements-polite'), '', 'the polite region as Copy announces');
      await wait(83);
      equal(await text('announcements-polite'), '', 'the polite region 83 ms after Copy');
      await wait(34);
      equal(await text('announcements-polite'), 'Copied', 'the polite region 117 ms after Copy');
      await press('button', 'Fail to copy', EXACT);
      await wait(117);
      equal([await text('announcements-assertive'), await text('announcements-polite')], ["Couldn't copy", 'Copied'], 'the assertive and polite regions 117 ms after Fail to copy');
      equal(await findings(), [], 'findings with both regions holding text');
    },
  },
  {
    name: 'Announcements read the same text twice by clearing the region first, replace text still waiting with a newer one and ignore empty text',
    async run({ tap, press, wait, evaluate, equal }) {
      const watch = () => evaluate(`(() => {
        window.__heard = { polite: [], assertive: [] };
        for (const which of ['polite', 'assertive']) {
          const region = document.querySelector('[data-testid="announcements-' + which + '"]');
          new MutationObserver(() => window.__heard[which].push(region.textContent)).observe(region, { childList: true, characterData: true, subtree: true });
        }
      })()`);
      const runs = (texts) => texts.filter((text, index) => index === 0 || text !== texts[index - 1]);
      const heard = async () => { const all = await evaluate('window.__heard'); return { polite: runs(all.polite), assertive: runs(all.assertive) }; };
      await tap('page-announce');
      await watch();
      await press('button', 'Copy', EXACT);
      await wait(200);
      await press('button', 'Copy', EXACT);
      await wait(200);
      equal((await heard()).polite, ['Copied', '', 'Copied'], 'the polite region after Copy twice');
      await watch();
      await press('button', 'Save', EXACT);
      await wait(50);
      await press('button', 'Saved', EXACT);
      await wait(200);
      equal((await heard()).polite, ['', 'Saved'], 'the polite region, repeats collapsed, after Save and Saved 50 ms apart');
      await watch();
      await press('button', 'Announce nothing', EXACT);
      await wait(200);
      equal(await heard(), { polite: [], assertive: [] }, 'the live regions after an empty announcement');
    },
  },
  {
    name: 'Inline notice shows its text and announces it, politely for a status and assertively for an error, without being a live region itself',
    async run({ tap, press, byText, exposed, attribute, text, visible, wait, equal }) {
      await tap('page-announce');
      await press('button', 'Send code', EXACT);
      equal([await text('notice'), await visible('notice'), await attribute('notice', 'aria-live'), await attribute('notice', 'role')], ['Code sent. Check your email.', true, null, null], 'the notice after Send code');
      equal([await byText('Code sent. Check your email.'), await exposed('notice')], [['notice'], true], 'the one text Code sent. Check your email., in the accessibility tree');
      await wait(117);
      equal([await text('announcements-polite'), await text('announcements-assertive')], ['Code sent. Check your email.', ''], 'the live regions 117 ms after Send code');
      await press('button', 'Check code', EXACT);
      await wait(117);
      equal([await text('notice'), await text('announcements-assertive')], ["That code didn't work. Check it and try again.", "That code didn't work. Check it and try again."], 'the notice and the assertive region 117 ms after Check code');
    },
  },
  {
    name: 'Inline notice in a dialog is announced through the dialog\'s own regions while the page\'s are out of the accessibility tree',
    async run({ tap, press, exposed, text, wait, equal }) {
      await tap('page-announce');
      equal([await exposed('announcements-polite'), await exposed('dialog-announcements-polite')], [true, false], 'the page and dialog regions in the accessibility tree while the dialog is closed');
      await press('button', 'Confirm it is you', EXACT);
      await press('button', 'Check code in dialog', EXACT);
      await wait(117);
      equal([await text('dialog-notice'), await text('dialog-announcements-assertive')], ['That code has expired. We sent a new one.', 'That code has expired. We sent a new one.'], 'the dialog notice and the dialog\'s assertive region 117 ms after Check code in dialog');
      equal([await exposed('dialog-announcements-assertive'), await exposed('announcements-assertive')], [true, false], 'the dialog and page regions in the accessibility tree while the dialog is open');
      await press('button', 'Close', EXACT);
      equal([await exposed('dialog-announcements-assertive'), await exposed('announcements-assertive')], [false, true], 'the dialog and page regions in the accessibility tree once the dialog closes');
    },
  },
  {
    name: 'Announcements page has no layout finding at the largest text size, with a notice on the page or in its dialog, other than its live regions holding text',
    async run({ tap, press, wait, text, largestText, equal }) {
      const judged = (lines) => lines.filter((line) => !/^\s+clipped\s+(dialog-)?announcements-(polite|assertive) /.test(line));
      await tap('page-announce');
      await press('button', 'Check code', EXACT);
      await wait(117);
      equal(await text('announcements-assertive'), "That code didn't work. Check it and try again.", 'the assertive region before the layout check');
      equal(judged(await largestText('the announcements page with a notice')), [], 'largest text size findings on the announcements page, other than its live regions clipping their text');
      await press('button', 'Confirm it is you', EXACT);
      await press('button', 'Check code in dialog', EXACT);
      await wait(117);
      equal(await text('dialog-announcements-assertive'), 'That code has expired. We sent a new one.', "the dialog's assertive region before the layout check");
      equal(judged(await largestText('the announcements dialog with a notice')), [], 'largest text size findings with the dialog notice, other than the live regions clipping their text');
    },
  },
  {
    name: 'WebKit: announcements clear the region and write each text 100 ms later, the same text twice included',
    engine: 'webkit',
    async run({ pageAt, advance, alignDeadline, frameAtOrAfter, equal }) {
      const page = await pageAt('page-announce', { clock: 'playwright' });
      await page.evaluate(() => {
        window.__heard = [];
        window.__pressed = [];
        const region = document.querySelector('[data-testid="announcements-polite"]');
        document.querySelector('[data-testid="announce-copy"]').addEventListener('click', () => window.__pressed.push(performance.now()), true);
        new MutationObserver(() => window.__heard.push([region.textContent, performance.now()])).observe(region, { childList: true, characterData: true, subtree: true });
      });
      for (const side of ['early', 'late']) {
        await alignDeadline(page, 100, side);
        await page.locator('[data-testid="announce-copy"]').click();
        await advance(page, 500);
      }
      const { heard, pressed } = await page.evaluate(() => ({ heard: window.__heard, pressed: window.__pressed }));
      equal(pressed.map((at) => (at + 100) % 16), [1, 0], `where each press's 100 ms deadline falls in its 16 ms frame, for presses at ${pressed.join(' and ')} ms`);
      const runs = heard.filter(([text], index) => index === 0 || text !== heard[index - 1][0]);
      equal(runs.map(([text]) => text), ['Copied', '', 'Copied'], 'every text the polite region held after Copy twice');
      const written = runs.filter(([text]) => text === 'Copied').map(([, at]) => at);
      equal(written, pressed.map((at) => frameAtOrAfter(at + 100)), `the page times each Copied was written, for presses at ${pressed.join(' and ')} ms: the first 16 ms frame from 100 ms after each press`);
      equal(runs[1][1] - pressed[1], 0, 'the ms from the second press to the region emptying');
    },
  },
];
