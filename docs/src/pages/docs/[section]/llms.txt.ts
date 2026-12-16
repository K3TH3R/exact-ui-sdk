import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { getMeta } from '../../../lib/data';
import { renderEntryToMarkdown } from '../../../lib/markdown';
import { docIdToSlug } from '../../../lib/url';

const SECTIONS = ['components', 'core', 'guides', 'agents'] as const;
type SectionParam = (typeof SECTIONS)[number];

export function getStaticPaths() {
  return SECTIONS.map((section) => ({
    params: { section },
  }));
}

export const GET: APIRoute = async ({ params }) => {
  const section = params.section as SectionParam;
  const meta = getMeta();
  const entries = await getCollection('docs');

  const matching = entries
    .filter((entry) => {
      const slug = docIdToSlug(entry.id);
      if (section === 'core') {
        return (
          slug === 'core' ||
          slug.startsWith('core/') ||
          entry.data.section === 'core'
        );
      }
      return (
        slug === section ||
        slug.startsWith(`${section}/`) ||
        entry.data.section === section
      );
    })
    .sort((a, b) => {
      const oa = a.data.order ?? 100;
      const ob = b.data.order ?? 100;
      if (oa !== ob) return oa - ob;
      return a.data.title.localeCompare(b.data.title);
    });

  const header = [
    `# Exact UI SDK · ${section} (${meta.packageName} v${meta.version})`,
    '',
    `> Concatenated Markdown reference for section \`${section}\` (${matching.length} pages).`,
    '',
    '---',
    '',
  ].join('\n');

  const body = matching.map((entry) => renderEntryToMarkdown(entry)).join('\n---\n\n');

  return new Response(`${header}${body}`, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
    },
  });
};
