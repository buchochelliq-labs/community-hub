/**
 * Themes people made or installed, kept in their browser (localStorage
 * "hub:customThemes", an array of theme files). One is in use when
 * "hub:theme" is "user:<id>". Built-in themes are CSS rules; a custom one is
 * painted as CSS variables on <html>, which the head script in Base.astro
 * also does before first paint.
 */
import { checkTheme, cssVar, tokenKeys, type ThemeFile } from "../lib/theme-format";

export const CUSTOM = "user:";
const KEY = "hub:customThemes";

export function loadCustomThemes(): ThemeFile[] {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(list) ? list.map((t) => checkTheme(t).theme).filter((t): t is ThemeFile => !!t) : [];
  } catch {
    return [];
  }
}

export function saveCustomThemes(list: ThemeFile[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {}
  document.dispatchEvent(new CustomEvent("hub:themes-changed"));
}

/** Adds or replaces (by id) a theme in the visitor's list. */
export function installTheme(theme: ThemeFile) {
  const list = loadCustomThemes().filter((t) => t.id !== theme.id);
  saveCustomThemes([theme, ...list]);
}

export function removeTheme(id: string) {
  saveCustomThemes(loadCustomThemes().filter((t) => t.id !== id));
}

export function findCustom(themeId: string): ThemeFile | undefined {
  return themeId.startsWith(CUSTOM) ? loadCustomThemes().find((t) => CUSTOM + t.id === themeId) : undefined;
}

/** Paints a custom theme's variables on an element, or clears them (null). */
export function paintTokens(el: HTMLElement, theme: ThemeFile | null | undefined) {
  for (const k of tokenKeys) {
    if (theme) el.style.setProperty(cssVar(k), theme.tokens[k]);
    else el.style.removeProperty(cssVar(k));
  }
  if (theme) el.style.setProperty("color-scheme", theme.kind);
  else el.style.removeProperty("color-scheme");
}

/** Asks the header's theme picker (hub.ts) to apply a theme and remember it. */
export function useTheme(themeId: string) {
  document.dispatchEvent(new CustomEvent("hub:apply-theme", { detail: themeId }));
}

/** Asks it to show a theme without remembering it (null puts the applied one back). */
export function previewTheme(themeId: string | null) {
  document.dispatchEvent(new CustomEvent("hub:preview-theme", { detail: themeId }));
}

export function downloadTheme(theme: ThemeFile) {
  const blob = new Blob([JSON.stringify(theme, null, 2) + "\n"], { type: "application/json" });
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: `${theme.id}.hub-theme.json` });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** A theme in a link: /themes/#share=<base64url JSON>. The part after # never reaches a server. */
export function shareLink(theme: ThemeFile): string {
  const bytes = new TextEncoder().encode(JSON.stringify(theme));
  const b64 = btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return `${location.origin}/themes/#share=${b64}`;
}

export function readShareLink(hash: string): unknown {
  const m = /^#share=([A-Za-z0-9_-]+)$/.exec(hash);
  if (!m) return undefined;
  try {
    const bin = atob(m[1].replace(/-/g, "+").replace(/_/g, "/"));
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
  } catch {
    return null;
  }
}
