import type { CollectionEntry } from 'astro:content';
import {
  compatibilityData,
  formatApiModuleMarkdown,
  getGapsFor,
  getMeta,
} from './data';
import { docIdToPath } from './url';

/**
 * Clean MDX body into plain agent-readable Markdown while keeping code fences intact.
 * Also expands self-closing shared MDX tags (`<ApiReference />`, `<ParityGaps />`, etc.)
 * into clean text or removes import boilerplate.
 */
export function renderEntryToMarkdown(entry: CollectionEntry<'docs'>): string {
  const meta = getMeta();
  const lines: string[] = [];

  lines.push(`# ${entry.data.title}`);
  lines.push('');
  if (entry.data.description) {
    lines.push(entry.data.description);
    lines.push('');
  }

  const metaBits: string[] = [];
  metaBits.push(`Path: ${docIdToPath(entry.id)}`);
  if (entry.data.module) {
    metaBits.push(`Module: ${meta.packageName}/${entry.data.module}`);
  }
  if (entry.data.upstreamUrl) {
    metaBits.push(`Upstream: ${entry.data.upstreamUrl}`);
  }
  lines.push(`> ${metaBits.join(' · ')}`);
  lines.push('');

  const rawBody = entry.body ?? '';
  const bodyLines = rawBody.split('\n');
  const cleaned: string[] = [];
  let inFence = false;
  let hasApiRefTag = false;
  let inSpecList = false;
  let specBuf: string[] = [];

  const flushSpecList = () => {
    const joined = specBuf.join('\n');
    const itemRegex =
      /\{\s*key:\s*(['"`])((?:\\.|(?!\1).)*)\1\s*,\s*description:\s*(['"`])((?:\\.|(?!\3).)*)\3\s*,?\s*\}/g;
    let matched = 0;
    let m: RegExpExecArray | null;
    while ((m = itemRegex.exec(joined)) !== null) {
      matched += 1;
      const k = m[2].replace(/\\"/g, '"').replace(/\\'/g, "'");
      const d = m[4].replace(/\\"/g, '"').replace(/\\'/g, "'");
      cleaned.push(`- **\`${k}\`**: ${d}`);
    }
    if (matched === 0) {
      const arrayMatch = /items=\{\[([\s\S]*?)\]\}/.exec(joined);
      if (arrayMatch) {
        const strRegex = /(['"`])((?:\\.|(?!\1).)*)\1/g;
        while ((m = strRegex.exec(arrayMatch[1])) !== null) {
          const text = m[2].replace(/\\"/g, '"').replace(/\\'/g, "'");
          cleaned.push(`- ${text}`);
        }
      }
    }
    specBuf = [];
    inSpecList = false;
  };

  for (const rawLine of bodyLines) {
    const trimmed = rawLine.trim();
    if (trimmed.startsWith('```')) {
      inFence = !inFence;
      cleaned.push(rawLine);
      continue;
    }
    if (inFence) {
      cleaned.push(rawLine);
      continue;
    }
    if (inSpecList) {
      specBuf.push(rawLine);
      if (trimmed.includes('/>')) {
        flushSpecList();
      }
      continue;
    }
    if (trimmed.startsWith('<SpecList')) {
      specBuf = [rawLine];
      if (trimmed.includes('/>')) {
        flushSpecList();
      } else {
        inSpecList = true;
      }
      continue;
    }
    // Strip ESM import/export lines in MDX
    if (/^(import|export)\s+/.test(trimmed)) {
      continue;
    }
    // Expand self-closing <ApiReference ... /> inline if encountered
    const apiMatch = /<ApiReference\b[^>]*module=["']([^"']+)["'][^>]*\/>/.exec(
      trimmed,
    );
    if (apiMatch) {
      hasApiRefTag = true;
      let apiMd = formatApiModuleMarkdown(apiMatch[1]);
      if (apiMd) {
        // Avoid duplicate "## API Reference" heading if one immediately precedes the tag
        const prevNonEmpty = [...cleaned]
          .reverse()
          .find((l) => l.trim().length > 0);
        if (prevNonEmpty && /^##\s+API Reference\b/i.test(prevNonEmpty.trim())) {
          apiMd = apiMd.replace(/^##\s+API Reference[^\n]*\n+/, '');
        }
        cleaned.push(apiMd);
      }
      continue;
    }
    // Expand <ParityGaps ... /> inline
    const gapsMatch =
      /<ParityGaps\b[^>]*(?:module|name)=["']([^"']+)["'][^>]*\/>/.exec(
        trimmed,
      );
    if (gapsMatch) {
      const { label, items } = getGapsFor({
        module: gapsMatch[1],
        name: gapsMatch[1],
      });
      if (items.length === 0) {
        cleaned.push(
          'Full Contract parity on supported inputs — no documented platform gaps.',
        );
      } else {
        cleaned.push(`Not implemented in ${label}:`);
        cleaned.push('');
        for (const item of items) cleaned.push(`- ${item}`);
      }
      continue;
    }
    // Strip other self-closing custom JSX tags cleanly
    if (
      /^<(VerifiedTests|InstallCommand|Card|Cards|Callout)\b[^>]*\/>$/.test(
        trimmed,
      )
    ) {
      continue;
    }
    // Strip opening/closing wrapper tags like <Callout>, </Callout>, <Cards>, </Cards>
    if (/^<\/?(Callout|Cards|Card)\b[^>]*>$/.test(trimmed)) {
      continue;
    }
    cleaned.push(rawLine);
  }

  lines.push(cleaned.join('\n').replace(/\n{3,}/g, '\n\n').trim());
  lines.push('');

  // Append auto-generated API signature summary when frontmatter specifies `module`
  // and it wasn't already expanded inline
  if (entry.data.module && !hasApiRefTag) {
    const apiMd = formatApiModuleMarkdown(entry.data.module);
    if (apiMd) {
      lines.push('');
      lines.push(apiMd.trim());
      lines.push('');
    }
  }

  return `${lines.join('\n').replace(/\n{3,}/g, '\n\n').trim()}\n`;
}

export function renderCompatibilityMarkdown(): string {
  const meta = getMeta();
  const totals = compatibilityData.totals;
  const lines: string[] = [
    `# Compatibility & Parity Matrix (${meta.packageName} v${meta.version})`,
    '',
    `Upstream baseline: Vercel UI SDK ${meta.upstreamVersion} (${meta.upstreamCommit.slice(0, 7)})`,
    `Exact commit: ${meta.exactCommit.slice(0, 7)}`,
    '',
    `- **Components:** ${totals.components.total} (${totals.components.contract} Contract)`,
    `- **Named Helpers:** ${totals.helpers.total} (${totals.helpers.contract} Contract, ${totals.helpers.recipe} Recipe, ${totals.helpers.gap} Gap)`,
    `- **Core Entries:** ${totals.entries.total} (${totals.entries.contract} Contract, ${totals.entries.recipe} Recipe, ${totals.entries.gap} Gap, ${totals.entries.inapplicable} Inapplicable)`,
    `- **Verified Web Tests:** ${totals.uniqueVerifiedTests}`,
    `- **Upstream Cases Tracked:** ${totals.upstreamCases}`,
    '',
    '## Components',
    '',
    '| Component | Status | Implementation | Verified Tests | Covered | Partial | Gap | Inapplicable |',
    '| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |',
  ];

  for (const row of Object.values(compatibilityData.components).sort((a, b) =>
    a.slug.localeCompare(b.slug),
  )) {
    lines.push(
      `| \`${row.slug}\` | ${row.status} | ${row.implementation ?? '—'} | ${row.tests.length} | ${row.counts.covered} | ${row.counts.partial} | ${row.counts.gap} | ${row.counts.inapplicable} |`,
    );
  }

  lines.push('');
  lines.push('## Core Helpers');
  lines.push('');
  lines.push('| Helper | Status | Target | Verified Tests |');
  lines.push('| --- | --- | --- | ---: |');
  for (const row of Object.values(compatibilityData.helpers).sort((a, b) =>
    a.name.localeCompare(b.name),
  )) {
    const target = row.implementation ?? row.recipe ?? row.gap ?? '—';
    lines.push(`| \`${row.name}\` | ${row.status} | ${target} | ${row.tests.length} |`);
  }

  lines.push('');
  lines.push('## Core Entry Points');
  lines.push('');
  lines.push('| Entry | Status | Target | Verified Tests |');
  lines.push('| --- | --- | --- | ---: |');
  for (const row of Object.values(compatibilityData.entries).sort((a, b) =>
    a.path.localeCompare(b.path),
  )) {
    const target =
      row.implementation ?? row.recipe ?? row.gap ?? row.inapplicable ?? '—';
    lines.push(`| \`${row.path}\` | ${row.status} | ${target} | ${row.tests.length} |`);
  }

  return `${lines.join('\n')}\n`;
}
