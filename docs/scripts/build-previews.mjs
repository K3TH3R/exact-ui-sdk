#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const docsDir = dirname(dirname(fileURLToPath(import.meta.url)));
const repoDir = resolve(docsDir, '..');
const previewsSrcDir = join(docsDir, 'previews');
const previewsOutDir = join(docsDir, 'public', 'previews');
const cachePath = join(docsDir, '.preview-cache.json');

const exactDir = resolve(process.env.EXACT || join(repoDir, '.exact', 'checkout'));
const webJsBuild = join(exactDir, 'host', 'web-js', 'build.mjs');
if (!existsSync(webJsBuild)) {
  console.error(
    `Exact web-js builder not found at ${webJsBuild}.\nRun \`npm run exact:setup\` or set EXACT=/path/to/exact.`,
  );
  process.exit(1);
}

const args = process.argv.slice(2);
const force = args.includes('--force');
const noCache = args.includes('--no-cache');
const onlyIdx = args.indexOf('--only');
const onlySet =
  onlyIdx !== -1 && args[onlyIdx + 1]
    ? new Set(args[onlyIdx + 1].split(',').map((s) => s.trim()).filter(Boolean))
    : null;
const jobsIdx = args.indexOf('--jobs');
const jobs = Math.max(1, Number(jobsIdx !== -1 ? args[jobsIdx + 1] : 4) || 4);

const compat = JSON.parse(readFileSync(join(repoDir, 'compatibility.json'), 'utf8'));
const pkg = JSON.parse(readFileSync(join(repoDir, 'package.json'), 'utf8'));

// Stage a clean, minimal copy of @k3th3r/exact-ui-sdk (only package.json + *.contract)
// so Exact never recursively scans .exact/, node_modules/, test/, or docs/ when resolving file: deps.
const sdkStageDir = mkdtempSync(join(tmpdir(), 'exact-preview-sdk-'));
const cleanupSdkStage = () => rmSync(sdkStageDir, { recursive: true, force: true });
process.on('exit', cleanupSdkStage);
writeFileSync(join(sdkStageDir, 'package.json'), readFileSync(join(repoDir, 'package.json')));
for (const f of readdirSync(repoDir)) {
  if (f.endsWith('.contract')) {
    writeFileSync(join(sdkStageDir, f), readFileSync(join(repoDir, f)));
  }
}

// Read existing cache
let cache = {};
if (!force && existsSync(cachePath)) {
  try {
    cache = JSON.parse(readFileSync(cachePath, 'utf8'));
  } catch {
    cache = {};
  }
}

const PREVIEW_BRIDGE = `<script data-exact-preview-bridge>(function(){
var apply=function(s){document.documentElement.style.colorScheme=(s==="light"||s==="dark")?s:"light dark";};
try{var q=new URLSearchParams(location.search).get("scheme");var saved=q||localStorage.getItem("exact-ui-sdk-color-scheme");if(saved)apply(saved);}catch(e){}
window.addEventListener("message",function(e){if(e.data&&e.data.type==="exact-preview-scheme")apply(e.data.scheme);});
})();</script>
<style data-exact-preview-style>html,body{margin:0;padding:0;background:light-dark(oklch(1 0 0),oklch(0.145 0 0));}#exact-root{box-sizing:border-box;min-height:100dvh;}</style>`;

function computeInputHash(slug, contractSource) {
  const h = createHash('sha256');
  h.update('v1\0');
  h.update(compat.exact + '\0');
  h.update(PREVIEW_BRIDGE + '\0');
  h.update(contractSource + '\0');
  // Include referenced root .contract files
  const rootFiles = readdirSync(repoDir).filter((f) => f.endsWith('.contract')).sort();
  for (const rf of rootFiles) {
    if (
      contractSource.includes(`${pkg.name}/${rf.slice(0, -'.contract'.length)}"`) ||
      contractSource.includes(`"${pkg.name}"`)
    ) {
      h.update(rf + '\0');
      h.update(readFileSync(join(repoDir, rf)));
    }
  }
  // Always include the module's own .contract if present
  const own = join(repoDir, `${slug}.contract`);
  if (existsSync(own)) {
    h.update(`own:${slug}\0`);
    h.update(readFileSync(own));
  }
  return h.digest('hex');
}

function postProcessHtml(html) {
  let out = html
    .replace(/<base href="\/">\r?\n?/i, '')
    .replace(/<link rel="manifest" href="\.\/manifest\.json">\r?\n?/i, '');
  const styleIdx = out.indexOf('<style>');
  if (styleIdx !== -1) {
    out = out.slice(0, styleIdx) + PREVIEW_BRIDGE + '\n' + out.slice(styleIdx);
  } else {
    out = PREVIEW_BRIDGE + '\n' + out;
  }
  return out;
}

function buildOne(slug) {
  return new Promise((resolvePromise) => {
    const srcPath = join(previewsSrcDir, `${slug}.contract`);
    const outPath = join(previewsOutDir, `${slug}.html`);
    const source = readFileSync(srcPath, 'utf8');
    const hash = computeInputHash(slug, source);

    if (!force && cache[slug] === hash && existsSync(outPath)) {
      resolvePromise({ slug, status: 'cached', bytes: readFileSync(outPath).length, warnings: [] });
      return;
    }

    const stageDir = mkdtempSync(join(tmpdir(), `exact-preview-${slug}-`));
    const distDir = join(stageDir, 'dist');
    const cleanup = () => rmSync(stageDir, { recursive: true, force: true });

    try {
      mkdirSync(join(stageDir, 'node_modules', '@k3th3r'), { recursive: true });
      symlinkSync(sdkStageDir, join(stageDir, 'node_modules', '@k3th3r', 'exact-ui-sdk'), 'dir');
      writeFileSync(
        join(stageDir, 'package.json'),
        JSON.stringify({
          name: `preview-${slug}`,
          private: true,
          dependencies: { [pkg.name]: 'file:' + sdkStageDir },
        }),
      );
      const appJsonExtraPath = join(previewsSrcDir, `${slug}.app.json`);
      const extra = existsSync(appJsonExtraPath)
        ? JSON.parse(readFileSync(appJsonExtraPath, 'utf8'))
        : {};
      writeFileSync(
        join(stageDir, 'app.json'),
        JSON.stringify({
          name: `${slug} preview`,
          app: { id: `dev.exactuisdk.preview.${slug.replace(/[^a-z0-9]/gi, '')}`, name: `${slug} preview` },
          host: { web: {} },
          ...extra,
        }),
      );
      writeFileSync(join(stageDir, 'app.contract'), source);

      const t0 = Date.now();
      const child = spawn(
        'bun',
        [webJsBuild, stageDir, '--out', distDir, '--production', '--inline', '--render', 'none'],
        {
          env: {
            ...process.env,
            EXACT: exactDir,
            EXACT2: exactDir,
            EXACT_FEEDBACK: '0',
          },
          stdio: ['ignore', 'pipe', 'pipe'],
        },
      );

      let stdout = '';
      let stderr = '';
      child.stdout.on('data', (d) => (stdout += d));
      child.stderr.on('data', (d) => (stderr += d));
      child.on('close', (code) => {
        const ms = Date.now() - t0;
        const indexHtml = join(distDir, 'index.html');
        if (code !== 0 || !existsSync(indexHtml)) {
          cleanup();
          resolvePromise({
            slug,
            status: 'failed',
            code,
            ms,
            error: (stderr || stdout || `exit ${code}`).trim(),
          });
          return;
        }
        const finalHtml = postProcessHtml(readFileSync(indexHtml, 'utf8'));
        mkdirSync(previewsOutDir, { recursive: true });
        writeFileSync(outPath, finalHtml);
        // Copy any lazy/dynamic JS or WASM chunks emitted beside index.html (e.g. documents-glue-*.js, picker-glue-*.js)
        for (const entry of readdirSync(distDir)) {
          if (entry.endsWith('.js') && !/^app-[A-Za-z0-9_-]+\.js$/.test(entry)) {
            writeFileSync(join(previewsOutDir, entry), readFileSync(join(distDir, entry)));
          } else if (entry.endsWith('.wasm')) {
            writeFileSync(join(previewsOutDir, entry), readFileSync(join(distDir, entry)));
          }
        }
        cache[slug] = hash;
        cleanup();
        const warnings = stderr
          .split('\n')
          .map((l) => l.trim())
          .filter((l) => l.includes('warning ['));
        resolvePromise({
          slug,
          status: 'built',
          ms,
          bytes: Buffer.byteLength(finalHtml, 'utf8'),
          warnings,
        });
      });
    } catch (err) {
      cleanup();
      resolvePromise({ slug, status: 'failed', error: String(err) });
    }
  });
}

if (!existsSync(previewsSrcDir)) {
  console.log('No docs/previews directory found.');
  process.exit(0);
}

const slugs = readdirSync(previewsSrcDir)
  .filter((f) => f.endsWith('.contract'))
  .map((f) => f.slice(0, -'.contract'.length))
  .filter((s) => !onlySet || onlySet.has(s))
  .sort();

if (!slugs.length) {
  console.error('No matching preview .contract files found.');
  process.exit(1);
}

console.log(`Building ${slugs.length} Exact component previews (jobs=${jobs})...`);
const tStart = Date.now();
const queue = [...slugs];
const results = [];

async function worker() {
  while (queue.length) {
    const slug = queue.shift();
    const res = await buildOne(slug);
    results.push(res);
    if (res.status === 'built') {
      const kb = (res.bytes / 1024).toFixed(1);
      const warn = res.warnings.length ? ` (${res.warnings.length} warnings)` : '';
      console.log(`  ✓ ${res.slug} — ${kb} KB in ${(res.ms / 1000).toFixed(1)}s${warn}`);
    } else if (res.status === 'cached') {
      console.log(`  · ${res.slug} — cached (${(res.bytes / 1024).toFixed(1)} KB)`);
    } else {
      console.error(`  ✗ ${res.slug} — FAILED:\n${res.error}`);
    }
  }
}

await Promise.all(Array.from({ length: Math.min(jobs, slugs.length) }, () => worker()));
if (!noCache) {
  let latest = {};
  if (existsSync(cachePath)) {
    try {
      latest = JSON.parse(readFileSync(cachePath, 'utf8'));
    } catch {
      latest = {};
    }
  }
  writeFileSync(cachePath, JSON.stringify({ ...latest, ...cache }, null, 2) + '\n');
}

const built = results.filter((r) => r.status === 'built').length;
const cached = results.filter((r) => r.status === 'cached').length;
const failed = results.filter((r) => r.status === 'failed');
const totalKb = (results.reduce((s, r) => s + (r.bytes || 0), 0) / 1024).toFixed(0);
console.log(
  `\nPreviews done in ${((Date.now() - tStart) / 1000).toFixed(1)}s: ${built} built, ${cached} cached, ${failed.length} failed (${totalKb} KB total)`,
);

if (failed.length) {
  console.error('Failed previews:', failed.map((f) => f.slug).join(', '));
  process.exit(1);
}
