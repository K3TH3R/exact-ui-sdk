import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const usesOf = (text) => [...text.matchAll(/^use (.+) from "([^"]+)"$/gm)].map(([, names, from]) => ({ names: names.split(',').map((name) => name.trim()), from }));

function exampleOf(readme, section, block) {
  const lines = readme.split('\n');
  const start = lines.findIndex((line) => /^#{2,6} /.test(line) && line.replace(/^#+ /, '') === section);
  if (start < 0) return null;
  const after = lines.findIndex((line, at) => at > start && /^#{1,6} /.test(line));
  const text = lines.slice(start, after < 0 ? undefined : after).join('\n');
  return [...text.matchAll(/```contract\n([\s\S]*?)```/g)].map((match) => match[1])[block] ?? null;
}

export function snippetDrift(dir, readme) {
  const problems = [];
  for (const group of readdirSync(join(dir, 'test')).sort()) {
    const listed = join(dir, 'test', group, 'readme-snippets.json');
    if (!existsSync(listed)) continue;
    const app = readFileSync(join(dir, 'test', group, 'app.contract'), 'utf8');
    const imported = usesOf(app);
    for (const { section, block } of JSON.parse(readFileSync(listed, 'utf8'))) {
      const code = exampleOf(readme, section, block);
      const name = `test/${group}: the README's "${section}" example ${block + 1}`;
      if (code === null) {
        problems.push(`${name} does not exist`);
        continue;
      }
      const body = code.split('\n').filter((line) => !line.startsWith('use ')).join('\n').trim();
      if (!app.includes(body)) problems.push(`${name} is not in its app.contract as the README writes it`);
      for (const { names, from } of usesOf(code)) {
        for (const each of names) {
          if (!imported.some((use) => use.from === from && use.names.includes(each))) problems.push(`${name} uses ${each} from ${from}, which its app.contract does not`);
        }
      }
    }
  }
  return problems;
}
