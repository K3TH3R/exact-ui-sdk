import type { CollectionEntry } from 'astro:content';
import { docIdToPath, docIdToSlug } from './url';

export interface NavItem {
  title: string;
  path: string;
  badge?: string;
  order: number;
}

export interface NavSubgroup {
  id: string;
  label: string;
  href?: string;
  items: NavItem[];
  count: number;
}

export interface NavGroup {
  id: string;
  label: string;
  href?: string;
  items: NavItem[];
  subgroups?: NavSubgroup[];
  totalCount: number;
}

export interface PageNeighbor {
  title: string;
  path: string;
}

const SECTION_ORDER: Array<{ id: string; label: string }> = [
  { id: 'get-started', label: 'Get Started' },
  { id: 'guides', label: 'Guides' },
  { id: 'core', label: 'Core' },
  { id: 'components', label: 'Components' },
  { id: 'compatibility', label: 'Compatibility' },
  { id: 'agents', label: 'Agents' },
];

const COMPONENT_CATEGORY_ORDER = [
  'Inputs & Forms',
  'Selection & Pickers',
  'Overlays & Popups',
  'Navigation & Menus',
  'Disclosure & Layout',
  'Feedback, Media & Data',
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
  const componentCategories = new Map<string, NavItem[]>();
  const coreBehaviorItems: NavItem[] = [];
  const coreUtilityItems: NavItem[] = [];

  for (const entry of entries) {
    const slug = docIdToSlug(entry.id);
    const path = docIdToPath(entry.id);
    const section = inferSection(entry);

    if (
      slug === 'components' ||
      slug === 'core' ||
      slug === 'core/behaviors' ||
      slug === 'core/utilities' ||
      slug === 'core/recipes' ||
      slug === 'guides' ||
      slug === 'agents'
    ) {
      indexHrefs.set(section, path);
    }

    const item: NavItem = {
      title: entry.data.title,
      path,
      badge: entry.data.badge,
      order: entry.data.order ?? (slug === section || slug === '' ? 0 : 100),
    };

    if (section === 'core/behaviors') {
      coreBehaviorItems.push(
        slug === 'core/behaviors' ? { ...item, title: 'Overview', order: 0 } : item,
      );
      continue;
    }

    if (section === 'core/utilities') {
      coreUtilityItems.push(
        slug === 'core/utilities' ? { ...item, title: 'Overview', order: 0 } : item,
      );
      continue;
    }

    if (section === 'core/recipes') {
      const coreList = buckets.get('core') ?? [];
      coreList.push({ ...item, order: 10 });
      buckets.set('core', coreList);
      continue;
    }

    if (section === 'components' && slug !== 'components') {
      const cat = entry.data.category || 'Other';
      const list = componentCategories.get(cat) ?? [];
      list.push(item);
      componentCategories.set(cat, list);
      continue;
    }

    const list = buckets.get(section) ?? [];
    if (slug === 'core' || slug === 'components') {
      list.push({ ...item, title: 'Overview', order: 0 });
    } else {
      list.push(item);
    }
    buckets.set(section, list);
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

  const coreSubgroups: NavSubgroup[] = [];
  if (coreBehaviorItems.length > 0) {
    const sorted = sortNavItems(coreBehaviorItems);
    const leafCount = sorted.filter((i) => i.path !== '/docs/core/behaviors').length;
    coreSubgroups.push({
      id: 'core/behaviors',
      label: 'Behaviors',
      href: indexHrefs.get('core/behaviors'),
      items: sorted,
      count: leafCount || sorted.length,
    });
  }
  if (coreUtilityItems.length > 0) {
    const sorted = sortNavItems(coreUtilityItems);
    const leafCount = sorted.filter((i) => i.path !== '/docs/core/utilities').length;
    coreSubgroups.push({
      id: 'core/utilities',
      label: 'Utilities',
      href: indexHrefs.get('core/utilities'),
      items: sorted,
      count: leafCount || sorted.length,
    });
  }

  const componentSubgroups: NavSubgroup[] = [];
  const orderedCats = [
    ...COMPONENT_CATEGORY_ORDER,
    ...[...componentCategories.keys()]
      .filter((c) => !COMPONENT_CATEGORY_ORDER.includes(c))
      .sort(),
  ];
  for (const cat of orderedCats) {
    const raw = componentCategories.get(cat);
    if (!raw || raw.length === 0) continue;
    const sorted = sortNavItems(raw);
    componentSubgroups.push({
      id: `components/${cat.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      label: cat,
      items: sorted,
      count: sorted.length,
    });
  }

  const groups: NavGroup[] = [];
  for (const def of SECTION_ORDER) {
    const rawItems = buckets.get(def.id) ?? [];
    const subgroups =
      def.id === 'core'
        ? coreSubgroups
        : def.id === 'components'
          ? componentSubgroups
          : undefined;
    if (rawItems.length === 0 && (!subgroups || subgroups.length === 0)) continue;

    const sortedItems = sortNavItems(rawItems);
    const totalCount =
      def.id === 'components'
        ? componentSubgroups.reduce((sum, s) => sum + s.count, 0)
        : def.id === 'core'
          ? coreSubgroups.reduce((sum, s) => sum + s.count, 0) +
            sortedItems.filter((i) => i.path !== '/docs/core').length
          : sortedItems.length;

    groups.push({
      id: def.id,
      label: def.label,
      href: indexHrefs.get(def.id),
      items: sortedItems,
      subgroups: subgroups && subgroups.length > 0 ? subgroups : undefined,
      totalCount,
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
    if (group.subgroups) {
      for (const subgroup of group.subgroups) {
        for (const item of subgroup.items) {
          flat.push({ title: item.title, path: item.path });
        }
      }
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
