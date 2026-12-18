#!/usr/bin/env node
/**
 * Deep-module boundary & acyclic runtime dependency checker for @k3th3r/exact-ui-sdk:
 *  1. Prevents cross-package internal deep imports between isolated architectural zones:
 *       - docs/src/** (Astro docs web app)
 *       - docs/scripts/** (Astro docs build/sync scripts)
 *       - scripts/** (repo CI/PBT/Bombadil tooling)
 *       - root *.mjs (catalog & differential corpora)
 *       - test/** (Contract fixture apps & a11y checks)
 *     (Test files `scripts/*.test.mjs` may import `docs/scripts/*.mjs` for unit testing.)
 *  2. Prevents test/*.contract from bypassing package exports via relative `../../<mod>.contract`.
 *  3. Prevents circular runtime imports across JS/TS/MJS/Astro files (ignoring `import type`)
 *     and circular `use` dependencies across root `.contract` modules.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, normalize, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));

const IGNORED_DIRS = new Set(['node_modules', '.exact', '.git', '.astro', '.local', 'dist', 'public']);

function walkFiles(dir, predicate, out = []) {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (IGNORED_DIRS.has(entry.name)) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, predicate, out);
    else if (predicate(full, entry.name)) out.push(full);
  }
  return out;
}

export function classifyZone(relPath) {
  const norm = relPath.replace(/\\/g, '/');
  if (norm.startsWith('docs/src/')) return 'docs-src';
  if (norm.startsWith('docs/scripts/')) return 'docs-scripts';
  if (norm.startsWith('docs/')) return 'docs-config';
  if (norm.startsWith('scripts/')) return 'scripts';
  if (norm.startsWith('corpus/')) return 'corpus';
  if (norm.startsWith('test/')) return 'test';
  return 'root';
}

function isAllowedCrossZone(fromRel, fromZone, toZone) {
  if (fromZone === toZone) return true;
  // Unit tests in scripts/*.test.mjs are allowed to import build/sync tooling in docs/scripts/
  if (fromZone === 'scripts' && /\.test\.mjs$/.test(fromRel) && toZone === 'docs-scripts') {
    return true;
  }
  // Root catalog.mjs orchestrator may import its helper modules from scripts/
  if (fromZone === 'root' && fromRel === 'catalog.mjs' && toZone === 'scripts') {
    return true;
  }
  return false;
}

function stripJsComments(source) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:\\])\/\/[^\n]*/g, '$1');
}

export function extractRuntimeImports(source, { isAstro = false } = {}) {
  const blocks = [];
  if (isAstro) {
    const fm = /^---\r?\n([\s\S]*?)\r?\n---/.exec(source);
    if (fm) blocks.push(fm[1]);
    for (const m of source.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)) {
      blocks.push(m[1]);
    }
  } else {
    blocks.push(source);
  }

  const specs = [];
  for (const block of blocks) {
    const clean = stripJsComments(block);
    // Match static import / export-from, skipping `import type` and `export type`
    for (const m of clean.matchAll(
      /\b(import|export)\s+(?!type\b)(?:[^'";]*?\s+from\s+)?["']([^"']+)["']/g,
    )) {
      const clause = m[0];
      // Skip pure type-only named imports like `import { type Foo, type Bar } from '...'`,
      // while preserving default/namespace imports combined with type-only named imports
      // such as `import Foo, { type Bar } from '...'`.
      const bindingMatch = /\b(?:import|export)\s+([\s\S]*?)\s+from\s+["']/.exec(clause);
      if (bindingMatch) {
        const bindings = bindingMatch[1].trim();
        if (/^\{[\s\S]*\}$/.test(bindings)) {
          const items = bindings
            .slice(1, -1)
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);
          if (items.length > 0 && items.every((item) => /^type\s+/.test(item))) continue;
        }
      }
      specs.push(m[2]);
    }
    // Dynamic import("...")
    for (const m of clean.matchAll(/\bimport\s*\(\s*["']([^"']+)["']\s*\)/g)) {
      specs.push(m[1]);
    }
  }
  return specs;
}

function resolveImportTarget(rootDir, fromFull, specifier) {
  let candidateBase = null;
  if (specifier.startsWith('@/')) {
    candidateBase = join(rootDir, 'docs', 'src', specifier.slice(2));
  } else if (specifier.startsWith('.')) {
    candidateBase = resolve(dirname(fromFull), specifier);
  } else {
    return null;
  }

  const candidates = [
    candidateBase,
    `${candidateBase}.ts`,
    `${candidateBase}.tsx`,
    `${candidateBase}.mjs`,
    `${candidateBase}.js`,
    `${candidateBase}.astro`,
    join(candidateBase, 'index.ts'),
    join(candidateBase, 'index.tsx'),
    join(candidateBase, 'index.mjs'),
    join(candidateBase, 'index.js'),
  ];
  for (const cand of candidates) {
    if (existsSync(cand) && statSync(cand).isFile()) {
      return normalize(relative(rootDir, cand)).replace(/\\/g, '/');
    }
  }
  return null;
}

export function findCycles(graph) {
  const state = new Map(); // 0/undef = unvisited, 1 = visiting, 2 = visited
  const stack = [];
  const cycles = [];
  const seenSignatures = new Set();

  function dfs(node) {
    state.set(node, 1);
    stack.push(node);
    for (const next of graph.get(node) ?? []) {
      if (!graph.has(next)) continue;
      const st = state.get(next);
      if (st === 1) {
        const cycle = [...stack.slice(stack.indexOf(next)), next];
        const sig = [...cycle.slice(0, -1)].sort().join('|');
        if (!seenSignatures.has(sig)) {
          seenSignatures.add(sig);
          cycles.push(cycle);
        }
      } else if (!st) {
        dfs(next);
      }
    }
    stack.pop();
    state.set(node, 2);
  }

  for (const node of [...graph.keys()].sort()) {
    if (!state.get(node)) dfs(node);
  }
  return cycles;
}

export function checkBoundaries(rootDir = ROOT) {
  const errors = [];

  // 1. Package *.contract acyclic dependency graph & no escaping imports (src/** or root in test fixtures)
  const srcDir = join(rootDir, 'src');
  const useSrc = existsSync(srcDir);
  const contractRoot = useSrc ? srcDir : rootDir;
  const contractFiles = useSrc
    ? walkFiles(srcDir, (_, name) => name.endsWith('.contract')).sort()
    : existsSync(rootDir)
      ? readdirSync(rootDir).filter((f) => f.endsWith('.contract')).map((f) => join(rootDir, f)).sort()
      : [];
  const contractGraph = new Map();
  for (const full of contractFiles) {
    const rel = normalize(relative(rootDir, full)).replace(/\\/g, '/');
    const text = readFileSync(full, 'utf8');
    const deps = [];
    for (const m of text.matchAll(/^use\s+.+?\s+from\s+"([^"]+)"/gm)) {
      const target = m[1];
      if (!target.startsWith('.')) continue;
      const resolvedFull = resolve(dirname(full), target);
      const resolvedRel = normalize(relative(rootDir, resolvedFull)).replace(/\\/g, '/');
      const escapesBoundary =
        resolvedRel.startsWith('..') ||
        (useSrc && !resolvedRel.startsWith('src/')) ||
        resolvedRel.startsWith('docs/') ||
        resolvedRel.startsWith('scripts/') ||
        resolvedRel.startsWith('test/');
      if (escapesBoundary) {
        errors.push(`${rel}: forbidden cross-boundary Contract import "${target}"`);
        continue;
      }
      deps.push(resolvedRel);
    }
    contractGraph.set(rel, deps);
  }
  for (const cycle of findCycles(contractGraph)) {
    errors.push(`Circular Contract dependency: ${cycle.join(' -> ')}`);
  }

  // 2. test/**/*.contract must use declared public package exports, never relative `../` or undeclared subpaths
  const pkgPath = join(rootDir, 'package.json');
  let pkgName = null;
  let declaredExports = null;
  if (existsSync(pkgPath)) {
    const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
    if (typeof pkg.name === 'string') pkgName = pkg.name;
    if (pkg.exports && typeof pkg.exports === 'object') {
      declaredExports = new Set(Object.keys(pkg.exports));
    }
  }
  const testDir = join(rootDir, 'test');
  const testContracts = walkFiles(testDir, (_, name) => name.endsWith('.contract')).sort();
  for (const full of testContracts) {
    const rel = relative(rootDir, full).replace(/\\/g, '/');
    const text = readFileSync(full, 'utf8');
    for (const m of text.matchAll(/^use\s+.+?\s+from\s+"([^"]+)"/gm)) {
      const target = m[1];
      if (target.startsWith('../')) {
        errors.push(`${rel}: bypasses package exports with relative import "${target}"`);
      } else if (pkgName && declaredExports) {
        if (target === pkgName && !declaredExports.has('.')) {
          errors.push(`${rel}: imports undeclared root export "${target}"`);
        } else if (target.startsWith(`${pkgName}/`)) {
          const subpath = `./${target.slice(pkgName.length + 1)}`;
          if (!declaredExports.has(subpath)) {
            errors.push(`${rel}: imports undeclared package subpath "${target}" (missing "${subpath}" in package.json exports)`);
          }
        }
      }
    }
  }

  // 3. JS/TS/MJS/Astro cross-zone boundary & runtime cycle check
  const codeFiles = walkFiles(rootDir, (_, name) => /\.(?:mjs|js|ts|tsx|astro)$/.test(name)).sort();
  const runtimeGraph = new Map();

  for (const full of codeFiles) {
    const rel = relative(rootDir, full).replace(/\\/g, '/');
    const fromZone = classifyZone(rel);
    const isAstro = rel.endsWith('.astro');
    const specs = extractRuntimeImports(readFileSync(full, 'utf8'), { isAstro });
    const deps = [];

    for (const spec of specs) {
      if (spec.includes('node_modules/')) {
        errors.push(`${rel}: deep import into node_modules "${spec}"`);
        continue;
      }
      if (spec.startsWith('@k3th3r/exact-ui-sdk/') && /\/(?:docs|scripts|test)\b/.test(spec)) {
        errors.push(`${rel}: forbidden deep internal package import "${spec}"`);
        continue;
      }

      const targetRel = resolveImportTarget(rootDir, full, spec);
      if (!targetRel) continue;
      deps.push(targetRel);

      const toZone = classifyZone(targetRel);
      if (!isAllowedCrossZone(rel, fromZone, toZone)) {
        errors.push(
          `${rel} (${fromZone}): forbidden cross-boundary deep import "${spec}" -> ${targetRel} (${toZone})`,
        );
      }
    }

    runtimeGraph.set(rel, deps);
  }

  for (const cycle of findCycles(runtimeGraph)) {
    errors.push(`Circular runtime dependency: ${cycle.join(' -> ')}`);
  }

  return errors;
}

function main() {
  const errors = checkBoundaries(ROOT);
  if (errors.length) {
    console.error(`module boundary check failed with ${errors.length} issue(s):`);
    for (const err of errors) console.error(`  - ${err}`);
    process.exit(1);
  }
  console.log('module boundary check passed: zero cross-package deep imports and zero circular runtime deps.');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
