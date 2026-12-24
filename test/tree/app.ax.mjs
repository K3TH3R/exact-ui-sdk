import { readFileSync } from 'node:fs';

const CORPUS = JSON.parse(readFileSync(new URL('./tree-corpus.json', import.meta.url), 'utf8'));
const CHUNK = 25;
const chunks = (rows) => Array.from({ length: Math.ceil(rows.length / CHUNK) }, (_, i) => rows.slice(i * CHUNK, i * CHUNK + CHUNK));
const EXACT = { exact: true };
const item = (value) => `files-item-${encodeURIComponent(value)}`;
const part = (kind, value) => `files-${kind}-${encodeURIComponent(value)}`;
const rows = ({ evaluate }) => evaluate(`[...document.querySelectorAll('[role="treeitem"]')].map((el) => el.querySelector('[data-testid^="files-label-"]').textContent)`);
const stops = ({ evaluate }) => evaluate(`[...document.querySelectorAll('[role="tree"] [tabindex="0"]')].map((el) => el.dataset.testid)`);
const attr = (t, value, name) => t.attribute(item(value), name);
const enter = async ({ focus, keyAtFocus }) => {
  await focus('tree-before');
  await keyAtFocus('Tab');
};

export default [
  {
    name: 'Tree is named, its branches start collapsed, and only the top-level items show',
    async run(t) {
      const { tap, one, equal } = t;
      await tap('page-tree');
      equal(await one('tree', 'Files', EXACT), 'files', 'the tree named Files');
      equal([await attr(t, 'src', 'aria-expanded'), await attr(t, 'docs', 'aria-expanded'), await attr(t, 'package.json', 'aria-expanded')], ['false', 'false', null], 'aria-expanded on src, docs and package.json');
      equal(await rows(t), ['src', 'docs', 'package.json'], 'the items that show');
    },
  },
  {
    name: 'Tree a click on a branch expands it, shows its children, selects it and runs its action',
    async run(t) {
      const { tap, mouseClickOn, lastAction, focusedId, equal } = t;
      await tap('page-tree');
      await mouseClickOn(item('src'));
      equal([await attr(t, 'src', 'aria-expanded'), await attr(t, 'src', 'aria-selected'), await focusedId(), await lastAction()], ['true', 'true', item('src'), 'action src'], 'src, the focus and the last action after a click on src');
      equal(await rows(t), ['src', 'components', 'index.ts', 'legacy.ts', 'docs', 'package.json'], 'the items that show');
    },
  },
  {
    name: 'Tree a click on a branch\'s indicator expands it without selecting it and focuses the item',
    async run(t) {
      const { tap, mouseClickOn, focusedId, lastAction, equal } = t;
      await tap('page-tree');
      await mouseClickOn(part('indicator', 'docs'));
      equal([await attr(t, 'docs', 'aria-expanded'), await attr(t, 'docs', 'aria-selected'), await focusedId(), await lastAction()], ['true', 'false', item('docs'), 'expanded docs'], 'docs, the focus and the last action after a click on its indicator');
      await mouseClickOn(part('indicator', 'docs'));
      equal(await attr(t, 'docs', 'aria-expanded'), 'false', 'docs after a second click on its indicator');
    },
  },
  {
    name: 'Tree whose caller refuses a change keeps the branch as it was',
    async run(t) {
      const { tap, mouseClickOn, equal } = t;
      await tap('page-tree-cancel');
      await mouseClickOn(part('indicator', 'docs'));
      equal(await attr(t, 'docs', 'aria-expanded'), 'false', 'docs after a click on its indicator, which the caller refuses');
      await mouseClickOn(part('indicator', 'src'));
      equal(await attr(t, 'src', 'aria-expanded'), 'true', 'src after a click on its indicator');
    },
  },
  {
    name: 'Tree expanded from the start shows the nested branches the caller holds',
    async run(t) {
      const { tap, equal } = t;
      await tap('page-tree-nested');
      equal(await rows(t), ['src', 'components', 'button.tsx', 'dialog.tsx', 'index.ts', 'legacy.ts', 'docs', 'package.json'], 'the items that show');
    },
  },
  {
    name: 'Tree caller expands every branch with treeBranches and collapses them all',
    async run(t) {
      const { tap, press, equal } = t;
      await tap('page-tree');
      await press('button', 'Expand all');
      equal(await rows(t), ['src', 'components', 'button.tsx', 'dialog.tsx', 'index.ts', 'legacy.ts', 'docs', 'intro.md', 'package.json'], 'the items that show after Expand all');
      await press('button', 'Collapse all');
      equal(await rows(t), ['src', 'docs', 'package.json'], 'the items that show after Collapse all');
    },
  },
  {
    name: 'Tree caller reveals an item with treeAncestors, expanding its ancestors, and focuses it',
    async run(t) {
      const { tap, press, focusedId, equal } = t;
      await tap('page-tree');
      await press('button', 'Reveal dialog');
      equal([await focusedId(), await attr(t, 'src', 'aria-expanded'), await attr(t, 'components', 'aria-expanded')], [item('dialog.tsx'), 'true', 'true'], 'the focus, src and components after Reveal dialog');
    },
  },
  {
    name: 'Tree is one Tab stop, on its first item',
    async run(t) {
      const { tap, keyAtFocus, focusedId, equal } = t;
      await tap('page-tree');
      equal(await stops(t), [item('src')], 'the items with tabindex 0');
      await enter(t);
      equal(await focusedId(), item('src'), 'the focus after Tab from Before');
      await keyAtFocus('Tab');
      equal(await focusedId(), 'tree-after', 'the focus after Tab from src');
    },
  },
  {
    name: 'Tree Down and Up move between the items that show and stop at the ends',
    async run(t) {
      const { tap, keyAtFocus, focusedId, equal } = t;
      await tap('page-tree');
      await enter(t);
      const seen = [];
      for (const key of ['ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowUp', 'ArrowUp', 'ArrowUp', 'ArrowUp']) {
        await keyAtFocus(key);
        seen.push(await focusedId());
      }
      equal(seen, [item('docs'), item('package.json'), item('package.json'), item('docs'), item('src'), item('src'), item('src')], 'the focus after ArrowDown three times and ArrowUp four times');
    },
  },
  {
    name: 'Tree Right expands a branch, then moves to its first child, and does nothing on a leaf',
    async run(t) {
      const { tap, keyAtFocus, focusedId, focus, equal } = t;
      await tap('page-tree');
      await enter(t);
      await keyAtFocus('ArrowRight');
      equal([await attr(t, 'src', 'aria-expanded'), await focusedId()], ['true', item('src')], 'src and the focus after ArrowRight');
      await keyAtFocus('ArrowRight');
      equal(await focusedId(), item('components'), 'the focus after ArrowRight again');
      await focus(item('package.json'));
      await keyAtFocus('ArrowRight');
      equal(await focusedId(), item('package.json'), 'the focus after ArrowRight on package.json');
    },
  },
  {
    name: 'Tree Left collapses a branch, then moves to its parent',
    async run(t) {
      const { tap, keyAtFocus, focusedId, focus, equal } = t;
      await tap('page-tree-src');
      await focus(item('index.ts'));
      await keyAtFocus('ArrowLeft');
      equal(await focusedId(), item('src'), 'the focus after ArrowLeft on index.ts');
      await keyAtFocus('ArrowLeft');
      equal([await attr(t, 'src', 'aria-expanded'), await focusedId()], ['false', item('src')], 'src and the focus after ArrowLeft on src');
      await keyAtFocus('ArrowLeft');
      equal(await focusedId(), item('src'), 'the focus after ArrowLeft on the collapsed top-level src');
    },
  },
  {
    name: 'Tree Home and End move to the first and last items that show',
    async run(t) {
      const { tap, keyAtFocus, focusedId, focus, equal } = t;
      await tap('page-tree-docs');
      await focus(item('docs'));
      await keyAtFocus('End');
      equal(await focusedId(), item('package.json'), 'the focus after End');
      await keyAtFocus('Home');
      equal(await focusedId(), item('src'), 'the focus after Home');
    },
  },
  {
    name: 'Tree * expands every branch beside the focused item',
    async run(t) {
      const { tap, keyAtFocus, focus, equal } = t;
      await tap('page-tree');
      await focus(item('src'));
      await keyAtFocus('*');
      equal([await attr(t, 'src', 'aria-expanded'), await attr(t, 'docs', 'aria-expanded'), await attr(t, 'components', 'aria-expanded')], ['true', 'true', 'false'], 'src, docs and components after *');
    },
  },
  {
    name: 'Tree Alt+Right expands a branch and everything in it, and Alt+Left collapses them all',
    async run(t) {
      const { tap, keyAtPage, focus, focusedId, equal } = t;
      await tap('page-tree');
      await focus(item('src'));
      await keyAtPage('Alt+ArrowRight');
      equal([await attr(t, 'components', 'aria-expanded'), await rows(t)], ['true', ['src', 'components', 'button.tsx', 'dialog.tsx', 'index.ts', 'legacy.ts', 'docs', 'package.json']], 'components and the items that show after Alt+ArrowRight on src');
      await keyAtPage('Alt+ArrowLeft');
      equal([await rows(t), await focusedId()], [['src', 'docs', 'package.json'], item('src')], 'the items that show and the focus after Alt+ArrowLeft');
      await keyAtPage('ArrowRight');
      equal(await attr(t, 'components', 'aria-expanded'), 'false', 'components after src opens again');
    },
  },
  {
    name: 'Tree typing moves to the next item that starts with the text',
    async run(t) {
      const { tap, rawType, focus, focusedId, equal } = t;
      await tap('page-tree');
      await focus(item('src'));
      await rawType('do');
      equal(await focusedId(), item('docs'), 'the focus after do');
      await rawType('p');
      equal(await focusedId(), item('docs'), 'the focus after p, which continues the text');
    },
  },
  {
    name: 'Tree Enter selects the focused item and runs its action, acting on that item only',
    async run(t) {
      const { tap, keyAtFocus, focus, lastAction, equal } = t;
      await tap('page-tree');
      await focus(item('package.json'));
      await keyAtFocus('Enter');
      equal([await attr(t, 'package.json', 'aria-selected'), await lastAction()], ['true', 'action package.json'], 'package.json and the last action after Enter');
      await tap('page-all');
      await tap('page-tree-src');
      await focus(item('index.ts'));
      await keyAtFocus('Enter');
      equal([await lastAction(), await attr(t, 'src', 'aria-expanded'), await attr(t, 'src', 'aria-selected')], ['action index.ts', 'true', 'false'], 'the last action and src after Enter on index.ts');
    },
  },
  {
    name: 'Tree a click on an item selects it alone',
    async run(t) {
      const { tap, mouseClickOn, equal } = t;
      await tap('page-tree');
      await mouseClickOn(item('package.json'));
      equal(await attr(t, 'package.json', 'aria-selected'), 'true', 'package.json after a click');
      await mouseClickOn(item('docs'));
      equal([await attr(t, 'package.json', 'aria-selected'), await attr(t, 'docs', 'aria-selected')], ['false', 'true'], 'package.json and docs after a click on docs');
    },
  },
  {
    name: 'Tree selected item takes the tab stop',
    async run(t) {
      const { tap, focusedId, equal } = t;
      await tap('page-tree-selected');
      await enter(t);
      equal(await focusedId(), item('package.json'), 'the focus after Tab from Before');
    },
  },
  {
    name: 'Tree disabled item says it is disabled, takes focus and cannot be selected',
    async run(t) {
      const { tap, mouseClickOn, focus, keyAtFocus, focusedId, lastAction, equal } = t;
      await tap('page-tree-src');
      await mouseClickOn(item('legacy.ts'));
      equal([await attr(t, 'legacy.ts', 'aria-disabled'), await attr(t, 'legacy.ts', 'aria-selected'), await lastAction()], ['true', 'false', ''], 'legacy.ts and the last action after a click on it');
      await focus(item('index.ts'));
      await keyAtFocus('ArrowDown');
      equal(await focusedId(), item('legacy.ts'), 'the focus after ArrowDown from index.ts');
      await keyAtFocus('Enter');
      await keyAtFocus(' ');
      equal([await attr(t, 'legacy.ts', 'aria-selected'), await lastAction()], ['false', ''], 'legacy.ts and the last action after Enter and Space');
    },
  },
  {
    name: 'Tree with multiple selection: Space toggles, Shift+Down extends, Ctrl+A selects every item that shows and again clears them',
    async run(t) {
      const { tap, focus, keyAtFocus, keyAtPage, rawKey, evaluate, lastAction, settle, equal } = t;
      await tap('page-tree-multiple');
      await focus(item('src'));
      await keyAtFocus(' ');
      equal(await lastAction(), 'selected src', 'the last action after Space on src');
      await keyAtPage('Shift+ArrowDown');
      equal([await attr(t, 'docs', 'aria-selected'), await lastAction()], ['true', 'selected src,docs'], 'docs and the last action after Shift+ArrowDown');
      await keyAtPage('Control+KeyA');
      equal(await lastAction(), 'selected src,docs,package.json', 'the last action after Control+A');
      await keyAtPage('Control+KeyA');
      equal(await lastAction(), 'selected none', 'the last action after Control+A again');
    },
  },
  {
    name: 'Tree with multiple selection: a click toggles an item and Shift+click selects the range from the item focused last',
    async run(t) {
      const { tap, mouseClickOn, tapWith, lastAction, equal } = t;
      await tap('page-tree-multiple');
      await mouseClickOn(item('src'));
      equal(await lastAction(), 'action src', 'the last action after a click on src');
      equal([await attr(t, 'src', 'aria-selected'), await attr(t, 'src', 'aria-expanded')], ['true', 'true'], 'src after a click');
      await tapWith(item('docs'), 'Shift');
      equal(await Promise.all(['src', 'components', 'index.ts', 'legacy.ts', 'docs', 'package.json'].map((value) => attr(t, value, 'aria-selected'))), ['true', 'true', 'true', 'false', 'true', 'false'], 'aria-selected after Shift+click on docs, the disabled legacy.ts left out');
      await mouseClickOn(item('components'));
      equal(await attr(t, 'components', 'aria-selected'), 'false', 'components after a click, which toggles it off');
    },
  },
  {
    name: 'Tree with automatic activation selects the item focus moves to',
    async run(t) {
      const { tap, focus, keyAtFocus, equal } = t;
      await tap('page-tree-automatic');
      await focus(item('src'));
      await keyAtFocus('ArrowDown');
      equal(await attr(t, 'docs', 'aria-selected'), 'true', 'docs after ArrowDown');
      await keyAtFocus('ArrowRight');
      await keyAtFocus('ArrowRight');
      equal([await attr(t, 'intro.md', 'aria-selected'), await attr(t, 'docs', 'aria-selected')], ['true', 'false'], 'intro.md and docs after ArrowRight twice');
    },
  },
  {
    name: 'Tree without selection writes no aria-selected and still runs the action',
    async run(t) {
      const { tap, mouseClickOn, lastAction, equal } = t;
      await tap('page-tree-none');
      await mouseClickOn(item('package.json'));
      equal([await attr(t, 'package.json', 'aria-selected'), await lastAction()], [null, 'action package.json'], 'package.json and the last action after a click');
    },
  },
  {
    name: 'Tree checking a branch checks everything in it, and its parent shows mixed',
    async run(t) {
      const { tap, mouseClickOn, text, lastAction, equal } = t;
      await tap('page-tree-checkable');
      await mouseClickOn(part('check', 'components'));
      equal([await attr(t, 'components', 'aria-checked'), await attr(t, 'button.tsx', 'aria-checked'), await text(part('check', 'src')), await lastAction()], ['true', 'true', '–', 'checked button.tsx,dialog.tsx'], 'components, button.tsx, the mark on src and the last action after a click on the checkbox of components');
    },
  },
  {
    name: 'Tree Space checks the focused item, a disabled item keeps its check, and its branch shows mixed',
    async run(t) {
      const { tap, focus, keyAtFocus, text, lastAction, equal } = t;
      await tap('page-tree-checkable');
      await focus(item('src'));
      await keyAtFocus(' ');
      equal([await attr(t, 'index.ts', 'aria-checked'), await attr(t, 'legacy.ts', 'aria-checked'), await text(part('check', 'src')), await lastAction()], ['true', 'false', '–', 'checked button.tsx,dialog.tsx,index.ts'], 'index.ts, legacy.ts, the mark on src and the last action after Space on src');
    },
  },
  {
    name: 'Tree checking a leaf leaves the selection and the branch\'s other items alone',
    async run(t) {
      const { tap, mouseClickOn, text, equal } = t;
      await tap('page-tree-checkable');
      await mouseClickOn(part('check', 'index.ts'));
      equal([await attr(t, 'index.ts', 'aria-checked'), await attr(t, 'index.ts', 'aria-selected'), await text(part('check', 'src')), await attr(t, 'components', 'aria-checked')], ['true', null, '–', 'false'], 'index.ts, the mark on src and components after a click on the checkbox of index.ts');
    },
  },
  {
    name: 'Tree every item says its level',
    async run(t) {
      const { tap, ax, equal } = t;
      await tap('page-tree-src');
      equal([await attr(t, 'src', 'aria-level'), await attr(t, 'legacy.ts', 'aria-level')], ['1', '2'], 'aria-level on src and legacy.ts');
      equal([(await ax(item('src'))).states.level, (await ax(item('legacy.ts'))).states.level], [1, 2], 'the level exposed for src and legacy.ts');
      equal(await Promise.all(['src', 'docs', 'package.json', 'components', 'index.ts', 'legacy.ts'].map(async (k) => [await attr(t, k, 'aria-posinset'), await attr(t, k, 'aria-setsize')])), [['1', '3'], ['2', '3'], ['3', '3'], ['1', '3'], ['2', '3'], ['3', '3']], 'aria-posinset and aria-setsize at root and nested levels');
    },
  },
  {
    name: 'Tree current item is marked and takes the tab stop',
    async run(t) {
      const { tap, focusedId, equal } = t;
      await tap('page-tree-current');
      equal(await attr(t, 'intro.md', 'aria-current'), 'page', 'aria-current on intro.md');
      equal(await stops(t), [item('intro.md')], 'the items with tabindex 0');
      await enter(t);
      equal(await focusedId(), item('intro.md'), 'the focus after Tab from Before');
    },
  },
  {
    name: 'Tree in a right-to-left layout expands and steps in with ArrowLeft, and steps out and collapses with ArrowRight',
    async run(t) {
      const { tap, focus, keyAtFocus, focusedId, equal } = t;
      await tap('page-tree-rtl');
      await focus(item('src'));
      await keyAtFocus('ArrowLeft');
      equal(await attr(t, 'src', 'aria-expanded'), 'true', 'src after ArrowLeft');
      await keyAtFocus('ArrowLeft');
      equal(await focusedId(), item('components'), 'the focus after ArrowLeft again');
      await keyAtFocus('ArrowRight');
      equal(await focusedId(), item('src'), 'the focus after ArrowRight');
      await keyAtFocus('ArrowRight');
      equal(await attr(t, 'src', 'aria-expanded'), 'false', 'src after ArrowRight again');
    },
  },
  {
    name: 'Tree of links marks the current page\'s item, puts the tab stop on it, keeps the links out of the tab order, and a click on a link follows it',
    async run(t) {
      const { tap, evaluate, mouseClickOn, focusedId, equal } = t;
      await tap('page-tree-links');
      equal([await attr(t, 'usage', 'aria-current'), await stops(t)], ['page', [item('usage')]], 'aria-current on Usage and the items with tabindex 0');
      await enter(t);
      equal(await focusedId(), item('usage'), 'the focus after Tab from Before');
      equal(await evaluate(`[...document.querySelectorAll('[role="tree"] a[href]')].map((el) => [el.getAttribute('data-exact-href') ?? el.getAttribute('href'), el.getAttribute('tabindex')])`), [['#installation', '-1'], ['#usage', '-1']], 'the links in the tree and their tabindex');
      await evaluate(`(() => { window.__followed = []; document.addEventListener('click', (event) => { const link = event.target.closest?.('a[href]'); if (link) { window.__followed.push(link.getAttribute('data-exact-href') ?? link.getAttribute('href')); event.preventDefault(); } }, true); })()`);
      await mouseClickOn(part('label', 'installation'));
      equal(await evaluate('window.__followed'), ['#installation'], 'the links followed after a click on Installation');
    },
  },
  {
    name: 'Tree disabled says every item is disabled, keeps one tab stop, and changes nothing on a press, Enter, Space or an arrow',
    async run(t) {
      const { tap, mouseClickOn, focus, keyAtFocus, focusedId, lastAction, equal } = t;
      await tap('page-tree-disabled');
      equal([await t.attribute('files', 'aria-disabled'), await stops(t)], ['true', [item('src')]], 'aria-disabled on the tree and the items with tabindex 0');
      equal(await Promise.all(['src', 'components', 'index.ts', 'legacy.ts', 'docs', 'package.json'].map((value) => attr(t, value, 'aria-disabled'))), ['true', 'true', 'true', 'true', 'true', 'true'], 'aria-disabled on every item');
      await mouseClickOn(item('docs'));
      await mouseClickOn(part('indicator', 'docs'));
      await focus(item('src'));
      await keyAtFocus('Enter');
      await keyAtFocus(' ');
      await keyAtFocus('ArrowLeft');
      await keyAtFocus('ArrowDown');
      equal([await lastAction(), await attr(t, 'src', 'aria-expanded'), await attr(t, 'docs', 'aria-expanded'), await focusedId()], ['', 'true', 'false', item('components')], 'the last action, src, docs and the focus');
    },
  },
  {
    name: 'Tree with unfocusable disabled items passes over them with the arrow keys',
    async run(t) {
      const { tap, focus, keyAtFocus, focusedId, equal } = t;
      await tap('page-tree-unfocusable');
      await focus(item('index.ts'));
      await keyAtFocus('ArrowDown');
      equal([await focusedId(), await attr(t, 'legacy.ts', 'tabindex')], [item('docs'), '-1'], 'the focus after ArrowDown from index.ts and the tabindex of legacy.ts');
    },
  },
  {
    name: 'Tree exposes its items with their levels and states, with no findings collapsed, expanded with a selection, with checkboxes and with multiple selection',
    async run(t) {
      const { tap, mouseClickOn, elements, findings, equal } = t;
      await tap('page-tree');
      equal(await findings(), [], 'findings with every branch collapsed');
      await tap('page-all');
      await tap('page-tree-nested');
      await mouseClickOn(item('dialog.tsx'));
      const all = await elements();
      const tree = all.find((element) => element.testId === 'files' && element.via === 'self');
      equal([tree.role, tree.name], ['tree', 'Files'], 'the tree');
      equal(all.filter((element) => element.role === 'treeitem').map((element) => [element.name, element.states.level, element.states.expanded ?? null, element.states.selected ?? null, element.states.disabled ?? false]), [
        ['src', 1, true, false, false], ['components', 2, true, false, false], ['button.tsx', 3, null, false, false], ['dialog.tsx', 3, null, true, false],
        ['index.ts', 2, null, false, false], ['legacy.ts', 2, null, false, true], ['docs', 1, false, false, false], ['package.json', 1, null, false, false],
      ], 'each item\'s name, level, expanded, selected and disabled state');
      equal(await findings(), [], 'findings with nested branches expanded and an item selected');
      for (const page of ['page-tree-checkable', 'page-tree-multiple']) {
        await tap('page-all');
        await tap(page);
        equal(await findings(), [], `findings on ${page}`);
      }
    },
  },
  {
    name: 'Tree has no clipped or overflowing layout at the largest text size',
    async run({ tap, largestText, equal }) {
      await tap('page-tree-checkable');
      equal(await largestText('the checkbox tree'), [], 'largest text size findings');
    },
  },
  {
    name: 'Tree helper treeCheckedStates checks a branch when all its leaves are and shows it mixed when some are, lets a branch in the value stand for everything in it, never cascades independent checks, and checks a branch with no children like a leaf',
    async run({ tap, text, equal }) {
      await tap('page-tree-helpers');
      equal(await text('helpers-states-mixed'), '1 2 0 0', 'berries, fruit, lemon and veg for straw, blue and apple checked');
      equal(await text('helpers-states-branch'), '1 1 1 1 1 1', 'fruit and everything in it for fruit checked');
      equal(await text('helpers-states-independent'), '1 0', 'fruit and apple for fruit checked independently');
      equal(await text('helpers-states-unloaded'), '1', 'nuts, a branch with no children, checked');
    },
  },
  {
    name: 'Tree helper toggleTreeChecked checks a branch and reports it per strategy, checks a mixed branch whole and unchecks a checked one, keeps refused items and what lies under them, unchecks what it can of a branch a refused leaf holds mixed, and toggles one item when independent',
    async run({ tap, text, equal }) {
      await tap('page-tree-helpers');
      equal(await text('helpers-toggle-strategies'), 'straw+blue berries+straw+blue berries fruit', 'berries checked by leaf, branch and trunk, and lemon checked by trunk beside apple and berries');
      equal(await text('helpers-toggle-mixed'), 'apple+straw+blue+lemon+carrot ', 'fruit pressed while mixed, then while checked');
      equal(await text('helpers-toggle-refused'), 'apple+lemon ', 'fruit and berries pressed with berries and lemon refused');
      equal(await text('helpers-toggle-held'), 'apple+straw+blue 2 ', 'fruit pressed with lemon refused, its state, and fruit pressed again');
      equal(await text('helpers-toggle-independent'), 'fruit+apple apple', 'apple and fruit pressed independently');
    },
  },
  {
    name: 'Tree helper visibleTreeRows lists the rows that show with their parents, levels and places, and subtreeEnd finds the end of a row\'s branch',
    async run({ tap, text, equal }) {
      await tap('page-tree-helpers');
      equal(await text('helpers-visible'), 'a@@1@0 a1@a@2@1 b@@1@2 c@@1@3', 'the rows that show with a expanded');
      equal(await text('helpers-subtree-end'), '5 1', 'subtreeEnd of projects and of inbox');
    },
  },
  {
    name: 'Tree helpers answer for trees 130 levels deep: a collapsed root or an inner branch hides what lies under it, and branch ends and checks reach the deepest item',
    async run({ tap, text, equal }) {
      await tap('page-tree-helpers');
      equal(await text('helpers-deep-closed-root'), 'i0+z', 'the rows that show with every branch but the root expanded');
      equal(await text('helpers-deep-closed-inner'), '102', 'the number of rows that show with every branch but i100 expanded');
      equal(await text('helpers-deep-ends'), '130 130 130 i0', 'subtreeEnd of the root and of the deepest item, the checked items with the deepest leaf checked, and the trunk after checking the root');
    },
  },
  {
    name: 'Tree adds to the value its parent writes in a key capture during a view transition, working its stages out again for that key',
    async run(t) {
      const { tap, focus, keyAtFocus, text, equal } = t;
      await tap('page-tree-stale');
      await focus('stale-item-a');
      await keyAtFocus(' ');
      equal(await text('stale-value'), 'b,a', 'the value after Space on A, B having been written by the parent in its key capture as a view transition began');
    },
  },
  {
    name: 'Tree Space on an item without selection or checkboxes runs nothing, where Exact\'s host would press the item',
    async run(t) {
      const { tap, focus, keyAtFocus, keyAtPage, lastAction, equal } = t;
      await tap('page-tree-none');
      await focus(item('package.json'));
      await keyAtFocus(' ');
      await keyAtPage('Shift+Space');
      equal(await lastAction(), '', 'the last action after Space and Shift+Space on package.json');
    },
  },
  {
    name: 'Tree in a right-to-left layout indents its items from the right',
    async run(t) {
      const { tap, focus, keyAtFocus, evaluate, equal } = t;
      await tap('page-tree-rtl');
      await focus(item('src'));
      await keyAtFocus('ArrowLeft');
      const pad = await evaluate(`(() => { const s = getComputedStyle(document.querySelector('[data-testid="${item('components')}"]')); return [parseFloat(s.paddingLeft), parseFloat(s.paddingRight)]; })()`);
      equal(pad[1] > pad[0], true, `components indented from the right, its paddings ${JSON.stringify(pad)}`);
    },
  },
  {
    name: 'Tree gives every row and every part an ID of its own, even where one item\'s value starts with another\'s and a part\'s name',
    async run(t) {
      const { tap, focus, keyAtFocus, focusedId, evaluate, equal } = t;
      await tap('page-tree-ids');
      await focus('ids-item-src');
      await keyAtFocus('End');
      equal(await focusedId(), 'ids-item-tree-item-label', 'the focus after End');
      equal(await evaluate(`(() => { const ids = [...document.querySelectorAll('[role="tree"] [id]')].map((el) => el.id); return ids.filter((id, i) => ids.indexOf(id) !== i); })()`), [], 'IDs used twice in the tree');
    },
  },
  {
    name: 'Tree with automatic activation selects the item a typed capital letter moves to',
    async run(t) {
      const { tap, focus, keyAtPage, focusedId, equal } = t;
      await tap('page-tree-automatic');
      await focus(item('src'));
      await keyAtPage('Shift+KeyP');
      equal([await focusedId(), await attr(t, 'package.json', 'aria-selected')], [item('package.json'), 'true'], 'the focus and package.json after Shift+P');
    },
  },
  ...['leaf', 'branch', 'trunk', 'independent'].map((strategy) => ({
    name: `Tree of 3,000 items with checkboxes by ${strategy} checks everything under its root with Space and unchecks it again`,
    async run(t) {
      const { tap, focus, keyAtFocus, text, ownErrors, equal } = t;
      await tap(`page-tree-big-${strategy}`);
      await focus('big-item-i0');
      await keyAtFocus(' ');
      equal(await text('big-count'), { leaf: '1000', branch: '3000', trunk: '1', independent: '1' }[strategy], 'the checked values after Space on the root');
      await keyAtFocus(' ');
      equal([await text('big-count'), await ownErrors()], ['0', []], 'the checked values and the journal after Space on the root again');
    },
  })),
  {
    name: 'Tree helpers visibleTreeRows, treeCheckedStates, toggleTreeChecked and subtreeEnd answer as upstream\'s over every generated tree in the recorded corpus',
    async run({ tap, evaluate, equal }) {
      await tap('page-tree-corpus');
      const mismatches = [];
      for (const chunk of chunks(CORPUS.helpers)) {
        await evaluate(`((el, value) => { el.value = value; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="tree-helpers-corpus"]'), ${JSON.stringify(chunk.map((row) => row.slice(0, 6).join(';')).join('\n'))})`);
        const answers = await evaluate(`[...document.querySelectorAll('[data-testid^="tree-helpers-corpus-"]')].map((el) => el.querySelector('[data-testid^="tree-helpers-answer-"]').textContent + ';' + [...el.querySelector('[data-testid^="tree-helpers-ends-"]').children].map((end) => end.textContent).join('+'))`);
        equal(answers.length, chunk.length, `the number of answers for the chunk from ${JSON.stringify(chunk[0].slice(0, 6).join(';'))}`);
        chunk.forEach((row, i) => { if (answers[i] !== row[6]) mismatches.push(`${row.slice(0, 6).join(';')}\n    gave     ${answers[i]}\n    expected ${row[6]}`); });
      }
      equal(mismatches.slice(0, 6), [], `trees whose answers differ from upstream's, ${mismatches.length} of ${CORPUS.helpers.length}`);
    },
  },
  {
    name: 'Tree focus, tab stop, reported selection, expanded branches, checks and actions follow upstream\'s tree over every event sequence in the recorded corpus',
    async run({ tap, evaluate, equal }) {
      await tap('page-tree-corpus');
      const mismatches = [];
      for (const chunk of chunks(CORPUS.cases)) {
        await evaluate(`((el, value) => { el.value = value; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="tree-corpus"]'), ${JSON.stringify(chunk.map((row) => row.slice(0, 5).join(';')).join('\n'))})`);
        const answers = await evaluate(`[...document.querySelectorAll('[data-testid^="tree-corpus-"]')].map((el) => el.textContent)`);
        equal(answers.length, chunk.length, `the number of answers for the chunk from ${JSON.stringify(chunk[0].slice(0, 5).join(';'))}`);
        chunk.forEach((row, i) => { if (answers[i] !== row[5]) mismatches.push(`${row.slice(0, 5).join(';')}\n    gave     ${answers[i]}\n    expected ${row[5]}`); });
      }
      equal(mismatches.slice(0, 6), [], `sequences whose steps differ from upstream's, ${mismatches.length} of ${CORPUS.cases.length}`);
    },
  },
  {
    name: 'Tree in WebKit moves with the arrow keys, expands with ArrowRight and selects on Enter',
    engine: 'webkit',
    async run({ pageAt, focus, key, focusedId, equal }) {
      const page = await pageAt('page-tree');
      await focus(page, item('src'));
      await key(page, 'ArrowRight');
      await key(page, 'ArrowDown');
      equal(await focusedId(page), item('components'), 'the focus after ArrowRight and ArrowDown');
      await key(page, 'Enter');
      equal([await page.locator(`[data-testid="${item('components')}"]`).getAttribute('aria-selected'), await page.locator(`[data-testid="${item('components')}"]`).getAttribute('aria-expanded')], ['true', 'true'], 'components after Enter');
    },
  },
  {
    name: 'Tree disabled link item omits href and sets aria-disabled so clicking it does not navigate',
    async run(t) {
      await t.tap('page-tree-links-disabled');
      const labelId = part('label', 'installation');
      t.equal([await t.attribute(labelId, 'role'), await t.attribute(labelId, 'aria-disabled'), await t.attribute(labelId, 'href')], ['link', 'true', null], 'the disabled link label role, aria-disabled, and href');
    },
  },
];
