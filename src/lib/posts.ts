import { getCollection, type CollectionEntry } from "astro:content";
import { sectionKeys, type SectionKey } from "../site.config";

export type Post = CollectionEntry<SectionKey> & { section: SectionKey };

const visible = (p: { data: { draft: boolean } }) => import.meta.env.DEV || !p.data.draft;
const newestFirst = (a: Post, b: Post) => b.data.date.getTime() - a.data.date.getTime();

export async function postsIn(section: SectionKey): Promise<Post[]> {
  const entries = await getCollection(section, visible);
  return entries.map((e) => ({ ...e, section }) as Post).sort(newestFirst);
}

export async function allPosts(): Promise<Post[]> {
  const lists = await Promise.all(sectionKeys.map(postsIn));
  return lists.flat().sort(newestFirst);
}

export const postUrl = (p: Post) => `/${p.section}/${p.id}/`;
/** A post's id across sections, for saves and reading progress. */
export const postKey = (p: Post) => `${p.section}/${p.id}`;
export const tagUrl = (tag: string) => `/tags/${slug(tag)}/`;
export const slug = (s: string) => s.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export function readingMinutes(p: Post): number {
  const words = (p.body ?? "").split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 220));
}

export const formatDate = (d: Date, month: "long" | "short" = "long") =>
  d.toLocaleDateString("en-GB", { year: "numeric", month, day: "numeric", timeZone: "UTC" });
