import rss from "@astrojs/rss";
import type { APIContext } from "astro";
import { site, sections, sectionKeys, type SectionKey } from "../../site.config";
import { postsIn, postUrl } from "../../lib/posts";

export function getStaticPaths() {
  return sectionKeys.map((section) => ({ params: { section } }));
}

export async function GET(context: APIContext) {
  const section = context.params.section as SectionKey;
  const posts = await postsIn(section);
  return rss({
    title: `${sections[section].title} · ${site.name}`,
    description: sections[section].description,
    site: context.site!,
    items: posts.map((p) => ({ title: p.data.title, description: p.data.description, pubDate: p.data.date, link: postUrl(p), categories: p.data.tags })),
  });
}
