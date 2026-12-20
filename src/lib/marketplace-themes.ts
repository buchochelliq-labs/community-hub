/**
 * Community themes from the marketplace, fetched when the site is built.
 *
 * A theme is a marketplace listing of kind "hub-theme" in the "community-hub"
 * namespace whose release carries a
 * theme file (*.json, see theme-format.ts). For each listing we take the
 * newest version that isn't yanked, download its .json file, check it against
 * the SHA-256 the marketplace recorded, and check it is a valid theme. Any
 * that fail are left out, with a warning in the build log. With
 * MARKETPLACE_URL unset, or the marketplace unreachable, the list is empty
 * and the build carries on.
 */
import { createHash } from "node:crypto";
import { checkTheme, type ThemeFile } from "./theme-format";

export interface CommunityTheme {
  /** "namespace/slug" on the marketplace. */
  ref: string;
  url: string;
  version: string;
  downloads: number;
  /** Some text is below the AA contrast ratio. */
  lowContrast: boolean;
  theme: ThemeFile;
}

const TIMEOUT = 10_000;

async function get(url: string): Promise<Response> {
  const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT), headers: { accept: "application/json" } });
  if (!res.ok) throw new Error(`${res.status} from ${url}`);
  return res;
}

export async function loadCommunityThemes(base: string | undefined): Promise<CommunityTheme[]> {
  if (!base) return [];
  const root = base.replace(/\/$/, "");
  let list: { tools: { ref: string }[] };
  try {
    list = await (await get(`${root}/api/v1/tools?kind=hub-theme&ns=community-hub&per_page=100`)).json();
  } catch (e) {
    console.warn(`[themes] Couldn't reach the marketplace, so no community themes this build: ${(e as Error).message}`);
    return [];
  }
  const out = await Promise.all(
    (list.tools ?? []).map(async ({ ref }): Promise<CommunityTheme | null> => {
      try {
        const tool = await (await get(`${root}/api/v1/tools/${ref}`)).json();
        const v = (tool.versions ?? []).find((x: any) => !x.yanked && x.artifacts?.some((a: any) => /\.json$/i.test(a.name ?? a.url ?? "")));
        if (!v) throw new Error("no version with a .json theme file");
        const art = v.artifacts.find((a: any) => /\.json$/i.test(a.name ?? a.url ?? ""));
        if (!art.url || !/^[0-9a-f]{64}$/i.test(art.sha256)) throw new Error("the theme file has no address or checksum");
        const body = Buffer.from(await (await get(art.url)).arrayBuffer());
        if (body.length > 64 * 1024) throw new Error("the theme file is over 64 KB");
        const sum = createHash("sha256").update(body).digest("hex");
        if (sum !== art.sha256.toLowerCase()) throw new Error("the theme file doesn't match its checksum");
        const checked = checkTheme(JSON.parse(body.toString("utf8")));
        if (!checked.theme) throw new Error(checked.errors.join(" "));
        return {
          ref,
          url: `${root}/t/${ref}`,
          version: v.version ?? v.tag ?? "",
          downloads: tool.stats?.downloads ?? 0,
          lowContrast: checked.warnings.length > 0,
          theme: { ...checked.theme, author: checked.theme.author ?? ref.split("/")[0] },
        };
      } catch (e) {
        console.warn(`[themes] Left out ${ref}: ${(e as Error).message}`);
        return null;
      }
    }),
  );
  return out.filter((x): x is CommunityTheme => x !== null).sort((a, b) => b.downloads - a.downloads);
}
