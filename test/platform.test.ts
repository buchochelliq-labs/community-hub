import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { platform } from "@/platform.config";
import { GENERATED, HOST_DEFS, siteUrl, type Hosting, type PlatformConfig } from "@/lib/platform";
import { planPlatformFiles } from "@/lib/platform-plan";

const ROOT = join(__dirname, "..");
const repo = (p: string) => (existsSync(join(ROOT, p)) ? readFileSync(join(ROOT, p), "utf8") : undefined);

/** Applies a plan to an in-memory copy of the files, as `npm run platform` would on disk. */
function apply(files: Map<string, string>, config: PlatformConfig) {
  const plan = planPlatformFiles(config, (p) => files.get(p));
  for (const [p, t] of plan.write) files.set(p, t);
  for (const p of plan.remove) files.delete(p);
  return plan;
}

describe("hosting configuration", () => {
  it("the committed hosting files are exactly what platform.config.ts asks for", () => {
    const plan = planPlatformFiles(platform, repo);
    expect({ write: [...plan.write.keys()], remove: plan.remove, refused: plan.refused }).toEqual({ write: [], remove: [], refused: [] });
  });

  it("switches between every pair of hosts, leaving only the new host's files", () => {
    const hosts = Object.keys(HOST_DEFS) as Hosting[];
    for (const from of hosts) for (const to of hosts) {
      const files = new Map<string, string>([["package.json", "{}"]]);
      apply(files, { hosting: from, nodeVersion: "22" });
      const plan = apply(files, { hosting: to, nodeVersion: "22" });
      expect(plan.refused, `${from} -> ${to}`).toEqual([]);
      const expected = Object.keys(HOST_DEFS[to].files({ hosting: to, nodeVersion: "22" }));
      expect([...files.keys()].sort(), `${from} -> ${to}`).toEqual(["package.json", ...expected].sort());
    }
  });

  it("never overwrites or deletes a hosting file a person wrote", () => {
    const files = new Map([["netlify.toml", "[build]\n  command = \"make\"\n"], ["vercel.json", "{}\n"]]);
    const plan = planPlatformFiles({ hosting: "netlify", nodeVersion: "22" }, (p) => files.get(p));
    expect(plan.refused).toEqual(["netlify.toml", "vercel.json"]);
    expect(plan.write.size + plan.remove.length).toBe(0);
  });

  it("marks every generated file, except ones with no room for a marker", () => {
    for (const h of Object.keys(HOST_DEFS) as Hosting[]) {
      for (const [p, text] of Object.entries(HOST_DEFS[h].files({ hosting: h, nodeVersion: "22" }))) {
        if (p === ".node-version") continue;
        expect(text, `${h}: ${p}`).toContain(GENERATED);
      }
    }
  });

  it("pins the Node version everywhere", () => {
    expect(HOST_DEFS.netlify.files({ hosting: "netlify", nodeVersion: "24" })["netlify.toml"]).toContain('NODE_VERSION = "24"');
    expect(HOST_DEFS.vercel.files({ hosting: "vercel", nodeVersion: "24" })[".node-version"]).toBe("24\n");
    expect(HOST_DEFS.node.files({ hosting: "node", nodeVersion: "24" }).Dockerfile).toContain("FROM node:24-alpine");
  });

  it("builds standalone output only for the Docker image", () => {
    expect(HOST_DEFS.node.nextOutput).toBe("standalone");
    expect(HOST_DEFS.netlify.nextOutput).toBeUndefined();
    expect(HOST_DEFS.vercel.nextOutput).toBeUndefined();
  });
});

describe("the site's address", () => {
  it("prefers an explicit address, then the host's own", () => {
    expect(siteUrl({ NEXT_PUBLIC_SITE_URL: "https://hub.example.org/", NETLIFY: "true", URL: "https://x.netlify.app" })).toBe("https://hub.example.org");
    expect(siteUrl({ NETLIFY: "true", URL: "https://buchochelliq-labs-hub.netlify.app" })).toBe("https://buchochelliq-labs-hub.netlify.app");
    expect(siteUrl({ VERCEL: "1", VERCEL_PROJECT_PRODUCTION_URL: "hub.vercel.app" })).toBe("https://hub.vercel.app");
    expect(siteUrl({ PORT: "8080" })).toBe("http://localhost:8080");
    expect(siteUrl({})).toBe("http://localhost:3000");
  });
});
