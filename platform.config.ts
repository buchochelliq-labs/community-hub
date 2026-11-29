import type { PlatformConfig } from "./lib/platform";

/**
 * Where this hub runs. Change `hosting`, run `npm run platform`, commit the
 * files it writes, and deploy on the new host with the same environment
 * variables (.env.example). Nothing else in the app depends on the host:
 * the database is any Postgres (DATABASE_URL), sign-in is Supabase Auth, and
 * scheduled work runs from the catalog repo's GitHub Actions.
 *
 *   netlify  Netlify's Next.js runtime (free plan deploys organization repos)
 *   vercel   Vercel (organization repos need the Pro plan)
 *   node     a Docker image running `next start`: Render, Fly.io, Railway,
 *            Coolify, a VPS, Kubernetes...
 *
 * See docs/HOSTING.md.
 */
export const platform: PlatformConfig = {
  hosting: "netlify",
  nodeVersion: "22",
};
