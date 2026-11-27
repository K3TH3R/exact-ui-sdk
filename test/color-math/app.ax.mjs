import { readFileSync } from 'node:fs';

const CORPUS = JSON.parse(readFileSync(new URL('./color-math-corpus.json', import.meta.url), 'utf8'));
const tokens = (text) => String(text).split(/([,|:/ ()]|%)/);
const agrees = (answer, expected) => {
  const a = tokens(answer);
  const b = tokens(expected);
  return a.length === b.length && a.every((token, i) => token === b[i] || (token !== '' && b[i] !== '' && Number.isFinite(Number(token)) && Number.isFinite(Number(b[i])) && Math.abs(Number(token) - Number(b[i])) <= 1e-9 * Math.max(1, Math.abs(Number(b[i])))));
};
const ulps = (a, b) => {
  if (a === b) return 0;
  const bits = (x) => { const v = new DataView(new ArrayBuffer(8)); v.setFloat64(0, x); const n = v.getBigInt64(0); return n < 0n ? -(n & 0x7fffffffffffffffn) : n; };
  return Number(bits(a) > bits(b) ? bits(a) - bits(b) : bits(b) - bits(a));
};
const ULPS = { cbrt: 1, sqrt: 1, atan2: 1, 'to-linear': 3, 'from-linear': 4 };
const answered = async ({ tap, evaluate }, rows) => {
  const answers = [];
  for (let at = 0; at < rows.length; at += 100) {
    const chunk = rows.slice(at, at + 100);
    await evaluate(`((el, value) => { el.value = value; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="color-math-corpus"]'), ${JSON.stringify(chunk.map((row) => row[0]).join('\n'))})`);
    answers.push(...(await evaluate(`Array.from({ length: ${chunk.length} }, (_, i) => document.querySelector('[data-testid="corpus-' + i + '"]')?.textContent ?? 'missing')`)));
  }
  return answers;
};

export default [
  {
    name: 'Color math parsing, formatting, conversions, gamut mapping, distances, contrast and mixing follow upstream\'s colour functions over every case in the recorded corpus',
    async run(s) {
      const rows = CORPUS.cases.filter((row) => !row[0].startsWith('math\u001f'));
      const answers = await answered(s, rows);
      const mismatches = rows.map((row, i) => [row, answers[i]]).filter(([row, answer]) => !agrees(answer, row[1])).map(([row, answer]) => `${row[0].replaceAll('\u001f', ' ; ')} gave ${answer}, expected ${row[1]}`);
      s.equal(mismatches.slice(0, 20), [], `cases that differ from upstream's, of ${rows.length} (${mismatches.length} in all)`);
    },
  },
  {
    name: 'Color math conversions and gamut mapping stay within 2e-12 of upstream\'s channels, relative to channels above 1, over every case in the recorded corpus',
    async run(s) {
      const rows = CORPUS.cases.filter((row) => ['convert', 'trip', 'gamut'].includes(row[0].split('\u001f')[0]));
      const answers = await answered(s, rows);
      const worst = {};
      rows.forEach((row, i) => {
        const kind = row[0].split('\u001f')[0];
        const a = tokens(answers[i]);
        const b = tokens(row[1]);
        b.forEach((token, j) => {
          if (token === '' || a[j] === '' || !Number.isFinite(Number(token)) || !Number.isFinite(Number(a[j]))) return;
          const off = Math.abs(Number(a[j]) - Number(token)) / Math.max(1, Math.abs(Number(token)));
          if (!(off <= (worst[kind]?.[0] ?? -1))) worst[kind] = [off, row[0].replaceAll('\u001f', ' ; '), answers[i], row[1]];
        });
      });
      console.log('ACCURACY', JSON.stringify(worst));
      s.equal(Object.entries(worst).filter(([, [off]]) => off > 2e-12).map(([kind, w]) => [kind, ...w]), [], 'the worst channel by kind past 2e-12');
    },
  },
  {
    name: 'Color math cube root, square root, arctangent and sRGB transfer curves stay within a few units in the last place of Math over every case in the recorded corpus',
    async run(s) {
      const rows = CORPUS.cases.filter((row) => row[0].startsWith('math\u001f'));
      const answers = await answered(s, rows);
      const worst = {};
      const far = [];
      rows.forEach((row, i) => {
        const name = row[0].split('\u001f')[1];
        const off = ulps(Number(answers[i]), Number(row[1]));
        worst[name] = Math.max(worst[name] ?? 0, Number.isFinite(off) ? off : Infinity);
        if (!(off <= ULPS[name])) far.push(`${row[0].replaceAll('\u001f', ' ; ')} gave ${answers[i]}, Math ${row[1]}, ${off} units apart`);
      });
      s.equal(far.slice(0, 20), [], `cases past ${JSON.stringify(ULPS)} units in the last place, of ${rows.length} (${far.length} in all; the worst by function ${JSON.stringify(worst)})`);
    },
  },
];
