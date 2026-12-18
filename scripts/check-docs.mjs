#!/usr/bin/env node
/**
 * Perfect-docs verification for @k3th3r/exact-ui-sdk:
 *  1. Export <-> documentation parity (every package.json subpath export has a docs page,
 *     every documented component/core page and JSX reference points to a real export,
 *     and every re-exported symbol in index.contract exists in its source .contract file).
 *  2. Internal cross-links and #anchors across Astro MDX docs and root Markdown files
 *     (README.md, CATALOG.md, CONTRIBUTING.md, exact-requests.md, AGENTS.md, CODING_STANDARDS.md).
 *  3. Zero dangling dynamic sidecar chunks (*-glue-*.js, *.mjs, *.wasm) in docs/public/previews.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));

const ROOT_MARKDOWN_FILES = [
  'README.md',
  'CATALOG.md',
  'CONTRIBUTING.md',
  'exact-requests.md',
  'EXACT3_MIGRATION.md',
  'AGENTS.md',
  'CODING_STANDARDS.md',
];

const STATIC_ASTRO_ROUTES = new Set([
  '/',
  '/docs',
  '/docs.md',
  '/docs/compatibility',
  '/docs/compatibility.md',
  '/llms.txt',
  '/search-index.json',
  '/docs/components/llms.txt',
  '/docs/core/llms.txt',
  '/docs/guides/llms.txt',
  '/docs/agents/llms.txt',
]);

const UNHASHED_UNUSED_GLUE_FALLBACKS = new Set(['picker-glue.js', 'documents-glue.js']);

function walkFiles(dir, predicate, out = []) {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, predicate, out);
    else if (predicate(full, entry.name)) out.push(full);
  }
  return out;
}

export function stripMarkdownCode(markdown) {
  // Strip YAML frontmatter, fenced code blocks (``` or ~~~), and inline code spans
  return markdown
    .replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, '')
    .replace(/^(`{3,}|~{3,})[^\n]*\n[\s\S]*?^\1[ \t]*$/gm, '')
    .replace(/`[^`\n]+`/g, '');
}

export function githubSlug(text) {
  return text
    .trim()
    .toLowerCase()
    .replace(/<[^>]+>/g, '')
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .replace(/\s/g, '-');
}

export function extractAnchors(markdown) {
  const withoutFences = markdown
    .replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, '')
    .replace(/^(`{3,}|~{3,})[^\n]*\n[\s\S]*?^\1[ \t]*$/gm, '');
  const seen = new Map();
  const anchors = new Set();
  for (const match of withoutFences.matchAll(/^#{1,6}\s+(.+)$/gm)) {
    const raw = match[1].replace(/\s+#+\s*$/, '').trim();
    const base = githubSlug(raw);
    if (!base) continue;
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    anchors.add(count === 0 ? base : `${base}-${count}`);
  }
  for (const match of withoutFences.matchAll(/\bid=["']([^"']+)["']/g)) {
    anchors.add(match[1]);
  }
  return anchors;
}

export function extractLinks(markdown) {
  const clean = stripMarkdownCode(markdown);
  const links = [];
  // Standard markdown links (excluding image syntax ![...](...))
  for (const match of clean.matchAll(/(?<!!)\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) {
    links.push(match[1]);
  }
  // JSX / HTML href attributes
  for (const match of clean.matchAll(/\bhref=["']([^"']+)["']/g)) {
    links.push(match[1]);
  }
  return links;
}

function parseFrontmatter(markdown) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---/.exec(markdown);
  if (!match) return {};
  const data = {};
  for (const line of match[1].split('\n')) {
    const kv = /^([A-Za-z0-9_-]+):\s*(.+)$/.exec(line.trim());
    if (kv) data[kv[1]] = kv[2].replace(/^['"]|['"]$/g, '').trim();
  }
  return data;
}

function checkExportDocParity(rootDir, errors) {
  const pkgPath = join(rootDir, 'package.json');
  if (!existsSync(pkgPath)) {
    errors.push('Missing package.json');
    return;
  }
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
  const exportsObj = pkg.exports ?? {};
  const exportSlugs = new Set();

  for (const [subpath, target] of Object.entries(exportsObj)) {
    if (typeof target !== 'string') continue;
    const targetPath = join(rootDir, target);
    if (!existsSync(targetPath)) {
      errors.push(`package.json export "${subpath}" points to missing file "${target}"`);
    }
    if (subpath !== '.') {
      exportSlugs.add(subpath.replace(/^\.\//, ''));
    }
  }

  // Every package *.contract under src/ (or root in minimal test fixtures) must be exported
  const indexRel = typeof exportsObj['.'] === 'string' ? exportsObj['.'].replace(/^\.\//, '') : 'index.contract';
  const contractRoot = existsSync(join(rootDir, 'src')) ? join(rootDir, 'src') : rootDir;
  const contractFiles = contractRoot === rootDir
    ? readdirSync(rootDir).filter((e) => e.endsWith('.contract')).map((e) => join(rootDir, e)).sort()
    : walkFiles(contractRoot, (_, name) => name.endsWith('.contract')).sort();
  for (const full of contractFiles) {
    const rel = relative(rootDir, full).replace(/\\/g, '/');
    if (rel === indexRel) continue;
    const base = rel.split('/').pop();
    const slug = base.slice(0, -'.contract'.length);
    if (!exportSlugs.has(slug)) {
      errors.push(`Contract "${rel}" is not exported in package.json "exports"`);
    }
  }

  // Verify index.contract re-exports exist in their source .contract files
  const indexPath = join(rootDir, indexRel);
  if (existsSync(indexPath)) {
    const indexSrc = readFileSync(indexPath, 'utf8');
    const indexDir = dirname(indexPath);
    for (const line of indexSrc.split('\n')) {
      const m = /^use\s+(.+?)\s+from\s+"(\.[^"]+\.contract)"/.exec(line.trim());
      if (!m) continue;
      const sourceRef = m[2];
      const fullSource = resolve(indexDir, sourceRef);
      if (!existsSync(fullSource)) {
        errors.push(`${indexRel} imports missing file "${sourceRef}"`);
        continue;
      }
      const text = readFileSync(fullSource, 'utf8');
      const decls = new Set(
        [...text.matchAll(/^(?:component|shape|fn|type|enum|const)\s+(\w+)/gm)].map((x) => x[1]),
      );
      for (const symbol of m[1].split(',').map((s) => s.trim()).filter(Boolean)) {
        if (!decls.has(symbol)) {
          errors.push(`${indexRel} re-exports "${symbol}" from "${sourceRef}", but no declaration was found`);
        }
      }
    }
  }

  // Export <-> MDX docs page parity
  const docsContentDir = join(rootDir, 'docs', 'src', 'content', 'docs');
  if (!existsSync(docsContentDir)) return;

  const documentedModules = new Map();
  const moduleDocDirs = ['components', 'core/behaviors', 'core/utilities'];
  for (const sub of moduleDocDirs) {
    const dir = join(docsContentDir, sub);
    if (!existsSync(dir)) continue;
    for (const file of readdirSync(dir).sort()) {
      if (!file.endsWith('.mdx') || file === 'index.mdx') continue;
      const slug = file.slice(0, -'.mdx'.length);
      const rel = `docs/src/content/docs/${sub}/${file}`;
      if (documentedModules.has(slug)) {
        errors.push(`Duplicate module docs page for "${slug}": ${documentedModules.get(slug)} and ${rel}`);
      }
      documentedModules.set(slug, rel);
      if (!exportSlugs.has(slug)) {
        errors.push(`Documented module page "${rel}" points to missing package.json export "./${slug}"`);
      }

      const content = readFileSync(join(dir, file), 'utf8');
      const fm = parseFrontmatter(content);
      if (!fm.module) {
        errors.push(`Module docs page "${rel}" is missing required frontmatter module="${slug}"`);
      } else if (fm.module !== slug) {
        errors.push(
          `Frontmatter module="${fm.module}" in "${rel}" does not match page slug "${slug}"`,
        );
      } else if (!exportSlugs.has(fm.module)) {
        errors.push(`Frontmatter module="${fm.module}" in "${rel}" is not exported in package.json`);
      }
      if (fm.component && !exportSlugs.has(fm.component)) {
        errors.push(`Frontmatter component="${fm.component}" in "${rel}" is not exported in package.json`);
      }
      if (sub === 'components') {
        const previewSrc = join(rootDir, 'docs', 'previews', `${slug}.contract`);
        const previewHtml = join(rootDir, 'docs', 'public', 'previews', `${slug}.html`);
        if (existsSync(previewSrc) && !existsSync(previewHtml)) {
          errors.push(
            `Component page "${rel}" has preview source docs/previews/${slug}.contract without compiled docs/public/previews/${slug}.html`,
          );
        }
      }
    }
  }

  for (const slug of [...exportSlugs].sort()) {
    if (!documentedModules.has(slug)) {
      errors.push(`Exported contract "./${slug}" has no docs page in components/, core/behaviors/, or core/utilities/`);
    }
  }

  // Verify MDX component props (<ApiReference module="..."/>, <InstallCommand module="..."/>, <ComponentPreview slug="..."/>)
  const previewsDir = join(rootDir, 'docs', 'previews');
  const previewsPublicDir = join(rootDir, 'docs', 'public', 'previews');
  const mdxFiles = walkFiles(docsContentDir, (_, name) => name.endsWith('.mdx') || name.endsWith('.md')).sort();
  for (const full of mdxFiles) {
    const rel = relative(rootDir, full);
    const clean = stripMarkdownCode(readFileSync(full, 'utf8'));
    for (const m of clean.matchAll(/<(?:ApiReference|InstallCommand|ParityGaps)\b[^>]*\bmodule=["']([^"']+)["']/g)) {
      if (!exportSlugs.has(m[1])) {
        errors.push(`${rel} references unknown module="${m[1]}"`);
      }
    }
    if (existsSync(previewsDir)) {
      for (const m of clean.matchAll(/<ComponentPreview\b[^>]*\bslug=["']([^"']+)["']/g)) {
        const previewSlug = m[1];
        if (!existsSync(join(previewsDir, `${previewSlug}.contract`))) {
          errors.push(`${rel} references <ComponentPreview slug="${previewSlug}" /> without docs/previews/${previewSlug}.contract`);
        }
        if (!existsSync(join(previewsPublicDir, `${previewSlug}.html`))) {
          errors.push(`${rel} references <ComponentPreview slug="${previewSlug}" /> without compiled docs/public/previews/${previewSlug}.html`);
        }
      }
    }
  }
}

function checkInternalLinksAndAnchors(rootDir, errors) {
  const docsContentDir = join(rootDir, 'docs', 'src', 'content', 'docs');
  const docsPublicDir = join(rootDir, 'docs', 'public');
  const mdxFiles = walkFiles(docsContentDir, (_, name) => name.endsWith('.mdx') || name.endsWith('.md')).sort();

  const routeToFile = new Map();
  const validRoutes = new Set(STATIC_ASTRO_ROUTES);
  const anchorCache = new Map();
  const getAnchors = (filePath) => {
    if (!anchorCache.has(filePath)) {
      anchorCache.set(filePath, extractAnchors(readFileSync(filePath, 'utf8')));
    }
    return anchorCache.get(filePath);
  };

  for (const full of mdxFiles) {
    const rel = relative(docsContentDir, full).replace(/\\/g, '/').replace(/\.mdx?$/, '');
    const route =
      rel === 'index'
        ? '/docs'
        : rel.endsWith('/index')
          ? `/docs/${rel.slice(0, -'/index'.length)}`
          : `/docs/${rel}`;
    validRoutes.add(route);
    validRoutes.add(`${route}.md`);
    routeToFile.set(route, full);
  }

  // Check Astro docs internal links & anchors
  for (const full of mdxFiles) {
    const rel = relative(rootDir, full);
    const text = readFileSync(full, 'utf8');
    const ownAnchors = getAnchors(full);

    for (const target of extractLinks(text)) {
      if (!target || /^(?:https?:|mailto:|tel:|data:|javascript:)/i.test(target)) continue;
      const [rawPath, rawAnchor] = target.split('#');
      const anchor = rawAnchor ? decodeURIComponent(rawAnchor) : '';

      if (!rawPath) {
        if (anchor && !ownAnchors.has(anchor)) {
          errors.push(`${rel}: broken same-page anchor "#${anchor}"`);
        }
        continue;
      }

      if (rawPath.startsWith('/')) {
        const norm = rawPath.length > 1 ? rawPath.replace(/\/$/, '') : rawPath;
        const publicAsset = existsSync(join(docsPublicDir, norm.slice(1)));
        if (!validRoutes.has(norm) && !publicAsset) {
          errors.push(`${rel}: broken internal docs link "${target}"`);
          continue;
        }
        if (anchor && routeToFile.has(norm)) {
          const targetAnchors = getAnchors(routeToFile.get(norm));
          if (!targetAnchors.has(anchor)) {
            errors.push(`${rel}: broken anchor "#${anchor}" in "${target}"`);
          }
        }
      } else {
        const resolved = resolve(dirname(full), rawPath);
        if (!existsSync(resolved)) {
          errors.push(`${rel}: broken relative link "${target}"`);
        } else if (anchor && /\.(?:md|mdx)$/.test(resolved)) {
          const targetAnchors = getAnchors(resolved);
          if (!targetAnchors.has(anchor)) {
            errors.push(`${rel}: broken anchor "#${anchor}" in "${target}"`);
          }
        }
      }
    }
  }

  // Check root Markdown files (README.md, CATALOG.md, CONTRIBUTING.md, etc.)
  for (const filename of ROOT_MARKDOWN_FILES) {
    const full = join(rootDir, filename);
    if (!existsSync(full)) continue;
    const text = readFileSync(full, 'utf8');
    const ownAnchors = getAnchors(full);

    for (const target of extractLinks(text)) {
      if (!target || /^(?:https?:|mailto:|tel:|data:|javascript:)/i.test(target)) continue;
      const [rawPath, rawAnchor] = target.split('#');
      const anchor = rawAnchor ? decodeURIComponent(rawAnchor) : '';

      if (!rawPath) {
        if (anchor && !ownAnchors.has(anchor)) {
          errors.push(`${filename}: broken same-file anchor "#${anchor}"`);
        }
        continue;
      }

      if (rawPath.startsWith('/')) {
        const norm = rawPath.length > 1 ? rawPath.replace(/\/$/, '') : rawPath;
        if (!validRoutes.has(norm) && !existsSync(join(rootDir, norm.slice(1)))) {
          errors.push(`${filename}: broken root link "${target}"`);
        }
        continue;
      }

      const resolved = resolve(dirname(full), rawPath);
      if (!existsSync(resolved)) {
        errors.push(`${filename}: broken relative link "${target}"`);
      } else if (anchor && /\.(?:md|mdx)$/.test(resolved)) {
        const targetAnchors = getAnchors(resolved);
        if (!targetAnchors.has(anchor)) {
          errors.push(`${filename}: broken anchor "#${anchor}" in "${target}"`);
        }
      }
    }
  }
}

function checkPreviewChunks(rootDir, errors) {
  const outDir = join(rootDir, 'docs', 'public', 'previews');
  if (!existsSync(outDir)) return;
  const entries = readdirSync(outDir);
  const present = new Set(entries);

  for (const file of entries.sort()) {
    if (!file.endsWith('.html') && !file.endsWith('.js') && !file.endsWith('.mjs')) continue;
    const full = join(outDir, file);
    if (!statSync(full).isFile()) continue;
    const isHtml = file.endsWith('.html');
    const raw = readFileSync(full, 'utf8');
    // Strip only the inlined `data-entry="./app-*.js"` attribute; active `import(...)` calls remain checked.
    const cleaned = isHtml ? raw.replace(/\bdata-entry="\.\/app-[^"]+"/g, '') : raw;
    const refs = new Set();

    for (const match of cleaned.matchAll(/["'`](\.\/[A-Za-z0-9_./-]+\.(?:m?js|wasm))["'`]/g)) {
      const ref = match[1].slice(2);
      if (isHtml && UNHASHED_UNUSED_GLUE_FALLBACKS.has(ref)) continue;
      refs.add(ref);
    }
    for (const match of cleaned.matchAll(
      /\bnew\s+URL\(\s*["'`](?!\/|[A-Za-z][A-Za-z0-9+.-]*:)((?:\.\/)?[A-Za-z0-9_./-]+\.(?:m?js|wasm))["'`]\s*,\s*import\.meta\.url\s*\)/g,
    )) {
      const ref = match[1].replace(/^\.\//, '');
      if (isHtml && UNHASHED_UNUSED_GLUE_FALLBACKS.has(ref)) continue;
      refs.add(ref);
    }

    for (const ref of [...refs].sort()) {
      if (!present.has(ref) && !existsSync(join(outDir, ref))) {
        errors.push(`docs/public/previews/${file}: dangling dynamic chunk reference "./${ref}"`);
      }
    }
  }
}

export function checkDocs(rootDir = ROOT) {
  const errors = [];
  checkExportDocParity(rootDir, errors);
  checkInternalLinksAndAnchors(rootDir, errors);
  checkPreviewChunks(rootDir, errors);
  return errors;
}

function main() {
  const errors = checkDocs(ROOT);
  if (errors.length) {
    console.error(`perfect-docs check failed with ${errors.length} issue(s):`);
    for (const err of errors) console.error(`  - ${err}`);
    process.exit(1);
  }
  console.log('perfect-docs check passed: exports, cross-links, anchors, and preview chunks verified.');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
