/**
 * The theme file format: what people make in the Theme studio, download,
 * publish on the marketplace and install. One JSON object:
 *
 *   { "format": "buchochelliq-hub-theme", "version": 1, "id": "sunset",
 *     "name": "Sunset", "kind": "dark", "author": "octocat",
 *     "description": "…", "tokens": { "bg": "#…", … } }
 *
 * Shared by the build (marketplace gallery) and the browser (studio, picker),
 * so it has no imports. The JSON Schema is public/theme.schema.json.
 */
export const THEME_FORMAT = "buchochelliq-hub-theme";

export const tokenKeys = ["bg", "surface", "fg", "muted", "line", "accent", "accentFg", "accentSoft", "accent2", "scrim"] as const;
export type TokenKey = (typeof tokenKeys)[number];
export type Tokens = Record<TokenKey, string>;

export interface ThemeFile {
  format: typeof THEME_FORMAT;
  version: 1;
  id: string;
  name: string;
  kind: "light" | "dark";
  author?: string;
  description?: string;
  tokens: Tokens;
}

/** What each token paints, for the studio's labels. */
export const tokenInfo: Record<TokenKey, { label: string; help: string }> = {
  bg: { label: "Background", help: "Behind everything" },
  surface: { label: "Cards", help: "Cards, panels and inputs" },
  fg: { label: "Text", help: "Headings and body text" },
  muted: { label: "Quiet text", help: "Dates, captions and hints" },
  line: { label: "Lines", help: "Borders and dividers" },
  accent: { label: "Accent", help: "Buttons, links and the elephant" },
  accentFg: { label: "Text on accent", help: "Words on accent buttons" },
  accentSoft: { label: "Soft accent", help: "Chips and highlights" },
  accent2: { label: "Second accent", help: "The calf and small details" },
  scrim: { label: "Backdrop", help: "Behind dialogs" },
};

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
const RGBA = /^rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*(?:,\s*(?:0|1|0?\.\d+)\s*)?\)$/i;
const ID = /^[a-z0-9][a-z0-9-]{0,39}$/;

/** CSS variable names: accentFg → --accent-fg, accent2 → --accent-2. */
export const cssVar = (k: string) => "--" + k.replace(/[A-Z]|\d+/g, (c) => "-" + c.toLowerCase());

export function hex6(c: string): string {
  const h = c.trim().toLowerCase();
  return h.length === 4 ? "#" + [...h.slice(1)].map((x) => x + x).join("") : h;
}

function luminance(c: string): number {
  const h = hex6(c);
  const [r, g, b] = [1, 3, 5].map((i) => {
    const x = parseInt(h.slice(i, i + 2), 16) / 255;
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two hex colours, 1 to 21. */
export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

/** The pairs that carry text, and the ratio each needs (WCAG AA for body text). */
export const contrastChecks: { label: string; fg: TokenKey; bg: TokenKey; min: number }[] = [
  { label: "Text on background", fg: "fg", bg: "bg", min: 4.5 },
  { label: "Text on cards", fg: "fg", bg: "surface", min: 4.5 },
  { label: "Quiet text on background", fg: "muted", bg: "bg", min: 4.5 },
  { label: "Quiet text on cards", fg: "muted", bg: "surface", min: 4.5 },
  { label: "Links on background", fg: "accent", bg: "bg", min: 4.5 },
  { label: "Links on cards", fg: "accent", bg: "surface", min: 4.5 },
  { label: "Button text", fg: "accentFg", bg: "accent", min: 4.5 },
  { label: "Text on soft accent", fg: "fg", bg: "accentSoft", min: 4.5 },
];

export function contrastReport(tokens: Tokens) {
  return contrastChecks.map((c) => {
    const ratio = contrast(tokens[c.fg], tokens[c.bg]);
    return { ...c, ratio, ok: ratio >= c.min };
  });
}

export interface Checked {
  theme?: ThemeFile;
  /** The file can't be used. */
  errors: string[];
  /** Usable, but some text is hard to read. The marketplace gallery skips these. */
  warnings: string[];
}

/** Checks a parsed theme file and returns a clean copy (unknown keys dropped). */
export function checkTheme(input: unknown): Checked {
  const errors: string[] = [];
  const o = (input ?? {}) as Record<string, any>;
  if (typeof input !== "object" || input === null || Array.isArray(input)) return { errors: ["This isn't a theme file."], warnings: [] };
  if (o.format !== THEME_FORMAT) errors.push(`"format" must be "${THEME_FORMAT}".`);
  if (o.version !== 1) errors.push(`"version" must be 1.`);
  if (typeof o.id !== "string" || !ID.test(o.id)) errors.push(`"id" must be 1–40 lowercase letters, digits or hyphens.`);
  if (typeof o.name !== "string" || !o.name.trim() || o.name.length > 40) errors.push(`"name" must be 1–40 characters.`);
  if (o.kind !== "light" && o.kind !== "dark") errors.push(`"kind" must be "light" or "dark".`);
  if (o.author !== undefined && (typeof o.author !== "string" || o.author.length > 39)) errors.push(`"author" must be up to 39 characters.`);
  if (o.description !== undefined && (typeof o.description !== "string" || o.description.length > 200)) errors.push(`"description" must be up to 200 characters.`);
  const t = (o.tokens ?? {}) as Record<string, unknown>;
  const tokens = {} as Tokens;
  for (const k of tokenKeys) {
    const v = t[k];
    const ok = typeof v === "string" && (HEX.test(v) || (k === "scrim" && RGBA.test(v)));
    if (!ok) errors.push(`"tokens.${k}" must be a colour like #1a2b3c${k === "scrim" ? " or rgba(0,0,0,.5)" : ""}.`);
    else tokens[k] = k === "scrim" && !HEX.test(v as string) ? (v as string) : hex6(v as string);
  }
  if (errors.length) return { errors, warnings: [] };
  const theme: ThemeFile = {
    format: THEME_FORMAT, version: 1, id: o.id, name: o.name.trim(), kind: o.kind,
    ...(o.author ? { author: o.author } : {}), ...(o.description ? { description: o.description } : {}), tokens,
  };
  const warnings = contrastReport(tokens)
    .filter((r) => !r.ok)
    .map((r) => `${r.label} is ${r.ratio.toFixed(1)}:1; it needs ${r.min}:1 to be easy to read.`);
  return { theme, errors, warnings };
}

/** A name to an id: "Café Noir" → "cafe-noir". */
export const slugify = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "my-theme";

// ---------- fixing contrast ----------

function toHsl(c: string): [number, number, number] {
  const h = hex6(c);
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const hue = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [hue * 60, s, l];
}

function fromHsl(h: number, s: number, l: number): string {
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const a = s * Math.min(l, 1 - l);
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  };
  return "#" + [f(0), f(8), f(4)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

/**
 * Which token to change to fix a failing pair: the text colour, except where
 * the pair is body text on the soft accent, where changing the text would
 * upset every other check, so the soft accent moves instead.
 */
export function tokenToFix(check: { fg: TokenKey; bg: TokenKey }): { change: TokenKey; against: TokenKey } {
  return check.fg === "fg" && check.bg === "accentSoft" ? { change: "accentSoft", against: "fg" } : { change: check.fg, against: check.bg };
}

/**
 * The nearest colour to `colour`, keeping its hue and saturation, that reaches
 * `min` contrast against `other`: lighter or darker, whichever needs less
 * change. Undefined if neither direction gets there.
 */
export function nearestReadable(colour: string, other: string, min: number): string | undefined {
  const [h, s, l] = toHsl(colour);
  const target = min + 0.05; // a little headroom, so rounding never drops it below
  // Whole-percent steps (no floating-point drift), ending exactly at black
  // or white, so the endpoint is always tried.
  const tryDir = (dir: 1 | -1) => {
    for (let i = 1; i <= 100; i++) {
      const nl = Math.min(1, Math.max(0, l + (dir * i) / 100));
      const c = fromHsl(h, s, nl);
      if (contrast(c, other) >= target) return { c, step: Math.abs(nl - l) };
      if (nl === 0 || nl === 1) return undefined;
    }
    return undefined;
  };
  const best = [tryDir(1), tryDir(-1)].filter((x): x is { c: string; step: number } => !!x).sort((a, b) => a.step - b.step)[0];
  return best?.c;
}
