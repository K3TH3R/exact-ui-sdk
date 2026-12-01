const call = async (t, tool, args = {}) => { const { reply, intents } = await t.callTool(tool, args); return intents.calls.find((c) => c.id === reply.call); };
const MISSING = 'value: missing';
const outcome = (c) => [c.outcome, c.reason, c.value];
const changes = ({ evaluate }) => evaluate(`[...document.querySelectorAll('[data-testid^="agent-change-"]')].map((e) => e.textContent)`);
const modelContext = () => {
  window.offered = [];
  Object.defineProperty(Document.prototype, 'modelContext', {
    configurable: true,
    value: { registerTool: (tool, { signal } = {}) => { if (tool.name === window.turnDown) return Promise.reject(new DOMException('a tool of that name is registered', 'InvalidStateError')); window.offered.push(tool); signal?.addEventListener('abort', () => { window.offered = window.offered.filter((other) => other !== tool); }); return Promise.resolve(); } },
  });
};
const execute = (page, name, args, options) => page.evaluate(([n, a, o]) => window.offered.find((tool) => tool.name === n).execute(a, o), [name, args, options]);
const offered = (page) => page.evaluate(() => window.offered.map((tool) => [tool.name, tool.title ?? '', Object.keys(tool.annotations ?? {}).filter((hint) => tool.annotations[hint]).sort().join(' '), Object.keys(tool.inputSchema?.properties ?? {}).join(' ')]));
const choose = (evaluate, value) => evaluate(`((el) => { el.value = ${JSON.stringify(value)}; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); })(document.querySelector('[data-testid="region"]'))`);

export default [
  {
    name: 'Agent reads the page through a reads tool: each value, the locked region and a filled PIN as redacted, and nothing of a region no tool reads',
    async run(t) {
      const { type, tap, equal } = t;
      equal(outcome(await call(t, 'readSettings')), ['ok', '', 'Project name: Apollo\nRegion: Europe\nPIN: empty\nCredits: 0\nBuy credits needs a person: Charges $20 to your card for 1,000 credits.'], 'the settings as the agent reads them');
      await type('pin', '4321');
      await tap('agent-lock');
      const read = await call(t, 'readSettings');
      equal(read.value.split('\n').slice(1, 3), ['Region: Europe (locked, so setRegion is unavailable)', 'PIN: [redacted]'], 'the locked region and the filled PIN');
      equal(read.value.includes('ABCD'), false, 'the recovery codes are no tool\'s to read');
    },
  },
  {
    name: 'Agent renames the project through its tool, the change is the agent\'s, an empty name fails and changes nothing, the same name again is no change, and a call without the name is refused',
    async run(t) {
      const { value, equal } = t;
      equal(outcome(await call(t, 'rename', { value: 'Atlas' })), ['ok', '', 'Atlas'], 'the rename, as the page stored it');
      equal(await value('name'), 'Atlas', 'the field shows it');
      equal(outcome(await call(t, 'rename', { value: '  ' })), ['failed', '', 'Atlas'], 'an empty name fails, and the call reads what the page kept');
      await call(t, 'rename', { value: 'Atlas' });
      equal(await changes(t), ['agent: name Apollo to Atlas'], 'one change, the agent\'s');
      const bare = await call(t, 'rename');
      equal([bare.outcome, bare.reason, bare.certainty], ['refused', 'arguments', 'none'], 'a call without the name is refused before it runs');
      equal(bare.message, MISSING, 'with a message that names what it takes');
    },
  },
  {
    name: 'Agent reads the name the field holds after a person clears it, and renaming it back writes the field',
    async run(t) {
      const { tap, keyAtPage, keyFocused, value, text, equal } = t;
      await tap('name');
      await keyAtPage('Control+KeyA');
      await keyFocused('name', 'Backspace');
      await tap('agent-lock');
      equal([await value('name'), await text('name-error')], ['', 'Enter a name.'], 'the field is empty and says so');
      equal((await call(t, 'readSettings')).value.split('\n')[0], 'Project name: ', 'the agent reads the empty name the field holds');
      equal(outcome(await call(t, 'rename', { value: 'Apollo' })), ['ok', '', 'Apollo'], 'renaming it back is a change');
      equal([await value('name'), (await call(t, 'readSettings')).value.split('\n')[0]], ['Apollo', 'Project name: Apollo'], 'the field and the read agree');
      equal(await changes(t), ['keyboard: name Apollo to ', 'agent: name  to Apollo'], 'both changes, in order');
    },
  },
  {
    name: 'Agent reads the changes since its last readChanges: a person\'s edit, its own rename and the person\'s next edit, then nothing new',
    async run(t) {
      const { forceInput, equal } = t;
      equal((await call(t, 'readChanges')).value, 'No changes since your last readChanges.', 'nothing yet');
      await forceInput('name', 'Mine');
      await call(t, 'rename', { value: 'Theirs' });
      await forceInput('name', 'Mine again');
      equal((await call(t, 'readChanges')).value, 'keyboard: name Apollo to Mine\nagent: name Mine to Theirs\nkeyboard: name Theirs to Mine again', 'the changes between the two turns, oldest first');
      equal((await call(t, 'readChanges')).value, 'No changes since your last readChanges.', 'and none since');
      await call(t, 'setRegion', { value: 'North America' });
      equal((await call(t, 'readChanges')).value, 'agent: region Europe to North America', 'only the new one');
    },
  },
  {
    name: 'Agent region takes a choice by the name the select shows, refuses one the select doesn\'t have and lists the choices by those names, the page refuses the agent\'s Asia Pacific and takes a person\'s, and a locked region withdraws the tool',
    async run(t) {
      const { tap, evaluate, equal } = t;
      const mars = await call(t, 'setRegion', { value: 'mars' });
      equal([mars.outcome, mars.reason, mars.certainty], ['refused', 'arguments', 'none'], 'refused before it ran');
      equal(mars.message, 'value: one of Europe, North America, Asia Pacific, not "mars"', 'with the choices as the select shows them');
      equal(outcome(await call(t, 'setRegion', { value: 'North America' })), ['ok', '', 'North America'], 'a choice the select has');
      equal(await t.value('region'), 'north-america', 'the select shows it');
      equal(outcome(await call(t, 'setRegion', { value: 'Asia Pacific' })), ['failed', '', 'North America'], 'the page refuses the agent\'s Asia Pacific and the call says what it kept');
      await choose(evaluate, 'asia-pacific');
      equal(await changes(t), ['agent: region Europe to North America', 'person: region North America to Asia Pacific'], 'a person may choose it');
      await tap('agent-lock');
      const locked = await call(t, 'setRegion', { value: 'Europe' });
      equal([locked.outcome, locked.reason, locked.certainty], ['refused', 'unavailable', 'none'], 'a locked region takes no call');
      equal((await t.callTool('readSettings')).intents.tools.find((tool) => tool.name === 'setRegion').available, false, 'and its tool is withdrawn');
      equal((await changes(t)).length, 2, 'nothing changed');
    },
  },
  {
    name: 'Agent types a PIN it can never read back, even while the page shows it, and a PIN that isn\'t four digits fails',
    async run(t) {
      const { tap, value, equal } = t;
      equal(outcome(await call(t, 'setPin', { value: '24' })), ['failed', '', 'empty'], 'two digits fail');
      equal(outcome(await call(t, 'setPin', { value: '2468' })), ['ok', '', '[redacted]'], 'the call answers redacted');
      equal(await value('pin'), '2468', 'the field holds what the agent typed');
      await tap('pin-toggle');
      equal(await t.evaluate(`document.querySelector('[data-testid="pin"]').type`), 'text', 'the page shows the PIN');
      equal((await call(t, 'readSettings')).value.includes('2468'), false, 'and no read shows it');
    },
  },
  {
    name: 'Agent asks to buy credits and only the person\'s press buys, once for a double press, while asking twice asks once and Don\'t buy declines',
    async run(t) {
      const { tap, doubleClick, text, exposed, evaluate, equal } = t;
      equal(outcome(await call(t, 'askToBuyCredits')), ['ok', '', 'Waiting for the person to confirm: Charges $20 to your card for 1,000 credits.'], 'the agent learns the person must confirm');
      await call(t, 'askToBuyCredits');
      equal(await text('agent-question'), 'Buy 1,000 credits? This charges $20 to your card.', 'one question');
      await doubleClick('agent-buy');
      equal(await text('agent-credits'), '1000 credits', 'one purchase for a double-click');
      await call(t, 'askToBuyCredits');
      await evaluate(`((el) => { el.click(); el.click(); })(document.querySelector('[data-testid="agent-buy"]'))`);
      equal(await text('agent-credits'), '2000 credits', 'one purchase for two presses before the question leaves');
      equal(await exposed('agent-question'), false, 'the question goes');
      await call(t, 'askToBuyCredits');
      await tap('agent-decline');
      equal(await text('agent-credits'), '2000 credits', 'declined');
      equal(outcome(await call(t, 'askToBuyCredits')), ['ok', '', 'Waiting for the person to confirm: Charges $20 to your card for 1,000 credits.'], 'asked again');
    },
  },
  {
    name: 'Agent calls made at once each answer their own outcome',
    async run(t) {
      const { equal } = t;
      const [one, two] = await Promise.all([call(t, 'rename', { value: 'One' }), call(t, 'rename', { value: 'Two' })]);
      equal([one.value, two.value, one.id === two.id], ['One', 'Two', false], 'each call reads its own record');
      equal(await changes(t), ['agent: name Apollo to One', 'agent: name One to Two'], 'in the order they came');
    },
  },
  {
    name: 'Agent and a person change the page at once: each change lands in the order it came, and the agent reads what the person did',
    async run(t) {
      const { type, value, equal } = t;
      await type('name', 'Mine');
      equal(outcome(await call(t, 'rename', { value: 'Theirs' })), ['ok', '', 'Theirs'], 'the agent renames over the person');
      await type('name', 'Mine again');
      equal(await value('name'), 'Mine again', 'the person\'s last edit stands');
      equal(await changes(t), ['keyboard: name Apollo to Mine', 'agent: name Mine to Theirs', 'keyboard: name Theirs to Mine again'], 'in the order they came');
      equal((await call(t, 'readSettings')).value.split('\n')[0], 'Project name: Mine again', 'the agent reads the person\'s edit');
    },
  },
  {
    name: 'Agent tools are listed with their names, descriptions, consequences and faces, and the calls keep the last twenty with their outcomes',
    async run(t) {
      const { equal } = t;
      const { intents } = await t.callTool('readSettings');
      equal(intents.tools.map((tool) => [tool.name, tool.consequence, tool.idempotent, tool.closed, tool.available, tool.face?.title, tool.face?.doors]), [
        ['readSettings', 'reads', false, false, true, 'Read Settings', ['apple', 'android', 'web']],
        ['readChanges', 'reads', false, false, true, 'Read Changes', ['apple', 'android', 'web']],
        ['rename', 'writes', true, true, true, 'Rename Project', ['apple', 'android', 'web']],
        ['setRegion', 'writes', true, true, true, 'Set Region', ['apple', 'android', 'web']],
        ['setPin', 'writes', true, true, true, 'Set PIN', ['apple']],
        ['setPinFromBrowser', 'writes', true, true, true, 'Set PIN', ['web']],
        ['askToBuyCredits', 'writes', true, true, true, 'Ask to Buy Credits', ['apple', 'android', 'web']],
      ], 'each tool');
      equal(intents.tools.find((tool) => tool.name === 'rename').description, 'Rename the project. Fails for an empty name.', 'a tool\'s description');
      equal(intents.tools.find((tool) => tool.name === 'rename').face.parameters.value, { title: 'Name', description: 'The project\'s new name.' }, 'a parameter\'s title and description');
      for (let k = 0; k < 21; k += 1) await t.callTool('rename', { value: `Name ${k}` });
      const { intents: after } = await t.callTool('readSettings');
      equal(after.calls.length, 20, 'the last twenty calls');
      equal([after.calls[0].tool, after.calls[0].value, after.calls.at(-1).tool], ['rename', 'Name 2', 'readSettings'], 'oldest first');
    },
  },
  {
    name: 'Agent page has no findings, and no layout finding at the largest text size',
    async run(t) {
      const { findings, largestText, equal } = t;
      await call(t, 'askToBuyCredits');
      await t.forceInput('name', '');
      equal(await findings(), [], 'findings while the question and the name\'s error show');
      equal(await largestText('the agent page'), [], 'largest text size findings');
    },
  },
  {
    name: 'Agent tools reach the browser\'s own document.modelContext in Chromium with WebMCP enabled: its getTools lists the web-faced tools, executeTool renames the project, and a call its caller aborted first changes nothing',
    features: ['WebMCP'],
    async run(t) {
      const { evaluate, value, equal } = t;
      const listed = await evaluate(`document.modelContext.getTools().then((tools) => tools.map((tool) => tool.name).sort())`);
      equal(listed, ['askToBuyCredits', 'readChanges', 'readSettings', 'rename', 'setPinFromBrowser', 'setRegion'], 'the tools faced for the web');
      const reply = await evaluate(`document.modelContext.getTools().then((tools) => document.modelContext.executeTool(tools.find((tool) => tool.name === 'rename'), { value: 'Native' })).then((text) => JSON.parse(text))`);
      equal([reply.outcome, reply.value, await value('name')], ['ok', 'Native', 'Native'], 'the browser\'s call renames the project');
      const aborted = await evaluate(`(async () => { const tool = (await document.modelContext.getTools()).find((each) => each.name === 'rename'); const stop = new AbortController(); stop.abort(); try { await document.modelContext.executeTool(tool, { value: 'Aborted' }, { signal: stop.signal }); return 'answered'; } catch (error) { return error.name; } })()`);
      equal([aborted, await value('name')], ['AbortError', 'Native'], 'an aborted call is refused and changes nothing');
    },
  },
  {
    name: 'WebKit: agent tools register with a browser\'s document.modelContext with their faces and hints, a browser agent\'s call runs the tool, locking the region withdraws setRegion until it is unlocked, and a registration the browser refuses is journaled while the rest register',
    engine: 'webkit',
    async run(w) {
      const page = await w.pageAt(null, { init: modelContext });
      await page.waitForFunction(() => window.offered?.length >= 6, null, { timeout: 10000 }).catch(() => {});
      w.equal(await offered(page), [
        ['readSettings', 'Read Settings', 'readOnlyHint untrustedContentHint', ''],
        ['readChanges', 'Read Changes', 'readOnlyHint untrustedContentHint', ''],
        ['rename', 'Rename Project', 'consequentialHint untrustedContentHint', 'value'],
        ['setRegion', 'Set Region', 'consequentialHint untrustedContentHint', 'value'],
        ['setPinFromBrowser', 'Set PIN', 'consequentialHint untrustedContentHint', 'value'],
        ['askToBuyCredits', 'Ask to Buy Credits', 'consequentialHint untrustedContentHint', ''],
      ], 'each tool faced for the web with its title, its hints and its parameters');
      w.equal(await page.evaluate(() => [window.offered.find((tool) => tool.name === 'rename').description, window.offered.find((tool) => tool.name === 'setRegion').inputSchema]), ['Rename the project. Fails for an empty name.', { type: 'object', properties: { value: { type: 'string', enum: ['Europe', 'North America', 'Asia Pacific'], title: 'Region', description: 'Europe, North America or Asia Pacific.' } }, required: ['value'], additionalProperties: false }], 'a tool\'s description, and an enum parameter\'s choices, title and description');
      const answer = await execute(page, 'rename', { value: 'Atlas' });
      w.equal([answer, await page.locator('[data-testid="name"]').inputValue()], [{ outcome: 'ok', certainty: 'applied', reason: '', stale: false, skipped: [], value: 'Atlas', message: '' }, 'Atlas'], 'a browser agent\'s call renames the project and answers what the page stored');
      await w.click(page, 'agent-lock');
      w.equal((await offered(page)).map(([name]) => name), ['readSettings', 'readChanges', 'rename', 'setPinFromBrowser', 'askToBuyCredits'], 'locking the region withdraws setRegion');
      await w.click(page, 'agent-lock');
      w.equal((await offered(page)).map(([name]) => name), ['readSettings', 'readChanges', 'rename', 'setPinFromBrowser', 'askToBuyCredits', 'setRegion'], 'unlocking registers it again');
      const region = await execute(page, 'setRegion', { value: 'Asia Pacific' });
      w.equal([region.outcome, region.certainty, region.value, await page.locator('[data-testid="region"]').inputValue()], ['failed', 'uncertain', 'Europe', 'europe'], 'the page refuses a browser agent\'s Asia Pacific as it refuses the agent driver\'s');
      const refusing = await w.pageAt(null, { init: () => { window.turnDown = 'rename'; } });
      await refusing.addInitScript(modelContext);
      await refusing.reload();
      await refusing.waitForFunction(() => window.offered?.length >= 5, null, { timeout: 10000 }).catch(() => {});
      w.equal([(await offered(refusing)).map(([name]) => name), await refusing.evaluate(() => window.exact.journal.filter((line) => line.includes('webmcp rename')))], [['readSettings', 'readChanges', 'setRegion', 'setPinFromBrowser', 'askToBuyCredits'], ['t=0 webmcp rename: refused: InvalidStateError: a tool of that name is registered']], 'the refused registration is journaled and the other tools register');
    },
  },
  {
    name: 'WebKit: the browser\'s PIN tool runs the page\'s policy and then the browser\'s, which the person decides, while the driver\'s setPin takes the page\'s alone',
    engine: 'webkit',
    async run(w) {
      const page = await w.pageAt(null, { init: modelContext });
      await page.waitForFunction(() => window.offered?.length >= 6, null, { timeout: 10000 }).catch(() => {});
      const pin = () => page.locator('[data-testid="pin"]').inputValue();
      w.equal([(await execute(page, 'setPinFromBrowser', { value: '1357' })).outcome, await pin()], ['failed', ''], 'the browser\'s assistant may not type it until the person lets it');
      await w.click(page, 'agent-browser-pin');
      w.equal([(await execute(page, 'setPinFromBrowser', { value: '13' })).outcome, await pin()], ['failed', ''], 'the page\'s policy still holds');
      w.equal([(await execute(page, 'setPinFromBrowser', { value: '1357' })).value, await pin()], ['[redacted]', '1357'], 'once the person lets it');
      w.equal(await page.evaluate(() => window.offered.some((tool) => tool.name === 'setPin')), false, 'the general setPin never reaches the browser');
    },
  },
];
