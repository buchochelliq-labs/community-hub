import rss from "@astrojs/rss";
import type { APIContext } from "astro";
import { site, sections } from "../site.config";
import { allPosts, postUrl } from "../lib/posts";

export async function GET(context: APIContext) {
  const posts = await allPosts();
  return rss({
    title: site.name,
    description: site.tagline,
    site: context.site!,
    items: posts.map((p) => ({
      title: p.data.title,
      description: p.data.description,
      pubDate: p.data.date,
      link: postUrl(p),
      categories: [sections[p.section].title, ...p.data.tags],
    })),
  });
}
