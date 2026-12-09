import { defineCollection, reference } from "astro:content";
import { file, glob } from "astro/loaders";
import { z } from "astro/zod";

// One schema for every kind of post. A post's file name is its URL:
// src/content/blog/hello.md -> /blog/hello/
const post = z.object({
  title: z.string(),
  description: z.string(),
  date: z.coerce.date(),
  updated: z.coerce.date().optional(),
  // Defaults to the team. (A plain .default() would skip the reference lookup.)
  authors: z.preprocess((v) => v ?? ["team"], z.array(reference("authors"))),
  tags: z.array(z.string()).default([]),
  /** Drafts show in `npm run dev` only. */
  draft: z.boolean().default(false),
  /** Pinned posts sit at the top of the home page. */
  pinned: z.boolean().default(false),
  /** Diaries: the project the entry is about. */
  project: z.string().optional(),
});

const posts = (dir: string) =>
  defineCollection({ loader: glob({ pattern: "**/*.md", base: `./src/content/${dir}` }), schema: post });

export const collections = {
  announcements: posts("announcements"),
  articles: posts("articles"),
  blog: posts("blog"),
  diaries: posts("diaries"),
  authors: defineCollection({
    loader: file("src/content/authors.yaml"),
    schema: z.object({
      name: z.string(),
      github: z.string().optional(),
      bio: z.string().optional(),
    }),
  }),
};
