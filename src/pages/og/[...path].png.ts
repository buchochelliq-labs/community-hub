/** Share cards: /og/<section>/<post>.png for each post, /og/hub.png for every other page. */
import type { APIRoute, GetStaticPaths } from "astro";
import { getEntries } from "astro:content";
import { allPosts, formatDate, postKey } from "../../lib/posts";
import { shareCard, type Card } from "../../lib/share-card";
import { sections, site } from "../../site.config";

export const getStaticPaths = (async () => {
  const hub: Card = {
    title: "Come together. Make ideas happen.",
    description: site.tagline,
    footer: "Made in the open, together",
  };
  const posts = await Promise.all(
    (await allPosts()).map(async (post) => {
      const authors = await getEntries(post.data.authors);
      const card: Card = {
        label: sections[post.section].singular,
        title: post.data.title,
        description: post.data.description,
        footer: [authors.map((a) => a.data.name).join(", "), formatDate(post.data.date)].filter(Boolean).join(" · "),
      };
      return { params: { path: postKey(post) }, props: { card } };
    }),
  );
  return [{ params: { path: "hub" }, props: { card: hub } }, ...posts];
}) satisfies GetStaticPaths;

export const GET: APIRoute<{ card: Card }> = async ({ props }) =>
  new Response(new Uint8Array(await shareCard(props.card)), { headers: { "content-type": "image/png" } });
