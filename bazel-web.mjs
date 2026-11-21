import { spawnSync } from 'node:child_process';
import { userInfo } from 'node:os';
import { delimiter, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

for (const name of ['EXACT', 'EXACT_TOOL_PATH']) {
  if (!process.env[name]) {
    console.error(`${name} is not set. Run this test through pnpm bazel, which sets it once node product/tooling/exact.mjs setup has fetched the pinned Exact and bun, cargo and rustup are on PATH.`);
    process.exit(1);
  }
}
const env = { ...process.env, HOME: userInfo().homedir, PATH: [process.env.EXACT_TOOL_PATH, process.env.PATH].join(delimiter) };
const result = spawnSync('bun', ['test-web.mjs', ...process.argv.slice(2)], { cwd: dirname(fileURLToPath(import.meta.url)), env, stdio: 'inherit' });
if (result.error) throw result.error;
process.exit(result.status ?? 1);
