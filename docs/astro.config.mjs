import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import tailwindcss from '@tailwindcss/vite';

const contractGrammar = JSON.parse(
  readFileSync(new URL('./src/grammars/exact-contract.tmLanguage.json', import.meta.url), 'utf8'),
);

export default defineConfig({
  output: 'static',
  site: process.env.DOCS_SITE_URL || 'https://k3th3r.github.io',
  base: process.env.DOCS_BASE_PATH || '/',
  trailingSlash: 'never',
  integrations: [mdx()],
  vite: {
    plugins: [tailwindcss()],
  },
  markdown: {
    shikiConfig: {
      themes: {
        light: 'github-light-default',
        dark: 'github-dark-default',
      },
      defaultColor: false,
      langs: [
        {
          ...contractGrammar,
          name: 'contract',
          aliases: ['exact-contract', 'exact'],
        },
      ],
    },
  },
});
