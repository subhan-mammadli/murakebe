import { z } from 'zod';

/**
 * The spiritual catalogue is shipped in the repo and refreshed from GitHub;
 * users never author content. Every hadith must carry a source, and the client
 * escapes text instead of rendering HTML.
 */
export const SpiritualTypeSchema = z.enum(['dua', 'zikir', 'hadis']);
export type SpiritualType = z.infer<typeof SpiritualTypeSchema>;

export const SpiritualTextSchema = z.object({
  tr: z.string().min(1).max(8000),
  en: z.string().min(1).max(8000),
});

export const SpiritualSourceSchema = z.object({
  label: SpiritualTextSchema,
  url: z.string().url().optional(),
});

export const SpiritualItemSchema = z.object({
  id: z.string().regex(/^[a-z0-9][a-z0-9-]{1,63}$/),
  type: SpiritualTypeSchema,
  title: SpiritualTextSchema,
  arabic: z.string().max(4000).optional(),
  transliteration: SpiritualTextSchema.optional(),
  text: SpiritualTextSchema,
  source: SpiritualSourceSchema,
  tags: z.array(z.string().min(1).max(40)).max(20).default([]),
  repeat: z.number().int().min(1).max(1000).optional(),
});

export type SpiritualItem = z.infer<typeof SpiritualItemSchema>;

export const SpiritualCatalogSchema = z.object({
  version: z.number().int().min(1),
  updatedAt: z.string(),
  items: z.array(SpiritualItemSchema).max(1000),
});

export type SpiritualCatalog = z.infer<typeof SpiritualCatalogSchema>;
