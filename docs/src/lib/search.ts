export interface SearchHeading {
  id: string;
  content: string;
}

export interface SearchTextChunk {
  heading?: string;
  content: string;
}

export interface SearchPage {
  url: string;
  title: string;
  description?: string;
  section?: string;
  category?: string;
  headings: SearchHeading[];
  contents: SearchTextChunk[];
}

export interface SearchEntry {
  type: 'page' | 'heading' | 'text';
  content: string;
  url: string;
  section?: string;
  lower: string;
}

export interface SearchResult {
  id: string;
  type: 'page' | 'heading' | 'text';
  content: string;
  url: string;
  section?: string;
}

const WEIGHTS = { page: 30, heading: 20, text: 10 } as const;

function uniqueHeadings(page: SearchPage): SearchHeading[] {
  const seen = new Set([page.title]);
  return page.headings.filter(
    (heading) => !seen.has(heading.content) && (seen.add(heading.content), true),
  );
}

export function createSearchIndex(pages: SearchPage[]): SearchEntry[][] {
  return pages.map((page) =>
    [
      {
        type: 'page' as const,
        content: page.title,
        url: page.url,
        section: page.section,
      },
      ...uniqueHeadings(page).map((heading) => ({
        type: 'heading' as const,
        content: heading.content,
        url: `${page.url}#${heading.id}`,
        section: page.section,
      })),
      ...page.contents.map((item) => ({
        type: 'text' as const,
        content: item.content,
        url: item.heading ? `${page.url}#${item.heading}` : page.url,
        section: page.section,
      })),
    ].map((entry) => ({ ...entry, lower: entry.content.toLowerCase() })),
  );
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function searchIndex(
  index: SearchEntry[][],
  query: string,
  limit = 40,
): SearchResult[] {
  const terms = [
    ...new Set(
      query
        .toLowerCase()
        .split(/\s+/)
        .filter(Boolean),
    ),
  ];
  if (terms.length === 0) return [];

  const phrase = terms.join(' ');
  const wordStart = new RegExp(`(^|[^a-z0-9])${escapeRegExp(terms[0])}`);
  const highlight = new RegExp(
    `(${terms.map(escapeRegExp).join('|')})`,
    'gi',
  );

  const score = (entry: SearchEntry): number => {
    const bonus =
      entry.lower === phrase
        ? 8
        : entry.lower.startsWith(terms[0])
          ? 5
          : wordStart.test(entry.lower)
            ? 2
            : 0;
    return WEIGHTS[entry.type] + bonus;
  };

  const ranked = index
    .map((entries) => {
      const hits = entries.filter((entry) =>
        terms.every((term) => entry.lower.includes(term)),
      );
      return {
        entries,
        hits,
        best: hits.length > 0 ? Math.max(...hits.map(score)) : 0,
      };
    })
    .filter((page) => page.hits.length > 0)
    .sort((a, b) => b.best - a.best);

  const results: SearchResult[] = [];
  for (const { entries, hits } of ranked) {
    const shown = [
      entries[0],
      ...hits.filter((hit) => hit.type !== 'page').slice(0, 5),
    ];
    for (const [position, entry] of shown.entries()) {
      if (results.length >= limit) return results;
      const safe = escapeHtml(entry.content);
      results.push({
        id: `${entries[0].url}:${position}`,
        type: entry.type,
        content: safe.replace(highlight, '<mark class="search-mark">$1</mark>'),
        url: entry.url,
        section: entry.section,
      });
    }
  }
  return results;
}

/**
 * Strip MDX imports, JSX tags, code fences, and Markdown syntax into clean searchable plain text chunks.
 */
export function extractSearchChunks(
  rawBody: string,
  description?: string,
): { headings: SearchHeading[]; contents: SearchTextChunk[] } {
  const headings: SearchHeading[] = [];
  const contents: SearchTextChunk[] = [];

  if (description) {
    contents.push({ content: description.trim() });
  }

  const lines = rawBody.split('\n');
  let inFence = false;
  let inJsxTag = false;
  let currentHeadingId: string | undefined;
  let paragraphBuf: string[] = [];

  const flushParagraph = () => {
    if (paragraphBuf.length === 0) return;
    const text = paragraphBuf
      .join(' ')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/[*_~]+/g, '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    paragraphBuf = [];
    if (text.length >= 12) {
      contents.push({
        heading: currentHeadingId,
        content: text.length > 220 ? `${text.slice(0, 217)}…` : text,
      });
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (line.startsWith('```')) {
      flushParagraph();
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    if (inJsxTag) {
      if (line.includes('/>') || line.endsWith('>')) {
        inJsxTag = false;
      }
      continue;
    }
    if (/^<[A-Z]/.test(line)) {
      flushParagraph();
      if (!line.includes('/>') && !line.endsWith('>')) {
        inJsxTag = true;
      }
      continue;
    }
    if (
      line.startsWith('import ') ||
      line.startsWith('export ') ||
      line === '' ||
      /^<\/[A-Z]/.test(line)
    ) {
      flushParagraph();
      continue;
    }
    const headingMatch = /^(#{2,3})\s+(.+)$/.exec(line);
    if (headingMatch) {
      flushParagraph();
      const title = headingMatch[2]
        .replace(/`([^`]+)`/g, '$1')
        .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
        .trim();
      const id = title
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, '')
        .trim()
        .replace(/\s+/g, '-');
      currentHeadingId = id;
      headings.push({ id, content: title });
      continue;
    }
    paragraphBuf.push(line.replace(/^[-*+]\s+/, ''));
  }
  flushParagraph();

  return { headings, contents: contents.slice(0, 12) };
}
