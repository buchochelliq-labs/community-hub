import { basename, extname, join } from "node:path";
import type { Content, Tool, ToolEntry } from "./model";
import { selectTools, toolRef } from "./model";
import { getFormat } from "./formats/index";
import { isRecord, SHA256, SLUG } from "./util";

export interface Issue {
  level: "error" | "warning";
  where: string;
  message: string;
}

/**
 * Checks the whole content tree: the hub's own rules, then each feed's format
 * rules for the tools that feed selects (a tool in an IntentumDiff feed must
 * be something registry.yaml can say, and so on).
 */
export function validate(content: Content): Issue[] {
  const issues: Issue[] = [];
  const err = (where: string, message: string) => issues.push({ level: "error", where, message });
  const warn = (where: string, message: string) => issues.push({ level: "warning", where, message });
  const { hub } = content;

  if (hub.schema_version !== 1) err("hub.yaml", "schema_version must be 1");
  if (!hub.name) err("hub.yaml", "name is required");
  if (!Array.isArray(hub.tiers) || hub.tiers.length === 0) err("hub.yaml", "tiers must list at least one tier");
  const tierIds = new Set((hub.tiers ?? []).map((t) => t.id));
  const policy = hub.tags?.policy ?? "open";
  if (policy !== "open" && policy !== "curated") err("hub.yaml", "tags.policy must be open or curated");

  // Tags: ids, and aliases that point at exactly one tag.
  const alias = new Map<string, string>();
  for (const [id, t] of content.tags) {
    if (!SLUG.test(id)) err("content/tags.yaml", `tag ${JSON.stringify(id)} is not a lowercase slug`);
    if (!t.label) err("content/tags.yaml", `tag ${id} has no label`);
    for (const a of t.aliases ?? []) {
      if (content.tags.has(a)) err("content/tags.yaml", `alias ${a} of ${id} is itself a tag`);
      else if (alias.has(a)) err("content/tags.yaml", `alias ${a} belongs to both ${alias.get(a)} and ${id}`);
      else alias.set(a, id);
    }
  }

  // Namespaces: ids, parents, no cycles.
  for (const [dir, ns] of content.namespaces) {
    const where = `content/namespaces/${dir}/namespace.yaml`;
    if (ns.id !== dir) err(where, `id is ${JSON.stringify(ns.id)}, but the directory is ${dir}`);
    if (!SLUG.test(dir)) err(where, `namespace id ${dir} is not a lowercase slug`);
    if (!ns.name) err(where, "name is required");
    if (!ns.kind) err(where, "kind is required (publisher, organization, project, group, ...)");
    if (ns.parent !== undefined && !content.namespaces.has(ns.parent)) err(where, `parent ${ns.parent} does not exist`);
    const seen = new Set([dir]);
    for (let p = ns.parent; p; p = content.namespaces.get(p)?.parent) {
      if (seen.has(p)) { err(where, `parent chain loops through ${p}`); break; }
      seen.add(p);
    }
    const kindIds = new Set<string>();
    for (const k of ns.kinds ?? []) {
      if (!SLUG.test(k.id)) err(where, `kind ${JSON.stringify(k.id)} is not a lowercase slug`);
      if (kindIds.has(k.id)) err(where, `kind ${k.id} is declared twice`);
      kindIds.add(k.id);
    }
  }

  // Tools.
  const refs = new Set<string>();
  for (const entry of content.tools) {
    const { tool, file } = entry;
    const ref = toolRef(entry);
    if (refs.has(ref)) err(file, `${ref} is listed twice`);
    refs.add(ref);
    validateTool(entry, { err: (m) => err(file, m), warn: (m) => warn(file, m) });
    if (!tierIds.has(tool.tier)) err(file, `tier ${JSON.stringify(tool.tier)} is not one of hub.yaml's tiers (${[...tierIds].join(", ")})`);
    const ns = content.namespaces.get(entry.namespace);
    if (ns?.kinds && !ns.kinds.some((k) => k.id === tool.kind)) {
      err(file, `kind ${JSON.stringify(tool.kind)} is not one ${entry.namespace} declares (${ns.kinds.map((k) => k.id).join(", ")})`);
    }
    for (const t of tool.tags) {
      if (content.tags.has(t)) continue;
      if (alias.has(t)) warn(file, `tag ${t} is an alias: use ${alias.get(t)}`);
      else if (policy === "curated") err(file, `tag ${t} is not in content/tags.yaml (tags.policy is curated)`);
    }
  }

  // Feeds, and each format's own rules for what the feed selects.
  const feedIds = new Set<string>();
  for (const feed of hub.feeds ?? []) {
    const where = `hub.yaml feed ${feed.id}`;
    if (feedIds.has(feed.id)) err(where, "feed id used twice");
    feedIds.add(feed.id);
    const format = getFormat(feed.format);
    if (!format) { err(where, `unknown format ${JSON.stringify(feed.format)}`); continue; }
    for (const n of feed.select?.namespaces ?? []) if (!content.namespaces.has(n)) err(where, `namespace ${n} does not exist`);
    for (const issue of format.validate?.(content, feed, selectTools(content, feed.select)) ?? []) issues.push(issue);
  }
  return issues;
}

function validateTool(entry: ToolEntry, r: { err: (m: string) => void; warn: (m: string) => void }) {
  const tool: Tool = entry.tool;
  const stem = basename(entry.file, extname(entry.file));
  if (tool.id !== stem) r.err(`id is ${JSON.stringify(tool.id)}, but the file is named ${stem}`);
  if (!SLUG.test(String(tool.id))) r.err(`id ${JSON.stringify(tool.id)} is not a lowercase slug`);
  for (const f of ["name", "kind", "summary", "tier"] as const) {
    if (typeof tool[f] !== "string" || !tool[f]) r.err(`${f} is required`);
  }
  if (!Array.isArray(tool.tags)) r.err("tags must be a list");
  else {
    if (new Set(tool.tags).size !== tool.tags.length) r.err("a tag is listed twice");
    for (const t of tool.tags) if (!SLUG.test(String(t))) r.err(`tag ${JSON.stringify(t)} is not a lowercase slug`);
  }
  for (const f of ["repository", "homepage", "documentation"] as const) {
    if (tool[f] !== undefined && !/^https:\/\//.test(tool[f]!)) r.err(`${f} must be an https:// URL`);
  }
  if (tool.recommended && !/^\d{4}-\d{2}-\d{2}$/.test(tool.recommended.since ?? "")) r.err("recommended.since must be YYYY-MM-DD");
  if (tool.extensions !== undefined && !isRecord(tool.extensions)) r.err("extensions must be a mapping of format id to data");

  const versions = new Set<string>();
  tool.versions.forEach((v, i) => {
    const at = `versions[${i}]${v.version ? ` (${v.version})` : ""}`;
    if (v.version !== undefined) {
      if (typeof v.version !== "string") r.err(`${at}: version must be a string (quote it in YAML)`);
      if (versions.has(v.version)) r.err(`${at}: version listed twice`);
      versions.add(v.version);
    }
    if (v.published !== undefined && !/^\d{4}-\d{2}-\d{2}/.test(String(v.published))) r.err(`${at}: published must be a YYYY-MM-DD date`);
    if (v.source) {
      const s = v.source;
      if (s.type === "git") { if (!s.ref) r.err(`${at}: a git source needs a ref`); }
      else if (s.type === "url") { if (!/^https:\/\//.test(s.url ?? "")) r.err(`${at}: a url source needs an https:// url`); }
      else if (s.type !== "pypi") r.err(`${at}: source type must be git, pypi or url`);
    }
    for (const a of v.artifacts ?? []) {
      if (!SHA256.test(a.sha256 ?? "")) r.err(`${at}: artifact ${a.name ?? a.url ?? ""} needs a lowercase hex sha256`);
      if (a.url !== undefined && !/^https:\/\//.test(a.url)) r.err(`${at}: artifact url must be https://`);
      if (a.size !== undefined && !(Number.isInteger(a.size) && a.size >= 0)) r.err(`${at}: artifact size must be a byte count`);
      if (a.name === undefined && a.url === undefined) r.err(`${at}: an artifact needs a name or a url`);
    }
    for (const c of v.capabilities ?? []) if (!c?.kind) r.err(`${at}: a capability needs a kind`);
    if (v.yanked && !v.yank_reason) r.err(`${at}: a yanked version needs a yank_reason`);
  });
}

export function formatIssues(issues: Issue[]): string {
  return issues.map((i) => `${i.level === "error" ? "error" : "warning"}: ${i.where}: ${i.message}`).join("\n");
}

export const toolPath = (root: string, ns: string, id: string) => join(root, "content", "namespaces", ns, "tools", `${id}.yaml`);
