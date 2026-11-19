import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { intentumdiffRegistry } from "@/lib/catalog/formats/intentumdiff-registry";
import { rsRichMarketplace } from "@/lib/catalog/formats/rs-rich-marketplace";
import type { Content, FeedConfig, Namespace } from "@/lib/catalog/model";
import { validate } from "@/lib/catalog/validate";
import { hubConfig } from "@/hub.config";

const FIX = join(__dirname, "fixtures");

function contentWith(ns: Namespace, tools: ReturnType<NonNullable<typeof rsRichMarketplace.import>>["tools"]): Content {
  return {
    root: "",
    hub: hubConfig,
    namespaces: new Map([[ns.id, ns]]),
    tags: new Map(),
    tools: tools.map((tool) => ({ namespace: ns.id, tool, file: `${ns.id}/${tool.id}` })),
  };
}

describe("intentumdiff-registry", () => {
  const imported = intentumdiffRegistry.import!(join(FIX, "intentumdiff-registry"), { namespace: "intentumdiff" });
  const ns: Namespace = { id: "intentumdiff", kind: "project", name: "IntentumDiff", ...imported.namespace };
  const content = contentWith(ns, imported.tools);
  const feed: FeedConfig = { id: "intentumdiff", format: "intentumdiff-registry", select: { namespaces: ["intentumdiff"] } };

  it("imports every plugin, with language tags", () => {
    expect(imported.tools).toHaveLength(69);
    const abap = imported.tools.find((t) => t.id === "abap-parser")!;
    expect(abap.tags).toEqual(["abap", "full-parse"]);
    expect(abap.tier).toBe("official");
    expect(abap.versions[0].artifacts?.[0].name).toBe("abap_parser.wasm");
  });

  it("writes registry.yaml back byte for byte", () => {
    const out = intentumdiffRegistry.export(content, feed, content.tools, () => undefined);
    expect(out.get("registry.yaml")).toBe(readFileSync(join(FIX, "intentumdiff-registry/registry.yaml"), "utf8"));
  });

  it("pins the newest version that is not yanked", () => {
    const tool = structuredClone(content.tools[0].tool);
    tool.versions = [{ ...tool.versions[0], yanked: true, yank_reason: "bad", source: { type: "git", ref: "f".repeat(40) } }, ...tool.versions];
    const out = intentumdiffRegistry.export(content, feed, [{ ...content.tools[0], tool }], () => undefined).get("registry.yaml")!;
    expect(out).not.toContain("f".repeat(40));
  });

  it("never writes a tier above official as official", () => {
    const tool = { ...structuredClone(content.tools[0].tool), tier: "reviewed" };
    const out = intentumdiffRegistry.export(content, feed, [{ ...content.tools[0], tool }], () => undefined).get("registry.yaml")!;
    expect(out).toContain("trust_tier: community");
  });

  it("passes validation", () => {
    const errors = validate({ ...content, hub: { ...hubConfig, feeds: [feed] } }).filter((i) => i.level === "error");
    expect(errors).toEqual([]);
  });
});

describe("rs-rich-marketplace", () => {
  const dir = join(FIX, "rs-rich-marketplace");
  const imported = rsRichMarketplace.import!(dir, { namespace: "rs-rich" });
  const ns: Namespace = { id: "rs-rich", kind: "project", name: "rs-rich" };
  const content = contentWith(ns, imported.tools);
  const feed: FeedConfig = { id: "rs-rich", format: "rs-rich-marketplace", select: { namespaces: ["rs-rich"] } };
  const previous = (p: string) => (existsSync(join(dir, p)) ? readFileSync(join(dir, p), "utf8") : undefined);

  it("writes every listing back byte for byte, so the signed index's hashes hold", () => {
    const out = rsRichMarketplace.export(content, feed, content.tools, previous);
    const files = readdirSync(join(dir, "packages"));
    expect(out.size).toBe(files.length);
    for (const f of files) expect(out.get(`packages/${f}`), f).toBe(readFileSync(join(dir, "packages", f), "utf8"));
  });

  it("keeps the file's own key order when a version is added", () => {
    const tool = structuredClone(content.tools.find((t) => t.tool.id === "dusk")!.tool);
    tool.versions.unshift({ ...structuredClone(tool.versions[0]), version: "1.1.0" });
    const out = JSON.parse(rsRichMarketplace.export(content, feed, [{ namespace: "rs-rich", tool, file: "" }], previous).get("packages/dusk.json")!);
    expect(Object.keys(out)).toEqual(Object.keys(JSON.parse(previous("packages/dusk.json")!)));
    expect(out.versions.map((v: { version: string }) => v.version)).toEqual(["1.1.0", "1.0.0"]);
  });

  it("passes validation", () => {
    const errors = validate({ ...content, hub: { ...hubConfig, feeds: [feed] } }).filter((i) => i.level === "error");
    expect(errors).toEqual([]);
  });
});
