import type { CollectionEntry } from 'astro:content';
import { docIdToPath, docIdToSlug } from './url';

export interface NavItem {
  title: string;
  path: string;
  badge?: string;
  order: number;
}

export interface NavGroup {
  id: string;
  label: string;
  href?: string;
  items: NavItem[];
}

export interface PageNeighbor {
  title: string;
  path: string;
}

const SECTION_ORDER: Array<{ id: string; label: string }> = [
  { id: 'get-started', label: 'Get Started' },
  { id: 'guides', label: 'Guides' },
  { id: 'core', label: 'Core' },
  { id: 'core/behaviors', label: 'Core · Behaviors' },
  { id: 'core/utilities', label: 'Core · Utilities' },
  { id: 'core/recipes', label: 'Core · Recipes' },
  { id: 'components', label: 'Components' },
  { id: 'compatibility', label: 'Compatibility' },
  { id: 'agents', label: 'Agents' },
];

export function inferSection(entry: CollectionEntry<'docs'>): string {
  const slug = docIdToSlug(entry.id);
  if (slug.startsWith('core/behaviors')) return 'core/behaviors';
  if (slug.startsWith('core/utilities')) return 'core/utilities';
  if (slug.startsWith('core/recipes')) return 'core/recipes';
  if (entry.data.section) return entry.data.section;
  if (!slug) return 'get-started';
  const first = slug.split('/')[0];
  if (
    first === 'guides' ||
    first === 'components' ||
    first === 'core' ||
    first === 'compatibility' ||
    first === 'agents'
  ) {
    return first;
  }
  return 'get-started';
}

function sortNavItems(items: NavItem[]): NavItem[] {
  return [...items].sort((a, b) => {
    if (a.order !== b.order) return a.order - b.order;
    return a.title.localeCompare(b.title);
  });
}

export function buildSidebarGroups(entries: CollectionEntry<'docs'>[]): NavGroup[] {
  const buckets = new Map<string, NavItem[]>();
  const indexHrefs = new Map<string, string>();

  for (const entry of entries) {
    const slug = docIdToSlug(entry.id);
    const path = docIdToPath(entry.id);
    const groupKey = inferSection(entry);

    // Track overview/index pages for group headers
    if (
      slug === 'components' ||
      slug === 'core' ||
      slug === 'core/behaviors' ||
      slug === 'core/utilities' ||
      slug === 'core/recipes' ||
      slug === 'guides' ||
      slug === 'agents'
    ) {
      indexHrefs.set(groupKey, path);
    }

    const list = buckets.get(groupKey) ?? [];
    list.push({
      title: entry.data.title,
      path,
      badge: entry.data.badge,
      order: entry.data.order ?? (slug === groupKey || slug === '' ? 0 : 100),
    });
    buckets.set(groupKey, list);
  }

  // Always include the interactive Compatibility Matrix page in the Compatibility section
  const compatItems = buckets.get('compatibility') ?? [];
  if (!compatItems.some((item) => item.path === '/docs/compatibility')) {
    compatItems.unshift({
      title: 'Compatibility Matrix',
      path: '/docs/compatibility',
      order: 0,
    });
    buckets.set('compatibility', compatItems);
  }

  const groups: NavGroup[] = [];
  for (const def of SECTION_ORDER) {
    const rawItems = buckets.get(def.id);
    if (!rawItems || rawItems.length === 0) continue;
    groups.push({
      id: def.id,
      label: def.label,
      href: indexHrefs.get(def.id),
      items: sortNavItems(rawItems),
    });
  }

  return groups;
}

export function findNeighbors(
  groups: NavGroup[],
  currentPath: string,
): { previous?: PageNeighbor; next?: PageNeighbor } {
  const flat: PageNeighbor[] = [];
  for (const group of groups) {
    for (const item of group.items) {
      flat.push({ title: item.title, path: item.path });
    }
  }
  const idx = flat.findIndex((item) => item.path === currentPath);
  if (idx === -1) return {};
  return {
    previous: idx > 0 ? flat[idx - 1] : undefined,
    next: idx < flat.length - 1 ? flat[idx + 1] : undefined,
  };
}

export const TOP_NAV_LINKS = [
  { label: 'Docs', href: '/docs', matchPrefix: '/docs' },
  { label: 'Components', href: '/docs/components', matchPrefix: '/docs/components' },
  { label: 'Core', href: '/docs/core', matchPrefix: '/docs/core' },
  { label: 'Guides', href: '/docs/guides', matchPrefix: '/docs/guides' },
  { label: 'Compatibility', href: '/docs/compatibility', matchPrefix: '/docs/compatibility' },
  { label: 'Agents', href: '/docs/agents', matchPrefix: '/docs/agents' },
] as const;
