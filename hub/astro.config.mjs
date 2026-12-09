// @ts-check
import { defineConfig } from "astro/config";
import sitemap from "@astrojs/sitemap";

// The site's public address, for canonical links, RSS and the sitemap.
// Set SITE_URL in Cloudflare's build settings (and for a custom domain).
const site = (process.env.SITE_URL ?? "http://localhost:4321").replace(/\/$/, "");

export default defineConfig({
  site,
  // Plain static files: Cloudflare serves them from dist/ with no server code.
  output: "static",
  trailingSlash: "ignore",
  integrations: [sitemap()],
  markdown: {
    shikiConfig: { themes: { light: "github-light", dark: "github-dark" } },
  },
});
