import apiRaw from '../data/generated/api.json';
import compatibilityRaw from '../data/generated/compatibility.json';
import gapsRaw from '../data/generated/gaps.json';
import metaRaw from '../data/generated/meta.json';
import previewsRaw from '../data/generated/previews.json';

export interface PreviewEntry {
  slug: string;
  built: boolean;
  height: number;
  source: string;
}

export interface ApiProp {
  name: string;
  optional: boolean;
  type: string;
  defaultValue?: string;
}

export interface ApiComponent {
  name: string;
  hasSlot: boolean;
  props: ApiProp[];
}

export interface ApiShapeField {
  name: string;
  optional: boolean;
  type: string;
}

export interface ApiShape {
  name: string;
  fields: ApiShapeField[];
}

export interface ApiFunction {
  name: string;
  params: string;
  returnType: string;
}

export interface ApiModule {
  slug: string;
  file: string;
  importPath: string;
  kind: 'component' | 'core' | string;
  exports: string[];
  components: ApiComponent[];
  shapes: ApiShape[];
  functions: ApiFunction[];
  roles: string[];
  ariaAttrs: string[];
  lineCount: number;
}

export interface CompatCounts {
  total: number;
  covered: number;
  partial: number;
  gap: number;
  inapplicable: number;
  unrelated: number;
}

export interface VerifiedTestRef {
  name: string;
  file: string;
}

export type CompatStatus = 'contract' | 'recipe' | 'gap' | 'inapplicable' | string;

export interface CompatComponentEntry {
  slug: string;
  implementation: string | null;
  recipe: string | null;
  gap: string | null;
  inapplicable: string | null;
  status: CompatStatus;
  upstreamUrl?: string;
  counts: CompatCounts;
  tests: VerifiedTestRef[];
}

export interface CompatHelperEntry {
  name: string;
  implementation: string | null;
  recipe: string | null;
  gap: string | null;
  inapplicable: string | null;
  status: CompatStatus;
  upstreamUrl?: string;
  counts: CompatCounts;
  tests: VerifiedTestRef[];
}

export interface CompatEntryPoint {
  path: string;
  implementation: string | null;
  recipe: string | null;
  gap: string | null;
  inapplicable: string | null;
  status: CompatStatus;
  upstreamUrl?: string;
  counts: CompatCounts;
  tests: VerifiedTestRef[];
}

export interface CompatibilityData {
  components: Record<string, CompatComponentEntry>;
  helpers: Record<string, CompatHelperEntry>;
  entries: Record<string, CompatEntryPoint>;
  totals: {
    components: Record<string, number>;
    helpers: Record<string, number>;
    entries: Record<string, number>;
    uniqueVerifiedTests: number;
    upstreamCases: number;
  };
}

export interface GapsData {
  byName: Record<string, string[]>;
  bySlug: Record<string, string[]>;
}

export interface MetaData {
  packageName: string;
  version: string;
  description: string;
  repositoryUrl: string;
  upstreamVersion: string;
  upstreamCommit: string;
  exactCommit: string;
  stats: {
    componentModules: number;
    upstreamComponents: number;
    coreModules: number;
    totalModules: number;
    publicComponents: number;
    publicShapes: number;
    publicFunctions: number;
    verifiedTests: number;
    upstreamCases: number;
    upstreamHelpers: number;
    upstreamEntries: number;
  };
}

export const apiData = apiRaw as unknown as Record<string, ApiModule>;
export const compatibilityData = compatibilityRaw as unknown as CompatibilityData;
export const gapsData = gapsRaw as unknown as GapsData;
export const metaData = metaRaw as unknown as MetaData;
export const previewsData = previewsRaw as unknown as Record<string, PreviewEntry>;

export function getPreview(slug?: string): PreviewEntry | undefined {
  if (!slug) return undefined;
  return previewsData[slug];
}

export function getMeta(): MetaData {
  return metaData;
}

export function getApiModule(moduleSlug: string): ApiModule | undefined {
  if (!moduleSlug) return undefined;
  const cleaned = moduleSlug
    .replace(/^@k3th3r\/exact-ui-sdk\//, '')
    .replace(/\.contract$/, '')
    .trim();
  return apiData[cleaned] ?? apiData[cleaned.toLowerCase()];
}

export function getCompatRecord(opts: {
  component?: string;
  helper?: string;
  entry?: string;
}):
  | {
      kind: 'component' | 'helper' | 'entry';
      key: string;
      status: CompatStatus;
      implementation: string | null;
      recipe: string | null;
      gap: string | null;
      inapplicable: string | null;
      upstreamUrl?: string;
      counts: CompatCounts;
      tests: VerifiedTestRef[];
    }
  | undefined {
  if (opts.component) {
    const key = opts.component.trim();
    const rec =
      compatibilityData.components[key] ??
      compatibilityData.components[key.toLowerCase()];
    if (rec) return { kind: 'component', key: rec.slug, ...rec };
  }
  if (opts.helper) {
    const key = opts.helper.trim();
    const rec = compatibilityData.helpers[key];
    if (rec) return { kind: 'helper', key: rec.name, ...rec };
  }
  if (opts.entry) {
    const key = opts.entry.trim();
    const rec =
      compatibilityData.entries[key] ??
      compatibilityData.entries[key.startsWith('./') ? key : `./${key}`];
    if (rec) return { kind: 'entry', key: rec.path, ...rec };
  }
  return undefined;
}

export function getGapsFor(opts: { module?: string; name?: string }): {
  label: string;
  items: string[];
} {
  const seen = new Set<string>();
  const items: string[] = [];
  const labels: string[] = [];

  const pushItems = (label: string, list: string[] | undefined) => {
    if (!list || list.length === 0) return;
    labels.push(label);
    for (const item of list) {
      if (!seen.has(item)) {
        seen.add(item);
        items.push(item);
      }
    }
  };

  if (opts.name) {
    const nameKey = opts.name.trim();
    pushItems(nameKey, gapsData.byName[nameKey]);
    if (items.length === 0) {
      const slugKey = nameKey.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      pushItems(nameKey, gapsData.bySlug[slugKey]);
    }
  }

  if (opts.module) {
    const modKey = opts.module
      .replace(/^@k3th3r\/exact-ui-sdk\//, '')
      .replace(/\.contract$/, '')
      .trim();
    pushItems(modKey, gapsData.bySlug[modKey]);
    pushItems(modKey, gapsData.byName[modKey]);
  }

  return {
    label: labels[0] ?? opts.name ?? opts.module ?? 'module',
    items,
  };
}

/**
 * Format an API module's exported components, shapes, and functions as plain Markdown
 * (used by `/docs/[...slug].md` endpoints so coding agents get exact signatures).
 */
export function formatApiModuleMarkdown(moduleSlug: string): string {
  const mod = getApiModule(moduleSlug);
  if (!mod) return '';

  const lines: string[] = [];
  lines.push(`## API Reference (\`${mod.importPath}\`)`);
  lines.push('');
  if (mod.exports.length > 0) {
    lines.push('```contract');
    lines.push(`use ${mod.exports.join(', ')} from "${mod.importPath}"`);
    lines.push('```');
    lines.push('');
  }

  if (mod.components.length > 0) {
    lines.push('### Components');
    lines.push('');
    for (const comp of mod.components) {
      lines.push(`#### \`${comp.name}\`${comp.hasSlot ? ' (slot)' : ''}`);
      lines.push('');
      if (comp.props.length > 0) {
        lines.push('| Prop | Type | Required / Default |');
        lines.push('| --- | --- | --- |');
        for (const prop of comp.props) {
          const req = prop.defaultValue
            ? `\`${prop.defaultValue}\``
            : prop.optional
              ? 'Optional'
              : 'Required';
          lines.push(`| \`${prop.name}\` | \`${prop.type}\` | ${req} |`);
        }
        lines.push('');
      }
    }
  }

  if (mod.shapes.length > 0) {
    lines.push('### Shapes');
    lines.push('');
    for (const shape of mod.shapes) {
      lines.push(`#### \`${shape.name}\``);
      lines.push('');
      if (shape.fields.length > 0) {
        lines.push('| Field | Type |');
        lines.push('| --- | --- |');
        for (const field of shape.fields) {
          lines.push(
            `| \`${field.name}${field.optional ? '?' : ''}\` | \`${field.type}\` |`,
          );
        }
        lines.push('');
      }
    }
  }

  if (mod.functions.length > 0) {
    lines.push('### Functions');
    lines.push('');
    lines.push('| Function | Parameters | Returns |');
    lines.push('| --- | --- | --- |');
    for (const fn of mod.functions) {
      lines.push(
        `| \`${fn.name}\` | \`${fn.params || '—'}\` | \`${fn.returnType || 'void'}\` |`,
      );
    }
    lines.push('');
  }

  if (mod.roles.length > 0 || mod.ariaAttrs.length > 0) {
    lines.push('### Accessibility');
    lines.push('');
    if (mod.roles.length > 0) {
      lines.push(`- **Roles:** ${mod.roles.map((r) => `\`${r}\``).join(', ')}`);
    }
    if (mod.ariaAttrs.length > 0) {
      lines.push(
        `- **ARIA attributes:** ${mod.ariaAttrs.map((a) => `\`${a}\``).join(', ')}`,
      );
    }
    lines.push('');
  }

  return lines.join('\n');
}
