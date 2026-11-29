import { readFileSync } from 'node:fs';

const CORPUS = JSON.parse(readFileSync(new URL('./tree-collection-corpus.json', import.meta.url), 'utf8'));
const feed = (evaluate, testId, value) => evaluate(`((el, value) => { el.value = value; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="${testId}"]'), ${JSON.stringify(value)})`);
const answers = (evaluate, prefix) => evaluate(`[...document.querySelectorAll('[data-testid^="${prefix}-"]')].map((el) => el.textContent)`);

export default [
  {
    name: 'Tree collection knows parents, children, levels counted from one, places among siblings, ancestors, descendants and tree order',
    async run({ tap, text, equal }) {
      await tap('page-tree-collection');
      equal(await text('outline-size'), '4', 'the size');
      equal(await text('outline-top'), 'basics,extras', 'the top level');
      equal(await text('outline-children'), 'setup,hello', 'the children of basics');
      equal(await text('outline-parent'), 'basics', 'the parent of hello');
      equal(await text('outline-place-hello'), 'hello: level 2, 2 of 2', 'the level and place of hello');
      equal(await text('outline-place-extras'), 'extras: level 1, 2 of 2, branch', 'extras, a branch with no children known');
      equal(await text('outline-place-setup'), 'setup: level 2, 1 of 2', 'setup, not a branch');
      equal(await text('outline-ancestors'), 'basics', 'the ancestors of hello');
      equal(await text('outline-descendants'), 'setup,hello', 'the descendants of basics');
    },
  },
  {
    name: 'Tree collection nests children listed before their parent and puts a node whose parent is unknown at the top',
    async run({ tap, text, equal }) {
      await tap('page-tree-collection');
      equal(await text('loose'), 'a,orphan|b|-', 'the top level, the children of a and the parent of orphan');
    },
  },
  {
    name: 'Tree collection shows only the children of expanded branches, and a Tree renders its outline with each item\'s level',
    async run({ tap, text, ax, equal }) {
      await tap('page-tree-collection');
      equal(await text('outline-visible'), 'basics,extras', 'the keys that show with nothing expanded');
      await tap('outline-expand-all');
      equal(await text('outline-visible'), 'basics,setup,hello,extras', 'the keys that show with every branch expanded');
      const hello = await ax('outline-item-hello');
      equal([hello?.role, hello?.states?.level], ['treeitem', 2], 'the tree item of hello');
    },
  },
  {
    name: 'Tree collection lists the ancestors of keys holding any character, U+001F and commas included',
    async run({ tap, text, equal }) {
      await tap('page-tree-collection');
      equal(await text('outline-odd-ancestors'), 'sales%1Fwest+a%2Cb', 'both ancestors whole, outermost first');
    },
  },
  {
    name: 'Tree collection answers unknown keys without failing',
    async run({ tap, text, equal }) {
      await tap('page-tree-collection');
      equal(await text('outline-unknown'), 'false:0:0 of 0:1', 'has, children, position and level of an unknown key');
    },
  },
  {
    name: 'Tree collection from treeDataNodes keeps the outline\'s order, makes an item with no children marked as a branch one, and its outline gives checked states',
    async run({ tap, text, equal }) {
      await tap('page-tree-collection-data');
      equal(await text('data-tree'), 'a,a1,b,c|true|false', 'the keys and branches');
      equal(await text('data-nodes'), 'a>->1 a1>a>0 b>->1 c>->0', 'the nodes treeDataNodes lists');
      equal(await text('fruit-checked'), 'mixed|apple,pear', 'the fruit branch with one of its leaves checked, and checking it');
    },
  },
  {
    name: 'Tree collection treeFromPaths builds folders first with full paths as values, folds a path listed twice into one, and follows edited paths',
    async run({ tap, text, evaluate, equal }) {
      await tap('page-tree-collection-paths');
      equal(await text('paths-outline'), 'src>src>1>1 src/lib>lib>2>1 src/lib/util.ts>util.ts>3>0 src/index.ts>index.ts>2>0 assets>assets>1>1 README.md>README.md>1>0', 'the outline of the paths');
      await feed(evaluate, 'paths', 'b.ts\na.ts\na.ts\ndocs/');
      equal(await text('paths-outline'), 'docs>docs>1>1 b.ts>b.ts>1>0 a.ts>a.ts>1>0', 'the outline after editing, a.ts once');
    },
  },
  {
    name: 'Tree collection of 2,000 nodes built in two stages, and of 1,000 in one, reaches its deepest node and lists what shows, and treeFromPaths builds 800 paths',
    async run({ tap, text, equal }) {
      await tap('page-tree-collection-large');
      equal(await text('large-tree'), '2000|5', 'the size and the deepest level');
      equal(await text('large-visible'), '39', 'what shows with three branches open');
      equal(await text('large-ancestors'), 'n9,n59,n208,n656', 'the ancestors of the last node');
      equal(await text('large-one'), '1000|4', 'the size and the deepest level of 1,000 nodes built in one evaluation');
      equal(await text('large-paths'), '910|110|10', 'the items, folders and top-level folders of 800 paths');
      await tap('large-expand');
      equal(await text('large-visible'), '930', 'what shows with 300 branches open');
    },
  },
  {
    name: 'Tree collection sizes, orders, parents, levels, places, branches, children, ancestors, descendants and visible keys answer as upstream\'s createTreeCollection over every collection in the recorded corpus',
    async run({ tap, evaluate, equal }) {
      await tap('page-tree-collection-corpus');
      const wrong = [];
      const CHUNK = 100;
      for (let at = 0; at < CORPUS.cases.length; at += CHUNK) {
        const chunk = CORPUS.cases.slice(at, at + CHUNK);
        await feed(evaluate, 'tree-collection-corpus', chunk.map((row) => row.slice(0, 3).join('\u001f')).join('\u001c'));
        const got = await answers(evaluate, 'tree-collection-corpus');
        equal(got.length, chunk.length, `the number of answers from ${at}`);
        chunk.forEach((row, i) => { if (got[i] !== row.slice(3).join('\u001f')) wrong.push(`${JSON.stringify(row.slice(0, 3))}: ${JSON.stringify(got[i])} where upstream gives ${JSON.stringify(row.slice(3).join('\u001f'))}`); });
      }
      equal(wrong, [], `collections that differ from upstream's, of ${CORPUS.cases.length}`);
    },
  },
  {
    name: 'Tree collection treeDataNodes and treeFromPaths answer as upstream\'s over every outline and path list in the recorded corpus',
    async run({ tap, evaluate, equal }) {
      await tap('page-tree-collection-corpus');
      const wrong = [];
      await feed(evaluate, 'tree-data-corpus', CORPUS.dataCases.map((row) => row[0]).join('\u001c'));
      const nodes = await answers(evaluate, 'tree-data-corpus');
      CORPUS.dataCases.forEach((row, i) => { if (nodes[i] !== row[1]) wrong.push(`data ${row[0]}: ${nodes[i]} where upstream gives ${row[1]}`); });
      await feed(evaluate, 'tree-paths-corpus', CORPUS.pathCases.map((row) => row[0]).join('\u001c'));
      const outlines = await answers(evaluate, 'tree-paths-corpus');
      CORPUS.pathCases.forEach((row, i) => { if (outlines[i] !== row[1]) wrong.push(`paths ${JSON.stringify(row[0])}: ${outlines[i]} where upstream gives ${row[1]}`); });
      equal(wrong, [], `outlines and path lists that differ from upstream's, of ${CORPUS.dataCases.length} and ${CORPUS.pathCases.length}`);
    },
  },
  {
    name: 'Tree helper visibleTreeRows answers for 6,000 items four levels deep with every branch expanded, 5,000 ten levels deep and a chain 2,500 levels deep',
    async run({ tap, text, equal }) {
      await tap('page-tree-collection-rows');
      equal(await text('size-four'), '6000 f1@f0@2@1 f5999@f5998@4@5999', 'the rows, the second and the last, four levels deep');
      equal(await text('size-ten'), '4996 t1@t0@2@1 t4995@t4994@6@4995', 'the rows, the second and the last, ten levels deep with t4995 collapsed');
      equal(await text('size-chain'), '2001 c1@c0@2@1 c2000@c1999@2001@2000', 'the rows, the second and the last, of a chain collapsed at c2000');
    },
  },
  {
    name: 'Tree collection pages have no findings, and no layout finding at the largest text size',
    async run({ tap, findings, largestText, equal }) {
      await tap('page-tree-collection-paths');
      equal(await findings(), [], 'findings on the paths page');
      equal(await largestText('the tree collection paths page'), [], 'largest text size findings on the paths page');
    },
  },
  {
    name: 'WebKit: Tree collection outline expands a branch in a Tree',
    engine: 'webkit',
    async run({ pageAt, click, equal }) {
      const page = await pageAt('page-tree-collection');
      await click(page, 'outline-expand-all');
      equal(await page.locator('[data-testid="outline-visible"]').textContent(), 'basics,setup,hello,extras', 'the keys that show');
    },
  },
];
