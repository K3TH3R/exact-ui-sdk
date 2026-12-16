import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { apiData, compatibilityData } from '../lib/data';
import { inferSection } from '../lib/navigation';
import { extractSearchChunks, type SearchPage } from '../lib/search';
import { docIdToPath, withBase } from '../lib/url';

export const GET: APIRoute = async () => {
  const entries = await getCollection('docs');
  const pages: SearchPage[] = [];

  for (const entry of entries) {
    const path = docIdToPath(entry.id);
    const { headings, contents } = extractSearchChunks(
      entry.body ?? '',
      entry.data.description,
    );

    // Enrich component/core module pages with exported symbol names for searchability
    if (entry.data.module && apiData[entry.data.module]) {
      const mod = apiData[entry.data.module];
      if (mod.exports.length > 0) {
        contents.push({
          content: `Exports: ${mod.exports.join(', ')}`,
        });
      }
    }

    pages.push({
      url: withBase(path),
      title: entry.data.title,
      description: entry.data.description,
      section: inferSection(entry),
      category: entry.data.category,
      headings,
      contents,
    });
  }

  // Add the interactive Compatibility Matrix + indexed helpers/entries so users can jump straight to them
  const helperNames = Object.keys(compatibilityData.helpers);
  const entryPaths = Object.keys(compatibilityData.entries);

  pages.push({
    url: withBase('/docs/compatibility'),
    title: 'Compatibility & Parity Matrix',
    description:
      'Interactive parity dashboard comparing @k3th3r/exact-ui-sdk against Vercel UI SDK across components, core helpers, and entry points.',
    section: 'compatibility',
    headings: [
      { id: 'summary', content: 'Parity Summary' },
      { id: 'matrix', content: 'Interactive Matrix' },
    ],
    contents: [
      {
        heading: 'summary',
        content:
          'Compatibility parity matrix for components, core helpers, recipes, gaps, and verified web tests.',
      },
      ...helperNames.slice(0, 60).map((name) => {
        const h = compatibilityData.helpers[name];
        return {
          heading: 'matrix',
          content: `${name} (${h.status}${h.implementation ? `, ${h.implementation}` : h.recipe ? `, recipe ${h.recipe}` : ''})`,
        };
      }),
      ...entryPaths.map((entryPath) => {
        const e = compatibilityData.entries[entryPath];
        return {
          heading: 'matrix',
          content: `Entry ${entryPath} (${e.status})`,
        };
      }),
    ],
  });

  return new Response(JSON.stringify(pages), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
    },
  });
};
