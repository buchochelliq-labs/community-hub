import { allHostFiles, HOST_DEFS, isGenerated, type PlatformConfig } from "./platform";

/**
 * What switching to `config.hosting` changes on disk: files to write (new or
 * different), other hosts' generated files to remove, and files it will not
 * touch because a person wrote them.
 */
export function planPlatformFiles(config: PlatformConfig, read: (path: string) => string | undefined) {
  const wanted = HOST_DEFS[config.hosting].files(config);
  const write = new Map<string, string>();
  const refused: string[] = [];
  for (const [path, text] of Object.entries(wanted)) {
    const current = read(path);
    if (current === text) continue;
    if (current !== undefined && !isGenerated(current) && !ownedBy(path, current, config)) refused.push(path);
    else write.set(path, text);
  }
  const remove: string[] = [];
  for (const path of allHostFiles(config)) {
    if (path in wanted) continue;
    const current = read(path);
    if (current === undefined) continue;
    if (isGenerated(current) || ownedBy(path, current, config)) remove.push(path);
    else refused.push(path);
  }
  return { write, remove: remove.sort(), refused: refused.sort() };
}

/** Files with no room for a marker (.node-version) count as ours when they hold exactly what we write. */
function ownedBy(path: string, current: string, config: PlatformConfig): boolean {
  return Object.values(HOST_DEFS).some((h) => h.files(config)[path] === current);
}
