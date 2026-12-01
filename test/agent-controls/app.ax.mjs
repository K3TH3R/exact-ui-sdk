const call = async (t, tool, args = {}) => { const { reply, intents } = await t.callTool(tool, args); return intents.calls.find((c) => c.id === reply.call); };
const edits = (pairs) => ({ edits: pairs.map(([target, value]) => ({ target, value })) });
const outcome = (c) => [c.outcome, c.value];
const fields = async ({ value }) => [await value('name'), await value('email'), await value('company'), await value('billing')];

export default [
  {
    name: 'Agent controls: setValue names a control by its ref or by whole words of its label in any case, and refuses a partial word, a name two labels share and a name no control has',
    async run(t) {
      const { equal } = t;
      equal(outcome(await call(t, 'setValue', { target: 'DISPLAY NAME', value: 'Grace' })), ['ok', 'display-name: Grace'], 'whole words of a label, in another case');
      equal(outcome(await call(t, 'setValue', { target: 'email', value: 'grace@example.com' })), ['ok', 'email: grace@example.com'], 'a ref, which wins over the Billing email label that holds the word');
      equal(outcome(await call(t, 'setValue', { target: 'billing-email', value: 'pay@acme.example' })), ['ok', 'billing: pay@acme.example'], 'punctuation between the words');
      equal(outcome(await call(t, 'setValue', { target: 'nam', value: 'X' })), ['failed', 'No control is named "nam".'], 'part of a word names nothing');
      equal(outcome(await call(t, 'setValue', { target: 'name', value: 'X' })), ['failed', '"name" names 2 controls: display-name Display name, company Company name. Use a ref.'], 'a word two labels share names both, and the call is refused');
      equal(outcome(await call(t, 'setValue', { target: 'Phone', value: 'X' })), ['failed', 'No control is named "Phone".'], 'a name no control has');
      equal(await fields(t), ['Grace', 'grace@example.com', 'Acme', 'pay@acme.example'], 'only the calls that named one control changed it');
    },
  },
  {
    name: 'Agent controls: an inert Billing group stops a person\'s presses and typing, leaves the accessibility tree, and its controls read disabled to the agent and refuse setValue until it is unlocked',
    async run(t) {
      const { tap, equal, exposed, evaluate } = t;
      equal((await call(t, 'snapshot')).value, 'display-name "Display name": Ada (takes setValue)\nemail "Email address": ada@example.com (takes setValue)\ncompany "Company name": Acme (takes setValue)\nbilling "Billing email": billing@acme.example (takes setValue)\nplan "Plan": Free (takes setValue: Free, Team, Enterprise)', 'every control, each taking setValue');
      await tap('profile-lock');
      equal(await evaluate(`document.querySelector('[data-testid="profile-billing"]').inert`), true, 'the group is inert');
      await t.type('company', 'X').catch(() => {});
      await evaluate(`document.querySelector('[data-testid="company"]').focus()`);
      equal([await evaluate(`document.activeElement?.dataset?.testid ?? null`), await t.value('company')], ['profile-lock', 'Acme'], 'a person can neither focus nor type in it: focus stays on the lock');
      equal([await exposed('company'), await exposed('billing'), await exposed('name')], [false, false, true], 'its fields leave the accessibility tree');
      equal((await call(t, 'snapshot')).value.split('\n').slice(2), ['company "Company name": Acme (disabled, takes nothing)', 'billing "Billing email": billing@acme.example (disabled, takes nothing)', 'plan "Plan": Free (disabled, takes nothing)'], 'the agent reads them disabled, taking nothing');
      const refused = await call(t, 'setValue', { target: 'company name', value: 'Initech' });
      equal(outcome(refused), ['failed', 'Company name is disabled: it takes no setValue now.'], 'setValue refuses one');
      equal(await t.value('company'), 'Acme', 'and changes nothing');
      equal(outcome(await call(t, 'setValue', { target: 'display name', value: 'Grace' })), ['ok', 'display-name: Grace'], 'a control outside the group still takes it');
      await tap('profile-lock');
      equal(outcome(await call(t, 'setValue', { target: 'company name', value: 'Initech' })), ['ok', 'company: Initech'], 'unlocked, it takes setValue again');
      equal(await exposed('company'), true, 'and is back in the tree');
    },
  },
  {
    name: 'Agent controls: setValue and act store a value as the single-line field holds it, without its line breaks, and report what the field shows',
    async run(t) {
      const { value, equal } = t;
      equal(outcome(await call(t, 'setValue', { target: 'display-name', value: 'North\nOffice' })), ['ok', 'display-name: NorthOffice'], 'the reply');
      equal(await value('name'), 'NorthOffice', 'the field');
      equal((await call(t, 'snapshot')).value.split('\n')[0], 'display-name "Display name": NorthOffice (takes setValue)', 'the snapshot');
      equal((await call(t, 'act', edits([['company', 'Acme\r\nEast']]))).value.split('\n')[0], 'Applied: company: AcmeEast.', 'an act edit');
      equal(await value('company'), 'AcmeEast', 'its field');
    },
  },
  {
    name: 'Agent controls: act makes several edits in order in one call, stops before the first that fails and keeps the earlier ones, and answers the edits it made and every control\'s value',
    async run(t) {
      const { value, equal } = t;
      const done = await call(t, 'act', edits([['display name', '1'], ['company', '2'], ['display-name', '3'], ['gone', '4'], ['company', '5']]));
      equal(outcome(done), ['failed', 'Applied: display-name: 1, company: 2, display-name: 3.\nStopped at edit 4: No control is named "gone".\nValues: display-name: 3, email: ada@example.com, company: 2, billing: billing@acme.example, plan: Free.'], 'the edits before the failing one, in order');
      equal([await value('name'), await value('company')], ['3', '2'], 'the fields hold the last edit of each, and none after the stop');
      const plan = await call(t, 'act', edits([['Plan', 'Team'], ['email', 'grace@example.com']]));
      equal(outcome(plan), ['ok', 'Applied: plan: Team, email: grace@example.com.\nValues: display-name: 3, email: grace@example.com, company: 2, billing: billing@acme.example, plan: Team.'], 'a select takes an item\'s name');
      equal(await value('plan'), 'team', 'the select shows it');
      equal(outcome(await call(t, 'act', edits([['plan', 'Gold'], ['display-name', 'X']]))), ['failed', 'Applied: none.\nStopped at edit 1: Plan has no item "Gold": Free, Team, Enterprise.\nValues: display-name: 3, email: grace@example.com, company: 2, billing: billing@acme.example, plan: Team.'], 'an item the select lacks stops the call before anything');
      equal(await value('name'), '3', 'nothing changed');
    },
  },
  {
    name: 'Agent controls: query finds controls by the words of their label or group, by kind, and a select by one of its items, and a field that leaves the page keeps its ref and value, refuses edits and comes back as it was',
    async run(t) {
      const { tap, value, exposed, equal } = t;
      const query = async (text, kind = '') => (await call(t, 'query', { text, kind })).value;
      equal(await query('billing'), 'company "Company name": Acme (takes setValue)\nbilling "Billing email": billing@acme.example (takes setValue)\nplan "Plan": Free (takes setValue: Free, Team, Enterprise)', 'the Billing group\'s controls, and the one whose label holds the word');
      equal(await query('', 'select'), 'plan "Plan": Free (takes setValue: Free, Team, Enterprise)', 'by kind');
      equal(await query('enterprise'), 'plan "Plan": Free (takes setValue: Free, Team, Enterprise), matching items: Enterprise', 'a select by its item');
      equal(await query('email', 'select'), 'No control matches.', 'words and kind together');
      equal(await query(''), 'query takes text or a kind. snapshot lists everything.', 'neither');
      await tap('profile-email');
      equal(await exposed('email'), false, 'the email field leaves the page');
      equal(await query('email address'), 'email "Email address": ada@example.com (off the page, takes nothing)', 'listed off the page with its ref and value');
      equal(outcome(await call(t, 'setValue', { target: 'email', value: 'x@example.com' })), ['failed', 'Email address is off the page: it takes no setValue now.'], 'setValue refuses it');
      equal((await call(t, 'act', edits([['display-name', 'Kept'], ['email', 'x@example.com']]))).value.split('\n')[1], 'Stopped at edit 2: Email address is off the page: it takes no setValue now.', 'act stops at it');
      await tap('profile-email');
      equal([await value('email'), (await call(t, 'snapshot')).value.split('\n')[1]], ['ada@example.com', 'email "Email address": ada@example.com (takes setValue)'], 'it comes back with its ref and value');
    },
  },
  {
    name: 'Agent controls page has no findings, locked or not, and no layout finding at the largest text size',
    async run(t) {
      const { tap, findings, largestText, equal } = t;
      equal(await findings(), [], 'findings');
      await tap('profile-lock');
      await tap('profile-email');
      equal(await findings(), [], 'findings while locked with the email address removed');
      equal(await largestText('the agent controls page'), [], 'largest text size findings');
    },
  },
];
