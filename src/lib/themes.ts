/**
 * The colour themes. Every theme sets the same tokens, which global.css uses
 * as CSS variables (--bg, --surface, …). Add a theme by adding an entry.
 * Text colours (fg, muted, accent on bg and surface; accentFg on accent)
 * keep WCAG AA contrast.
 */
export interface Theme {
  id: string;
  name: string;
  kind: "light" | "dark";
  /** Shown next to the name in the theme picker. */
  label: string;
  /** giscus's built-in theme that best matches, for the comments frame. */
  giscus: string;
  tokens: {
    bg: string;
    surface: string;
    fg: string;
    muted: string;
    line: string;
    accent: string;
    accentFg: string;
    accentSoft: string;
    accent2: string;
    scrim: string;
  };
}

export const themes: Theme[] = [
  // Mãe (Portuguese for mum): the purple of the Buchochelliq Labs elephant,
  // one of Mum's favourite colours.
  { id: "mae", name: "Mãe", kind: "dark", label: "Dark · purple", giscus: "dark",
    tokens: { bg: "#1d1426", surface: "#271b33", fg: "#f4eefa", muted: "#bfb0d0", line: "#3d2d4f", accent: "#c49bff", accentFg: "#1d1426", accentSoft: "#3a2753", accent2: "#ffc6e0", scrim: "rgba(10,4,16,.65)" } },
  // Avó (Portuguese for grandmother): azulejo blue on glazed white, with ochre.
  { id: "avo", name: "Avó", kind: "light", label: "Light · azulejo blue", giscus: "light",
    tokens: { bg: "#f7f5ef", surface: "#ffffff", fg: "#14223d", muted: "#4d5a73", line: "#dde3ee", accent: "#1f4e9c", accentFg: "#ffffff", accentSoft: "#e3ebf8", accent2: "#e3a63a", scrim: "rgba(20,34,61,.4)" } },
  // Tuga: the Portuguese flag. Green for buttons, links and the elephant,
  // red for the calf, and the armillary sphere's gold for soft highlights.
  { id: "tuga", name: "Tuga", kind: "light", label: "Light · Portuguese flag", giscus: "light",
    tokens: { bg: "#fbf8f1", surface: "#ffffff", fg: "#13241b", muted: "#4f5d55", line: "#e5e0d2", accent: "#046a38", accentFg: "#ffffff", accentSoft: "#fff1b8", accent2: "#da291c", scrim: "rgba(19,36,27,.4)" } },
  { id: "daylight", name: "Daylight", kind: "light", label: "Light", giscus: "light",
    tokens: { bg: "#f6f7fb", surface: "#ffffff", fg: "#161a23", muted: "#576070", line: "#e3e6ee", accent: "#4f46e5", accentFg: "#ffffff", accentSoft: "#ecebff", accent2: "#f97362", scrim: "rgba(20,24,32,.4)" } },
  { id: "parchment", name: "Parchment", kind: "light", label: "Light", giscus: "light",
    tokens: { bg: "#f8f2e6", surface: "#fffaf0", fg: "#33291d", muted: "#685a45", line: "#e6dcc6", accent: "#b0461a", accentFg: "#ffffff", accentSoft: "#f6e2cf", accent2: "#3f7d6b", scrim: "rgba(51,41,29,.4)" } },
  { id: "midnight", name: "Midnight", kind: "dark", label: "Dark", giscus: "dark",
    tokens: { bg: "#0e1016", surface: "#171a22", fg: "#eceef3", muted: "#9aa1ae", line: "#272b36", accent: "#9b8cff", accentFg: "#0e1016", accentSoft: "#231f45", accent2: "#ff8f7a", scrim: "rgba(0,0,0,.6)" } },
  { id: "harbor", name: "Harbor", kind: "dark", label: "Dark", giscus: "dark_dimmed",
    tokens: { bg: "#1b2230", surface: "#232c3c", fg: "#e5eaf2", muted: "#a6b0c1", line: "#344055", accent: "#6fd0c9", accentFg: "#0d2224", accentSoft: "#1f4248", accent2: "#f2b56b", scrim: "rgba(0,0,0,.55)" } },
  { id: "ember", name: "Ember", kind: "dark", label: "Dark", giscus: "dark",
    tokens: { bg: "#191614", surface: "#231f1c", fg: "#f3ede6", muted: "#b5ab9f", line: "#3a332d", accent: "#ff9f5a", accentFg: "#1a120b", accentSoft: "#3b2817", accent2: "#8fd3a8", scrim: "rgba(0,0,0,.6)" } },
  { id: "elephant", name: "Elephant", kind: "dark", label: "Dark · warm grey", giscus: "dark_dimmed",
    tokens: { bg: "#232226", surface: "#2d2c31", fg: "#f1eee9", muted: "#b9b3ab", line: "#46444b", accent: "#bcb6cc", accentFg: "#232226", accentSoft: "#3b3946", accent2: "#e6b86a", scrim: "rgba(0,0,0,.6)" } },
  { id: "contrast", name: "High contrast", kind: "dark", label: "Dark · high contrast", giscus: "dark_high_contrast",
    tokens: { bg: "#000000", surface: "#0b0b0b", fg: "#ffffff", muted: "#dcdcdc", line: "#ffffff", accent: "#ffd60a", accentFg: "#000000", accentSoft: "#2b2500", accent2: "#4cc9f0", scrim: "rgba(0,0,0,.75)" } },
];

/** Used before a visitor picks one, by their system's light or dark setting. */
export const defaultThemes = { light: "daylight", dark: "midnight" } as const;

const kebab = (s: string) => s.replace(/[A-Z]|\d+/g, (c) => "-" + c.toLowerCase());

const vars = (t: Theme) =>
  Object.entries(t.tokens).map(([k, v]) => `--${kebab(k)}:${v}`).join(";") + `;color-scheme:${t.kind}`;
const byId = (id: string) => themes.find((t) => t.id === id)!;

/**
 * One rule per theme ([data-theme="midnight"] { --bg: …; … }), plus the
 * defaults for a page whose script hasn't run (or can't).
 */
export function themeCss(): string {
  return [
    `:root{${vars(byId(defaultThemes.light))}}`,
    `@media (prefers-color-scheme: dark){:root:not([data-theme]){${vars(byId(defaultThemes.dark))}}}`,
    ...themes.map((t) => `[data-theme="${t.id}"]{${vars(t)}}`),
    // Code blocks: Shiki renders both palettes; dark themes take its dark one.
    themes
      .filter((t) => t.kind === "dark")
      .map((t) => `[data-theme="${t.id}"] .astro-code,[data-theme="${t.id}"] .astro-code span`)
      .join(",") + "{color:var(--shiki-dark)!important;background-color:var(--shiki-dark-bg)!important}",
  ].join("\n");
}
