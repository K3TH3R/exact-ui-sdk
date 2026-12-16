const RAW_BASE = import.meta.env.BASE_URL || '/';
const BASE = RAW_BASE.endsWith('/') ? RAW_BASE.slice(0, -1) : RAW_BASE;

/**
 * Prefix an internal absolute path with Astro's configured `base`.
 * External URLs, hash links, and already-prefixed paths are left untouched.
 */
export function withBase(path: string): string {
  if (!path) return BASE || '/';
  if (
    path.startsWith('http://') ||
    path.startsWith('https://') ||
    path.startsWith('mailto:') ||
    path.startsWith('#')
  ) {
    return path;
  }
  const normalized = path.startsWith('/') ? path : `/${path}`;
  if (!BASE) {
    return normalized;
  }
  if (normalized === BASE || normalized.startsWith(`${BASE}/`)) {
    return normalized;
  }
  if (normalized === '/') {
    return BASE || '/';
  }
  return `${BASE}${normalized}`;
}

/**
 * Strip Astro's configured `base` and trailing slash from a pathname for route matching.
 */
export function normalizePath(pathname: string): string {
  let p = pathname || '/';
  if (BASE && p.startsWith(BASE)) {
    p = p.slice(BASE.length) || '/';
  }
  if (p.length > 1 && p.endsWith('/')) {
    p = p.slice(0, -1);
  }
  return p;
}

/**
 * Convert a docs content collection entry id (e.g. "index", "components/index",
 * "components/accordion.mdx") into a clean route slug relative to `/docs`.
 * Returns "" for the root `/docs` index page.
 */
export function docIdToSlug(id: string): string {
  const cleaned = id.replace(/\.(mdx?|markdown)$/i, '').replace(/^\/+|\/+$/g, '');
  if (cleaned === 'index') return '';
  if (cleaned.endsWith('/index')) {
    return cleaned.slice(0, -'/index'.length);
  }
  return cleaned;
}

/**
 * Convert a docs content collection entry id into its canonical path (without base),
 * e.g. "index" -> "/docs", "components/accordion" -> "/docs/components/accordion".
 */
export function docIdToPath(id: string): string {
  const slug = docIdToSlug(id);
  return slug ? `/docs/${slug}` : '/docs';
}

/**
 * Convert a canonical docs path (without base) to its raw Markdown endpoint path.
 */
export function docPathToMarkdownPath(docPath: string): string {
  const cleaned = docPath.replace(/\/+$/, '');
  if (!cleaned || cleaned === '/docs') {
    return '/docs.md';
  }
  return `${cleaned}.md`;
}
