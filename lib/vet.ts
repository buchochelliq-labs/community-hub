import "server-only";
import { createHash } from "node:crypto";
import type { Tool, Version } from "@/lib/catalog/model";
import type { Issue } from "@/lib/catalog/validate";
import { isCommitSha, parseGithubArtifact, parseGithubRepo } from "@/lib/catalog/hosting";

// Vetting: before anyone reviews a submission, the hub checks the bytes
// itself. Every new or changed version's artifacts are downloaded from GitHub
// and must match their listed SHA-256 and size; every pinned commit must
// exist in its GitHub repository. Findings are stored as the submission's
// issues, and the database refuses to publish anything with an error.

const MAX_BYTES = 256 * 1024 * 1024;
const TIMEOUT_MS = 60_000;

function githubHeaders(): HeadersInit {
  const h: Record<string, string> = { "user-agent": "community-hub-vetter", accept: "application/vnd.github+json" };
  if (process.env.GITHUB_TOKEN) h.authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  return h;
}

/** Versions in `proposed` that are new, or differ from `base`'s copy. */
export function changedVersions(proposed: Tool, base?: Tool): Version[] {
  const before = new Map((base?.versions ?? []).map((v) => [v.version, JSON.stringify(v)]));
  return proposed.versions.filter((v) => before.get(v.version) !== JSON.stringify(v));
}

async function digest(url: string): Promise<{ sha256: string; size: number } | { error: string }> {
  const res = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(TIMEOUT_MS), headers: { "user-agent": "community-hub-vetter" } });
  if (!res.ok || !res.body) return { error: `download failed: HTTP ${res.status}` };
  const hash = createHash("sha256");
  let size = 0;
  const reader = res.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BYTES) { await reader.cancel(); return { error: `larger than ${MAX_BYTES} bytes` }; }
    hash.update(value);
  }
  return { sha256: hash.digest("hex"), size };
}

async function commitExists(owner: string, repo: string, sha: string): Promise<string | undefined> {
  const res = await fetch(`https://api.github.com/repos/${owner}/${repo}/commits/${sha}`, {
    headers: githubHeaders(), signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (res.ok) return undefined;
  if (res.status === 404 || res.status === 422) return `commit ${sha} is not in github.com/${owner}/${repo}`;
  return `could not check commit ${sha} in github.com/${owner}/${repo}: HTTP ${res.status}`;
}

export async function vetTool(proposed: Tool, base?: Tool): Promise<Issue[]> {
  const issues: Issue[] = [];
  const add = (level: Issue["level"], where: string, message: string) => issues.push({ level, where: `vet: ${where}`, message });

  await Promise.all(changedVersions(proposed, base).map(async (v) => {
    const at = v.version ?? "(unversioned)";
    if (v.source?.type === "git" && isCommitSha(v.source.ref)) {
      const repo = parseGithubRepo(v.source.repo ?? proposed.repository ?? "");
      if (repo) {
        const problem = await commitExists(repo.owner, repo.repo, v.source.ref).catch((e: Error) => `could not reach GitHub: ${e.message}`);
        if (problem) add("error", at, problem);
      }
    }
    for (const a of v.artifacts ?? []) {
      if (!a.url) {
        add("warning", at, `${a.name}: built from the pinned source, so its checksum is verified at install, not by the hub`);
        continue;
      }
      if (!parseGithubArtifact(a.url)) continue; // the validator already reported it
      const got = await digest(a.url).catch((e: Error) => ({ error: e.message }));
      if ("error" in got) add("error", at, `${a.url}: ${got.error}`);
      else {
        if (got.sha256 !== a.sha256) add("error", at, `${a.url}: SHA-256 is ${got.sha256}, but the listing says ${a.sha256}`);
        if (a.size !== undefined && got.size !== a.size) add("error", at, `${a.url}: ${got.size} bytes, but the listing says ${a.size}`);
        if (a.size === undefined) add("warning", at, `${a.url}: no size listed (it is ${got.size} bytes)`);
      }
    }
  }));
  return issues;
}
