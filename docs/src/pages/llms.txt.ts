import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { getMeta } from '../lib/data';
import { inferSection } from '../lib/navigation';
import { docIdToPath, docPathToMarkdownPath, withBase } from '../lib/url';

export const GET: APIRoute = async ({ site }) => {
  const meta = getMeta();
  const entries = await getCollection('docs');
  const origin = (site?.toString() || 'https://k3th3r.github.io').replace(
    /\/+$/,
    '',
  );
  const abs = (p: string) => `${origin}${withBase(p)}`;

  const bySection = new Map<string, typeof entries>();
  for (const entry of entries) {
    const sec = inferSection(entry);
    const list = bySection.get(sec) ?? [];
    list.push(entry);
    bySection.set(sec, list);
  }

  for (const list of bySection.values()) {
    list.sort((a, b) => {
      const oa = a.data.order ?? 100;
      const ob = b.data.order ?? 100;
      if (oa !== ob) return oa - ob;
      return a.data.title.localeCompare(b.data.title);
    });
  }

  const lines: string[] = [
    `# Exact UI SDK (${meta.packageName})`,
    '',
    `> ${meta.description}`,
    '',
    `- Package: \`${meta.packageName}\` v${meta.version}`,
    `- Upstream Baseline: Vercel UI SDK ${meta.upstreamVersion} (${meta.upstreamCommit.slice(0, 7)})`,
    `- Exact Commit: ${meta.exactCommit.slice(0, 7)}`,
    `- Stats: ${meta.stats.componentModules} component modules, ${meta.stats.coreModules} core modules, ${meta.stats.verifiedTests} verified web tests, ${meta.stats.upstreamCases} upstream cases tracked`,
    `- Repository: ${meta.repositoryUrl}`,
    '',
    '## Install',
    '',
    '```bash',
    `npm install ${meta.packageName}`,
    '```',
    '',
    '## Contract Import Rules',
    '',
    `- Root barrel: \`use Button, Dialog, Field from "${meta.packageName}"\``,
    `- Per-module subpath: \`use Accordion, AccordionItem, AccordionState from "${meta.packageName}/accordion"\``,
    '- State is caller-controlled by default (pass explicit state props, unique `id` values, and `on...` actions); `Uncontrolled*` companions are exported for widgets like Calendar, DatePicker, DateInput, Pagination, and TokenInput.',
    '- Edge contrast rule: edge every typed-into or toggled control (inputs, textareas, OTP slots, dropzones, drawn checkboxes) in `-exact-system-gray` (keeps ≥3:1 contrast in both schemes). Reserve `-exact-separator` hairlines for dividers and panel/popup frames.',
    '- Every documentation page is available as raw Markdown by appending `.md` to its URL.',
    '',
    '## Section Bundles (Concatenated Markdown)',
    '',
    `- [Components bundle](${abs('/docs/components/llms.txt')}): All ${meta.stats.componentModules} component modules + Contract API tables`,
    `- [Core bundle](${abs('/docs/core/llms.txt')}): Core behaviors, state machines, and native recipes`,
    `- [Guides bundle](${abs('/docs/guides/llms.txt')}): Guides and platform architecture`,
    `- [Agents bundle](${abs('/docs/agents/llms.txt')}): Coding agent workflows and rules`,
    `- [Compatibility matrix (Markdown)](${abs('/docs/compatibility.md')}): Full parity table against UI SDK ${meta.upstreamVersion}`,
    '',
    '## Documentation Pages',
    '',
  ];

  const sectionOrder = [
    'get-started',
    'guides',
    'core',
    'core/behaviors',
    'core/utilities',
    'core/recipes',
    'components',
    'compatibility',
    'agents',
  ];

  for (const sec of sectionOrder) {
    const list = bySection.get(sec);
    if (!list || list.length === 0) continue;
    lines.push(`### ${sec}`);
    lines.push('');
    for (const entry of list) {
      const path = docIdToPath(entry.id);
      const mdPath = docPathToMarkdownPath(path);
      lines.push(
        `- [${entry.data.title}](${abs(mdPath)}): ${entry.data.description}`,
      );
    }
    lines.push('');
  }

  return new Response(`${lines.join('\n').trim()}\n`, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
    },
  });
};
