import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const usesOf = (text) => [...text.matchAll(/^use (.+) from "([^"]+)"$/gm)].map(([, names, from]) => ({ names: names.split(',').map((name) => name.trim()), from }));

function exampleOf(readme, section, block, lang) {
  const lines = readme.split('\n');
  const start = lines.findIndex((line) => /^#{2,6} /.test(line) && line.replace(/^#+ /, '') === section);
  if (start < 0) return null;
  const after = lines.findIndex((line, at) => at > start && /^#{1,6} /.test(line));
  const text = lines.slice(start, after < 0 ? undefined : after).join('\n');
  return [...text.matchAll(new RegExp('```' + lang + '\\n([\\s\\S]*?)```', 'g'))].map((match) => match[1])[block] ?? null;
}

function holdsWhole(text, body) {
  for (let at = text.indexOf(body); at >= 0; at = text.indexOf(body, at + 1)) {
    const next = text.slice(at + body.length).split('\n')[1];
    if ((at === 0 || text[at - 1] === '\n') && (text.length === at + body.length || (text[at + body.length] === '\n' && !/^\s/.test(next ?? '')))) return true;
  }
  return false;
}

export function snippetDrift(dir, readme) {
  const problems = [];
  for (const group of readdirSync(join(dir, 'test')).sort()) {
    const listed = join(dir, 'test', group, 'readme-snippets.json');
    if (!existsSync(listed)) continue;
    const app = readFileSync(join(dir, 'test', group, 'app.contract'), 'utf8');
    const tests = existsSync(join(dir, 'test', group, 'app.test.contract')) ? readFileSync(join(dir, 'test', group, 'app.test.contract'), 'utf8') : '';
    const imported = usesOf(app);
    for (const { section, block, file = null, lang = 'contract' } of JSON.parse(readFileSync(listed, 'utf8'))) {
      const code = exampleOf(readme, section, block, lang);
      const name = `test/${group}: the README's "${section}" ${lang} example ${block + 1}`;
      if (code === null) {
        problems.push(`${name} does not exist`);
        continue;
      }
      const body = code.split('\n').filter((line) => file !== null || !line.startsWith('use ')).join('\n').trim();
      if (body === '') {
        problems.push(`${name} is empty`);
        continue;
      }
      if (file !== null) {
        if (!holdsWhole(readFileSync(join(dir, 'test', group, file), 'utf8'), body)) problems.push(`${name} is not in its ${file} as the README writes it`);
        continue;
      }
      if (!holdsWhole(app, body) && !holdsWhole(tests, body)) problems.push(`${name} is not in its app.contract or app.test.contract as the README writes it`);
      const shown = usesOf(code);
      for (const { names, from } of imported) {
        for (const each of names) {
          if (new RegExp(`(?<![\\w.-])${each}(?=\\s*\\(|\\[\\]|>)|[:<]\\s*${each}\\b`).test(body) && !shown.some((use) => use.from === from && use.names.includes(each))) problems.push(`${name} uses ${each} without importing it from ${from}, as its app.contract does`);
        }
      }
      for (const { names, from } of shown) {
        for (const each of names) {
          if (!imported.some((use) => use.from === from && use.names.includes(each))) problems.push(`${name} uses ${each} from ${from}, which its app.contract does not`);
        }
      }
    }
  }
  return problems;
}
