import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const docs = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/docs' }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    section: z.enum(['get-started', 'guides', 'components', 'core', 'compatibility', 'agents']).optional(),
    category: z.string().optional(),
    module: z.string().optional(),
    component: z.string().optional(),
    order: z.number().optional(),
    badge: z.string().optional(),
    upstreamUrl: z.string().optional(),
  }),
});

export const collections = { docs };
