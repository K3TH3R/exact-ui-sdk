import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { getMeta } from '../lib/data';
import { renderEntryToMarkdown } from '../lib/markdown';
import { docIdToSlug } from '../lib/url';

export const GET: APIRoute = async () => {
  const entries = await getCollection('docs');
  const indexEntry = entries.find((entry) => docIdToSlug(entry.id) === '');

  if (indexEntry) {
    return new Response(renderEntryToMarkdown(indexEntry), {
      headers: {
        'Content-Type': 'text/markdown; charset=utf-8',
      },
    });
  }

  const meta = getMeta();
  return new Response(
    `# Exact UI SDK Documentation\n\n${meta.description}\n`,
    {
      headers: {
        'Content-Type': 'text/markdown; charset=utf-8',
      },
    },
  );
};
