#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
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

const INLINED_APP_CHUNK = /^app-[A-Za-z0-9_-]+\.js$/;
// Exact leaves unhashed fallback strings like `./picker-glue.js` in lazy branches
// when a preview does not use the capability; active chunks are always content-hashed
// (e.g. `picker-glue-clnnVJ4Y.js`, `documents-glue-jBuv7t4P.js`).
const UNHASHED_UNUSED_GLUE_FALLBACKS = new Set(['picker-glue.js', 'documents-glue.js']);

export function isSidecarChunk(filename) {
  if (INLINED_APP_CHUNK.test(filename)) return false;
  return filename.endsWith('.js') || filename.endsWith('.mjs') || filename.endsWith('.wasm');
}

export function copyPreviewSidecars(distDir, outDir) {
  mkdirSync(outDir, { recursive: true });
  const copied = [];
  const walk = (dir, relPrefix = '') => {
    for (const entry of readdirSync(dir).sort()) {
      const src = join(dir, entry);
      const rel = relPrefix ? `${relPrefix}/${entry}` : entry;
      const st = statSync(src);
      if (st.isDirectory()) {
        walk(src, rel);
        continue;
      }
      if (!st.isFile()) continue;
      if (!isSidecarChunk(entry)) continue;
      const dest = join(outDir, rel);
      mkdirSync(dirname(dest), { recursive: true });
      writeFileSync(dest, readFileSync(src));
      copied.push(rel);
    }
  };
  walk(distDir);
  return copied;
}

export function extractLocalAssetRefs(text, { isHtml = false } = {}) {
  // Strip only the inlined `data-entry="./app-*.js"` attribute itself so any active
  // `import("./app-*.js")` call in HTML body still gets verified.
  const cleaned = isHtml ? text.replace(/\bdata-entry="\.\/app-[^"]+"/g, '') : text;
  const refs = new Set();
  // 1. Explicit ./-prefixed local module/wasm strings
  for (const match of cleaned.matchAll(/["'`](\.\/[A-Za-z0-9_./-]+\.(?:m?js|wasm))["'`]/g)) {
    const ref = match[1].slice(2);
    if (isHtml && UNHASHED_UNUSED_GLUE_FALLBACKS.has(ref)) continue;
    refs.add(ref);
  }
  // 2. Bare relative filenames in `new URL('sqlite3-worker1.mjs', import.meta.url)`
  for (const match of cleaned.matchAll(
    /\bnew\s+URL\(\s*["'`](?!\/|[A-Za-z][A-Za-z0-9+.-]*:)((?:\.\/)?[A-Za-z0-9_./-]+\.(?:m?js|wasm))["'`]\s*,\s*import\.meta\.url\s*\)/g,
  )) {
    const ref = match[1].replace(/^\.\//, '');
    if (isHtml && UNHASHED_UNUSED_GLUE_FALLBACKS.has(ref)) continue;
    refs.add(ref);
  }
  return [...refs].sort();
}

export function findDanglingTransitiveChunks(outDir, entryFile) {
  if (!existsSync(outDir)) return [{ file: entryFile, ref: entryFile }];
  const entryPath = join(outDir, entryFile);
  if (!existsSync(entryPath) || !statSync(entryPath).isFile()) {
    return [{ file: entryFile, ref: entryFile }];
  }

  const visited = new Set([entryFile]);
  const queue = [entryFile];
  const missing = [];

  while (queue.length) {
    const file = queue.shift();
    if (!file.endsWith('.html') && !file.endsWith('.js') && !file.endsWith('.mjs')) continue;
    const refs = extractLocalAssetRefs(readFileSync(join(outDir, file), 'utf8'), {
      isHtml: file.endsWith('.html'),
    });
    for (const ref of refs) {
      const target = join(outDir, ref);
      if (!existsSync(target) || !statSync(target).isFile()) {
        missing.push({ file, ref });
        continue;
      }
      if (!visited.has(ref)) {
        visited.add(ref);
        queue.push(ref);
      }
    }
  }
  return missing;
}

export function findDanglingPreviewChunks(outDir, { files = null } = {}) {
  if (!existsSync(outDir)) return [];
  const present = new Set(readdirSync(outDir));
  const targets = (
    files ?? readdirSync(outDir).filter((f) => f.endsWith('.html') || f.endsWith('.js') || f.endsWith('.mjs'))
  ).sort();

  const missing = [];
  for (const file of targets) {
    const full = join(outDir, file);
    if (!existsSync(full) || !statSync(full).isFile()) continue;
    const isHtml = file.endsWith('.html');
    const refs = extractLocalAssetRefs(readFileSync(full, 'utf8'), { isHtml });
    for (const ref of refs) {
      if (!present.has(ref) && !existsSync(join(outDir, ref))) {
        missing.push({ file, ref });
      }
    }
  }
  return missing;
}

const PREVIEW_SCRIPT = `<!-- exact-preview-bridge-start --><script data-exact-preview-bridge>(function(){
var apply=function(s){document.documentElement.style.colorScheme=(s==="light"||s==="dark")?s:"light dark";};
try{var q=new URLSearchParams(location.search).get("scheme");var saved=q||localStorage.getItem("exact-ui-sdk-color-scheme");if(saved)apply(saved);}catch(e){}
window.addEventListener("message",function(e){if(e.data&&e.data.type==="exact-preview-scheme")apply(e.data.scheme);});
})();</script><!-- exact-preview-bridge-end -->`;

const PREVIEW_STYLE = `<!-- exact-preview-style-start --><style data-exact-preview-style>
:root {
  --pv-bg: light-dark(oklch(1 0 0), oklch(0.145 0 0));
  --pv-surface: light-dark(oklch(0.985 0 0), oklch(0.195 0 0));
  --pv-surface-hover: light-dark(oklch(0.95 0 0), oklch(0.25 0 0));
  --pv-elevated: light-dark(oklch(1 0 0), oklch(0.18 0 0));
  --pv-fg: light-dark(oklch(0.145 0 0), oklch(0.965 0 0));
  --pv-muted: light-dark(oklch(0.48 0 0), oklch(0.67 0 0));
  --pv-border: light-dark(oklch(0.87 0 0), oklch(1 0 0 / 14%));
  --pv-border-strong: light-dark(oklch(0.78 0 0), oklch(1 0 0 / 22%));
  --pv-ring: light-dark(oklch(0.58 0.16 255 / 45%), oklch(0.7 0.14 255 / 55%));
  --pv-primary-bg: light-dark(oklch(0.16 0 0), oklch(0.97 0 0));
  --pv-primary-fg: light-dark(oklch(0.99 0 0), oklch(0.145 0 0));
  --pv-primary-hover: light-dark(oklch(0.26 0 0), oklch(0.88 0 0));
}
html, body {
  margin: 0;
  padding: 0;
  min-height: 100%;
  background: var(--pv-bg);
  color: var(--pv-fg);
  font-family: "Geist", -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
  font-size: 14px;
  -webkit-font-smoothing: antialiased;
}
body {
  box-sizing: border-box;
  min-height: 100dvh;
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  padding: 44px 20px 24px;
}
body > :first-child {
  width: 100%;
  box-sizing: border-box;
}
/* Refined UI SDK-like default buttons (leaves tabs, radios, menu items, switches, options intact) */
body button:not([role="tab"]):not([role="radio"]):not([role="switch"]):not([role="checkbox"]):not([role="menuitem"]):not([role="menuitemcheckbox"]):not([role="menuitemradio"]):not([role="option"]):not([role="combobox"]):not([role="slider"]):not([role="spinbutton"]):not([role="gridcell"]):not([role="treeitem"]):not([aria-expanded][aria-controls*="-panel-"]) {
  font-family: inherit;
  font-size: 13.5px;
  font-weight: 500;
  line-height: 1.25;
  min-height: 36px;
  padding: 6px 14px;
  border-radius: 8px;
  border: 1px solid var(--pv-border);
  background: var(--pv-surface);
  color: var(--pv-fg);
  cursor: pointer;
  transition: background-color 120ms ease, border-color 120ms ease, opacity 120ms ease, transform 80ms ease;
}
body button:not([role="tab"]):not([role="radio"]):not([role="switch"]):not([role="checkbox"]):not([role="menuitem"]):not([role="menuitemcheckbox"]):not([role="menuitemradio"]):not([role="option"]):not([role="combobox"]):not([role="slider"]):not([role="spinbutton"]):not([role="gridcell"]):not([role="treeitem"]):not([aria-expanded][aria-controls*="-panel-"]):hover:not(:disabled):not([aria-disabled="true"]) {
  background: var(--pv-surface-hover);
  border-color: var(--pv-border-strong);
}
body button:not([role="tab"]):not([role="radio"]):not([role="switch"]):not([role="checkbox"]):not([role="menuitem"]):not([role="menuitemcheckbox"]):not([role="menuitemradio"]):not([role="option"]):not([role="combobox"]):not([role="slider"]):not([role="spinbutton"]):not([role="gridcell"]):not([role="treeitem"]):not([aria-expanded][aria-controls*="-panel-"]):active:not(:disabled):not([aria-disabled="true"]) {
  transform: scale(0.98);
}
/* Square-rounded icon-only buttons matching UI SDK / shadcn */
body button[aria-label]:not([role="tab"]):not([role="radio"]):not([role="switch"]):not([role="checkbox"]):not([role="menuitem"]):not([role="option"]):has(> svg),
body button[aria-label]:not([role="tab"]):not([role="radio"]):not([role="switch"]):not([role="checkbox"]):not([role="menuitem"]):not([role="option"]):has(> [aria-hidden="true"]:only-child) {
  border-radius: 8px !important;
  min-width: 36px;
  min-height: 36px;
  padding: 0 8px;
}
/* Refined modal dialogs & alertdialogs matching UI SDK / shadcn */
body dialog[role="dialog"],
body dialog[role="alertdialog"] {
  box-sizing: border-box;
  padding: 24px !important;
  border-radius: 12px !important;
  border: 1px solid var(--pv-border) !important;
  background: var(--pv-elevated) !important;
  color: var(--pv-fg) !important;
  box-shadow: 0 24px 64px oklch(0 0 0 / 50%) !important;
  min-width: min(380px, calc(100vw - 32px));
  max-width: min(440px, calc(100vw - 32px));
}
body dialog[role="dialog"]::backdrop,
body dialog[role="alertdialog"]::backdrop {
  background: oklch(0 0 0 / 55%);
  backdrop-filter: blur(4px);
  -webkit-backdrop-filter: blur(4px);
}
body dialog [id$="-title"] {
  font-size: 17px !important;
  font-weight: 600 !important;
  letter-spacing: -0.015em;
  line-height: 1.3;
  margin-bottom: 4px;
}
body dialog [id$="-description"] {
  font-size: 13.5px !important;
  line-height: 1.5;
  color: var(--pv-muted) !important;
  margin-bottom: 16px;
}
/* Primary CTA button inside dialog footers & primary save/confirm actions */
body dialog button[data-testid*="save"],
body dialog button[data-testid*="confirm"],
body button[data-testid*="primary"] {
  background: var(--pv-primary-bg) !important;
  color: var(--pv-primary-fg) !important;
  border-color: transparent !important;
}
body dialog button[data-testid*="save"]:hover:not(:disabled),
body dialog button[data-testid*="confirm"]:hover:not(:disabled),
body button[data-testid*="primary"]:hover:not(:disabled) {
  background: var(--pv-primary-hover) !important;
}
body dialog button[data-testid*="delete"],
body dialog button[data-testid*="destructive"] {
  background: light-dark(oklch(0.55 0.22 27), oklch(0.58 0.21 25)) !important;
  color: oklch(0.99 0 0) !important;
  border-color: transparent !important;
}
/* Refined text fields, textareas, and native selects */
body input:not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="color"]):not([type="file"]):not([autocomplete="one-time-code"]),
body textarea,
body select {
  font-family: inherit;
  font-size: 14px;
  border-radius: 8px;
  padding: 7px 12px;
  background: light-dark(oklch(1 0 0), oklch(0.175 0 0));
  border: 1px solid var(--pv-border-strong);
  color: var(--pv-fg);
  transition: border-color 120ms ease, box-shadow 120ms ease;
}
body input:not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([autocomplete="one-time-code"]):focus-visible,
body textarea:focus-visible,
body select:focus-visible {
  outline: 2px solid var(--pv-ring);
  outline-offset: 1px;
  border-color: light-dark(oklch(0.58 0.16 255), oklch(0.7 0.14 255));
}
/* Refined popovers, menus, and tooltips */
body [popover] {
  border-radius: 10px;
  border-color: var(--pv-border);
  background: var(--pv-elevated);
  box-shadow: 0 14px 36px oklch(0 0 0 / 32%);
}
</style><!-- exact-preview-style-end -->`;

export function postProcessHtml(html) {
  let out = html
    .replace(/<base href="\/">\r?\n?/i, '')
    .replace(/<link rel="manifest" href="\.\/manifest\.json">\r?\n?/i, '')
    .replace(/<!-- exact-preview-bridge-start -->[\s\S]*?<!-- exact-preview-bridge-end -->\r?\n?/g, '')
    .replace(/<!-- exact-preview-style-start -->[\s\S]*?<!-- exact-preview-style-end -->\r?\n?/g, '')
    .replace(/<script data-exact-preview-bridge>[\s\S]*?<\/script>\r?\n?/g, '')
    .replace(/<style data-exact-preview-style>[\s\S]*?<\/style>\r?\n?/g, '');

  const firstStyle = out.indexOf('<style>');
  if (firstStyle !== -1) {
    out = out.slice(0, firstStyle) + PREVIEW_SCRIPT + '\n' + out.slice(firstStyle);
  } else {
    out = PREVIEW_SCRIPT + '\n' + out;
  }

  // Inject preview polish stylesheet AFTER Exact's own <style> block so cascade overrides cleanly
  const lastStyleEnd = out.lastIndexOf('</style>');
  if (lastStyleEnd !== -1) {
    const at = lastStyleEnd + '</style>'.length;
    out = out.slice(0, at) + '\n' + PREVIEW_STYLE + out.slice(at);
  } else {
    out = out + '\n' + PREVIEW_STYLE;
  }
  return out;
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes('--verify-chunks')) {
    const dangling = findDanglingPreviewChunks(previewsOutDir);
    if (dangling.length) {
      console.error('Dangling preview dynamic chunk references detected in docs/public/previews:');
      for (const { file, ref } of dangling) {
        console.error(`  - ${file} references missing ./${ref}`);
      }
      console.error('Run `npm run docs:previews -- --force` to rebuild and copy sidecar chunks.');
      process.exit(1);
    }
    const htmlCount = existsSync(previewsOutDir)
      ? readdirSync(previewsOutDir).filter((f) => f.endsWith('.html')).length
      : 0;
    console.log(`preview chunks verified: ${htmlCount} preview pages, 0 dangling sidecar references`);
    return;
  }

  const exactDir = resolve(process.env.EXACT || join(repoDir, '.exact', 'checkout'));
  const exactBin =
    process.env.EXACT_BIN ||
    (existsSync(join(exactDir, 'target', 'release', 'exact'))
      ? join(exactDir, 'target', 'release', 'exact')
      : join(exactDir, 'target', 'debug', 'exact'));
  if (!existsSync(exactBin)) {
    console.error(
      `Exact 3 binary not found at ${exactBin}.\nRun \`npm run exact:setup\` or set EXACT=/path/to/exact.`,
    );
    process.exit(1);
  }

  const force = args.includes('--force');
  const noCache = args.includes('--no-cache');
  const restyleOnly = args.includes('--restyle');
  const onlyIdx = args.indexOf('--only');
  const onlySet =
    onlyIdx !== -1 && args[onlyIdx + 1]
      ? new Set(args[onlyIdx + 1].split(',').map((s) => s.trim()).filter(Boolean))
      : null;
  const jobsIdx = args.indexOf('--jobs');
  const jobs = Math.max(1, Number(jobsIdx !== -1 ? args[jobsIdx + 1] : 4) || 4);

  const compat = JSON.parse(readFileSync(join(repoDir, 'compatibility.json'), 'utf8'));
  const pkg = JSON.parse(readFileSync(join(repoDir, 'package.json'), 'utf8'));

  // Stage a clean, minimal copy of @k3th3r/exact-ui-sdk (only package.json + src/**/*.contract)
  // so Exact never recursively scans .exact/, node_modules/, test/, or docs/ when resolving file: deps.
  const sdkStageDir = mkdtempSync(join(tmpdir(), 'exact-preview-sdk-'));
  const cleanupSdkStage = () => rmSync(sdkStageDir, { recursive: true, force: true });
  process.on('exit', cleanupSdkStage);
  writeFileSync(join(sdkStageDir, 'package.json'), readFileSync(join(repoDir, 'package.json')));
  const exportedTargets = Object.values(pkg.exports ?? {}).filter(
    (t) => typeof t === 'string' && t.endsWith('.contract'),
  );
  for (const target of exportedTargets) {
    const rel = target.replace(/^\.\//, '');
    const srcFile = join(repoDir, rel);
    if (!existsSync(srcFile)) continue;
    const dstFile = join(sdkStageDir, rel);
    mkdirSync(dirname(dstFile), { recursive: true });
    writeFileSync(dstFile, readFileSync(srcFile));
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

  function computeInputHash(slug, contractSource) {
    const h = createHash('sha256');
    h.update('v4-exact3\0');
    h.update(compat.exact + '\0');
    h.update(PREVIEW_SCRIPT + '\0');
    h.update(PREVIEW_STYLE + '\0');
    h.update(contractSource + '\0');
    const entries = Object.entries(pkg.exports ?? {})
      .filter(([, target]) => typeof target === 'string' && target.endsWith('.contract'))
      .sort(([a], [b]) => a.localeCompare(b));
    for (const [subpath, target] of entries) {
      const modSlug = subpath === '.' ? null : subpath.replace(/^\.\//, '');
      const rel = target.replace(/^\.\//, '');
      if (
        (modSlug && contractSource.includes(`${pkg.name}/${modSlug}"`)) ||
        contractSource.includes(`"${pkg.name}"`)
      ) {
        h.update(rel + '\0');
        h.update(readFileSync(join(repoDir, rel)));
      }
    }
    const ownTarget = pkg.exports?.[`./${slug}`];
    if (typeof ownTarget === 'string') {
      const own = join(repoDir, ownTarget.replace(/^\.\//, ''));
      if (existsSync(own)) {
        h.update(`own:${slug}\0`);
        h.update(readFileSync(own));
      }
    }
    return h.digest('hex');
  }

  function buildOne(slug) {
    return new Promise((resolvePromise) => {
      const srcPath = join(previewsSrcDir, `${slug}.contract`);
      const outPath = join(previewsOutDir, `${slug}.html`);
      const source = readFileSync(srcPath, 'utf8');
      const hash = computeInputHash(slug, source);

      // Only accept a cache hit if the HTML AND its full transitive sidecar closure exist on disk.
      const hasDanglingForSlug =
        existsSync(outPath) &&
        findDanglingTransitiveChunks(previewsOutDir, `${slug}.html`).length > 0;
      if (!force && cache[slug] === hash && existsSync(outPath) && !hasDanglingForSlug) {
        resolvePromise({ slug, status: 'cached', bytes: readFileSync(outPath).length, warnings: [] });
        return;
      }

      const stageDir = mkdtempSync(join(tmpdir(), `exact-preview-${slug}-`));
      const distDir = join(stageDir, 'dist');
      const cleanup = () => rmSync(stageDir, { recursive: true, force: true });

      try {
        const depDir = join(stageDir, 'node_modules', '@k3th3r', 'exact-ui-sdk');
        mkdirSync(depDir, { recursive: true });
        cpSync(sdkStageDir, depDir, { recursive: true });
        writeFileSync(
          join(stageDir, 'package.json'),
          JSON.stringify({
            name: `preview-${slug}`,
            private: true,
            dependencies: { [pkg.name]: pkg.version },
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
            web_mounted_references: true,
            host: { web: {} },
            ...extra,
          }),
        );
        writeFileSync(join(stageDir, 'app.contract'), source);
        const webModPath = join(previewsSrcDir, `${slug}.web.mjs`);
        if (existsSync(webModPath)) {
          mkdirSync(join(stageDir, 'modules', 'web'), { recursive: true });
          writeFileSync(join(stageDir, 'modules', 'web', 'index.mjs'), readFileSync(webModPath));
        }

        const t0 = Date.now();
        const buildArgs = ['--static-web', 'build', stageDir, '--out', distDir, '--json'];
        if (exactBin.includes('/target/debug/')) {
          buildArgs.splice(3, 0, '--dev');
        }
        const child = spawn(
          exactBin,
          buildArgs,
          {
            env: {
              ...process.env,
              EXACT: exactDir,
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
          // Automatically copy every dynamic JS/MJS/WASM sidecar chunk emitted beside index.html
          // (e.g. documents-glue-*.js, picker-glue-*.js, sqlite3.mjs, *.wasm) so --inline previews never 404.
          const sidecars = copyPreviewSidecars(distDir, previewsOutDir);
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
            sidecars,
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

  if (restyleOnly) {
    let updated = 0;
    for (const slug of slugs) {
      const outPath = join(previewsOutDir, `${slug}.html`);
      if (!existsSync(outPath)) continue;
      const html = readFileSync(outPath, 'utf8');
      writeFileSync(outPath, postProcessHtml(html));
      const src = readFileSync(join(previewsSrcDir, `${slug}.contract`), 'utf8');
      cache[slug] = computeInputHash(slug, src);
      updated += 1;
    }
    if (!noCache) {
      writeFileSync(cachePath, JSON.stringify(cache, null, 2) + '\n');
    }
    console.log(`Restyled ${updated} compiled previews in-place.`);
    process.exit(0);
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
        const chunks = res.sidecars?.length ? ` + ${res.sidecars.length} sidecars` : '';
        console.log(`  ✓ ${res.slug} — ${kb} KB in ${(res.ms / 1000).toFixed(1)}s${chunks}${warn}`);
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

  const dangling = findDanglingPreviewChunks(previewsOutDir);
  if (dangling.length) {
    console.error('Dangling preview dynamic chunk references detected after build:');
    for (const { file, ref } of dangling) {
      console.error(`  - ${file} references missing ./${ref}`);
    }
    process.exit(1);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
