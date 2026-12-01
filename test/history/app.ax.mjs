const entries = ({ evaluate }) => evaluate(`[...document.querySelectorAll('[data-testid^="history-entry-"]')].map((e) => e.textContent)`);
const values = async ({ value, evaluate }) => [await value('name'), await evaluate(`document.querySelector('[data-testid="wifi"]').checked`)];
const named = async (t, text) => { await t.forceInput('name', text); };
const agentRename = (t, value) => t.callTool('rename', { value });
const listed = ({ evaluate }) => evaluate(`[...document.querySelectorAll('[data-testid^="history-step-"]')].map((e) => e.textContent + ': ' + e.getAttribute('aria-pressed'))`);
const pressTwice = ({ evaluate }, testId) => evaluate(`((el) => { el.click(); el.click(); })(document.querySelector('[data-testid="${testId}"]'))`);

export default [
  {
    name: 'History records a person\'s and the agent\'s changes with their source, describes each, and folds a run of typing into one entry',
    async run(t) {
      const { tap, type, equal } = t;
      await type('name', 'Apollo 1');
      await type('name', 'Apollo 11');
      const call = await agentRename(t, 'Atlas');
      equal(call.intents.calls.at(-1).outcome, 'ok', 'the agent\'s rename ran');
      await tap('wifi');
      equal(await entries(t), ['You set Project name to Apollo 11', 'Agent set Project name to Atlas', 'You set Wi-Fi to true'], 'one entry for the typing, one for the agent and one for the press');
      equal(await values(t), ['Atlas', true], 'the page as it stands');
      await agentRename(t, 'Atlas');
      equal((await entries(t)).length, 3, 'a rename to the name it already has is no change and no entry');
    },
  },
  {
    name: 'History Undo and Redo step back and forth one entry a press, and a change made after undoing drops the entries undone',
    async run(t) {
      const { tap, equal, text } = t;
      await named(t, 'Mercury');
      await agentRename(t, 'Gemini');
      await tap('wifi');
      await tap('history-undo');
      equal(await values(t), ['Gemini', false], 'the press undone');
      await tap('history-undo');
      equal(await values(t), ['Mercury', false], 'the agent\'s rename undone');
      equal(await entries(t), ['You set Project name to Mercury', 'Agent set Project name to Gemini (redo)', 'You set Wi-Fi to true (redo)'], 'the undone entries wait to be redone');
      await tap('history-redo');
      equal(await values(t), ['Gemini', false], 'the rename redone');
      equal(await text('history-status'), 'Everything went back.', 'what the redo reports');
      await tap('history-go-0');
      equal(await values(t), ['Mercury', false], 'back to the first entry');
      await tap('wifi');
      equal(await entries(t), ['You set Project name to Mercury', 'You set Wi-Fi to true'], 'the new press replaces what was undone');
    },
  },
  {
    name: 'History undoes the agent\'s changes alone, keeps a person\'s later change to the same field and marks what it reverted',
    async run(t) {
      const { tap, equal } = t;
      await agentRename(t, 'Atlas');
      await t.callTool('setWifi', { on: true });
      await named(t, 'Atlas 2');
      await tap('history-undo-agent');
      equal(await values(t), ['Atlas 2', false], 'the person\'s name stays and the agent\'s Wi-Fi goes');
      equal(await entries(t), ['Agent set Project name to Atlas (undone)', 'Agent set Wi-Fi to true (undone)', 'You set Project name to Atlas 2'], 'the agent\'s entries are marked undone');
      await tap('history-undo-agent');
      equal(await values(t), ['Atlas 2', false], 'a second undo of the agent finds nothing left');
      await tap('history-undo');
      equal(await values(t), ['Apollo', false], 'stepping back over the person\'s change skips the reverted entries');
    },
  },
  {
    name: 'History reports a value the page refuses to put back, keeps its entry applied and stays where it was when nothing went back',
    async run(t) {
      const { tap, equal, text } = t;
      await agentRename(t, 'Atlas');
      await tap('history-lock');
      await tap('history-undo-agent');
      equal(await values(t), ['Atlas', false], 'the locked name stays');
      equal(await text('history-status'), 'Not put back: name.', 'what stayed');
      equal(await entries(t), ['Agent set Project name to Atlas'], 'its entry stays applied');
      await tap('history-undo');
      equal(await entries(t), ['Agent set Project name to Atlas'], 'a seek that put nothing back leaves the position');
      await tap('history-lock');
      await tap('history-undo');
      equal(await values(t), ['Apollo', false], 'unlocked, it goes back');
    },
  },
  {
    name: 'History never puts a PIN back: its entries read redacted, and undoing reports it and leaves what was typed',
    async run(t) {
      const { tap, type, equal, value, text } = t;
      await type('pin', '12');
      equal(await entries(t), ['You set PIN to [redacted]'], 'the PIN\'s value never reaches the history');
      await tap('history-undo');
      equal(await value('pin'), '12', 'the PIN stays as typed');
      equal(await text('history-status'), 'Not put back: pin.', 'and the undo says so');
    },
  },
  {
    name: 'History lists each value it would put back, writes the ones left on with one press, and a change a person or the agent makes while it waits stays and is reported',
    async run(t) {
      const { tap, equal, text } = t;
      await agentRename(t, 'Atlas');
      await t.callTool('setWifi', { on: true });
      await tap('history-ask');
      await tap('history-undo-agent');
      equal(await listed(t), ['Put name back to Apollo: true', 'Put wifi back to false: true'], 'every value it would put back, each on');
      await named(t, 'Mine');
      await tap('history-step-1');
      equal(await listed(t), ['Put name back to Apollo: true', 'Put wifi back to false: false'], 'Wi-Fi turned off');
      await tap('history-yes');
      equal(await values(t), ['Mine', true], 'the person\'s name and the Wi-Fi turned off stay');
      equal(await text('history-status'), 'Not put back: name, wifi.', 'both reported');
      equal(await entries(t), ['Agent set Project name to Atlas', 'Agent set Wi-Fi to true', 'You set Project name to Mine'], 'nothing reverted, and the person\'s change recorded');
      await tap('history-undo-agent');
      equal(await listed(t), ['Put name back to Mine: true', 'Put wifi back to false: true'], 'the name goes back to the person\'s value, the latest from another source, and the toggles start on again');
      await agentRename(t, 'Zeus');
      equal((await entries(t)).length, 3, 'the agent changing a value the history is putting back counts as the history\'s own write, as upstream\'s does');
      await tap('history-yes');
      equal(await values(t), ['Mine', false], 'the name goes back over the agent\'s rename, and Wi-Fi goes back');
      equal(await entries(t), ['Agent set Project name to Atlas (undone)', 'Agent set Wi-Fi to true (undone)', 'You set Project name to Mine'], 'the agent\'s entries undone');
      await agentRename(t, 'Hera');
      await tap('history-undo-agent');
      await tap('history-no');
      equal([await values(t), await text('history-status')], [['Hera', false], 'Not put back: name.'], 'Keep them all puts nothing back');
    },
  },
  {
    name: 'History puts back one value for each one left on when Put back is double-clicked or pressed twice before the list leaves, and the second press changes nothing',
    async run(t) {
      const { tap, equal, text, doubleClick, exposed } = t;
      await agentRename(t, 'Atlas');
      await t.callTool('setWifi', { on: true });
      await tap('history-ask');
      await tap('history-undo-agent');
      await tap('history-step-1');
      await doubleClick('history-yes');
      equal(await values(t), ['Apollo', true], 'a double-click puts back the name alone, and Wi-Fi, turned off, stays');
      equal([await exposed('history-yes'), await text('history-status')], [false, 'Not put back: wifi.'], 'the list left with the first click');
      equal(await entries(t), ['Agent set Project name to Atlas (undone)', 'Agent set Wi-Fi to true'], 'one entry reverted');
      await t.callTool('rename', { value: 'Zeus' });
      await tap('history-undo-agent');
      equal(await listed(t), ['Put wifi back to false: true', 'Put name back to Apollo: true'], 'a new list');
      await tap('history-step-1');
      await pressTwice(t, 'history-yes');
      equal(await values(t), ['Zeus', false], 'two presses in one task put back Wi-Fi alone, and the name, turned off, stays');
      equal(await text('history-status'), 'Not put back: name.', 'the second press answered nothing');
    },
  },
  {
    name: 'History tries a suggestion on the controls through the history, and puts back what each control had, once',
    async run(t) {
      const { tap, equal, disabled, evaluate } = t;
      await named(t, 'Draft');
      await tap('history-try');
      equal(await values(t), ['Atlas', true], 'the suggestion on the controls');
      equal(await entries(t), ['You set Project name to Draft', 'Agent set Project name to Atlas', 'Agent set Wi-Fi to true'], 'recorded as the agent\'s');
      await tap('history-put-back');
      equal(await values(t), ['Draft', false], 'what each had before');
      equal(await evaluate(`document.querySelector('[data-testid="history-put-back"]').disabled`), true, 'putting back runs once');
      await tap('history-try');
      await tap('history-keep');
      equal(await values(t), ['Atlas', true], 'kept');
    },
  },
  {
    name: 'History Undo pressed twice in a row steps back twice, one entry a press, and Undo is off at the start',
    async run(t) {
      const { tap, equal, doubleClick, evaluate } = t;
      await named(t, 'One');
      await tap('wifi');
      await named(t, 'Two');
      await doubleClick('history-undo');
      equal(await values(t), ['One', false], 'two presses, two entries back');
      await tap('history-undo');
      equal(await values(t), ['Apollo', false], 'the start');
      equal(await evaluate(`document.querySelector('[data-testid="history-undo"]').disabled`), true, 'Undo is off at the start');
    },
  },
  {
    name: 'History page has no findings, and no layout finding at the largest text size',
    async run(t) {
      const { tap, findings, largestText, equal } = t;
      await agentRename(t, 'Atlas');
      await tap('history-ask');
      await tap('history-undo');
      equal(await findings(), [], 'findings while a question waits');
      equal(await largestText('the history page'), [], 'largest text size findings');
    },
  },
];
