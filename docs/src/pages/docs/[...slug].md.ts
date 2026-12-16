import type { APIRoute } from 'astro';
import { getCollection, type CollectionEntry } from 'astro:content';
import {
  renderCompatibilityMarkdown,
  renderEntryToMarkdown,
} from '../../lib/markdown';
import { docIdToSlug } from '../../lib/url';

type StaticProps =
  | { kind: 'doc'; entry: CollectionEntry<'docs'> }
  | { kind: 'compatibility' };

export async function getStaticPaths() {
  const entries = await getCollection('docs');
  const seen = new Set<string>();
  const paths: Array<{ params: { slug: string }; props: StaticProps }> = [];

  for (const entry of entries) {
    const slug = docIdToSlug(entry.id);
    const paramSlug = slug || 'index';
    if (seen.has(paramSlug)) continue;
    seen.add(paramSlug);
    paths.push({
      params: { slug: paramSlug },
      props: { kind: 'doc', entry },
    });
  }

  if (!seen.has('compatibility')) {
    paths.push({
      params: { slug: 'compatibility' },
      props: { kind: 'compatibility' },
    });
  }

  return paths;
}

export const GET: APIRoute = ({ props }) => {
  const typed = props as StaticProps;
  const markdown =
    typed.kind === 'compatibility'
      ? renderCompatibilityMarkdown()
      : renderEntryToMarkdown(typed.entry);

  return new Response(markdown, {
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
    },
  });
};
