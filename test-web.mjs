import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

if (!process.env.EXACT) throw new Error('Set EXACT to the pinned Expo Exact checkout.');
const exact = realpathSync(process.env.EXACT);
const pin = JSON.parse(readFileSync(new URL('./compatibility.json', import.meta.url), 'utf8')).exact;
const revision = execFileSync('git', ['-C', exact, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
if (revision !== pin) throw new Error(`The compatibility tests require Exact ${pin}. Found ${revision}.`);
const subject = process.cwd();
const { name } = JSON.parse(readFileSync(join(subject, 'package.json'), 'utf8'));
const dir = mkdtempSync(join(tmpdir(), 'exact-ui-sdk-test-'));
try {
  cpSync(join(subject, 'test'), dir, { recursive: true });
  const dependency = join(dir, 'node_modules', name);
  mkdirSync(dirname(dependency), { recursive: true });
  symlinkSync(subject, dependency, 'dir');
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'fixture', private: true, dependencies: { [name]: 'file:' + subject } }));
  writeFileSync(join(dir, 'app.json'), JSON.stringify({ name: 'Controls', app: { id: 'dev.example.controls', name: 'Controls' }, host: { web: {} } }));
  process.env.EXACT_FEEDBACK = '0';
  const { run } = await import(pathToFileURL(join(exact, 'scripts/app-cli.mjs')).href);
  process.exitCode = await run({ dir, name: 'controls', exact2: exact, args: ['test', 'web'] });
} finally {
  rmSync(dir, { recursive: true, force: true });
}
