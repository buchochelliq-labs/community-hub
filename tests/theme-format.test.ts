// Run with `npm test` (Node's built-in test runner; Node strips the types).
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  checkTheme, contrast, contrastReport, cssVar, hex6, nearestReadable, slugify, THEME_FORMAT, tokenToFix,
  type Tokens,
} from "../src/lib/theme-format.ts";

const tokens: Tokens = {
  bg: "#f6f7fb", surface: "#ffffff", fg: "#161a23", muted: "#576070", line: "#e3e6ee",
  accent: "#4f46e5", accentFg: "#ffffff", accentSoft: "#ecebff", accent2: "#f97362", scrim: "rgba(20,24,32,.4)",
};
const theme = { format: THEME_FORMAT, version: 1, id: "day", name: "Day", kind: "light", tokens };

test("contrast matches WCAG's reference values", () => {
  assert.equal(contrast("#000000", "#ffffff").toFixed(1), "21.0");
  assert.equal(contrast("#777777", "#ffffff").toFixed(2), "4.48");
  assert.equal(contrast("#fff", "#ffffff"), 1);
});

test("css variable names hyphenate capitals and digits", () => {
  assert.equal(cssVar("accentFg"), "--accent-fg");
  assert.equal(cssVar("accent2"), "--accent-2");
  assert.equal(hex6("#AbC"), "#aabbcc");
});

test("a valid theme passes, keeps only known fields, and has no warnings", () => {
  const { theme: t, errors, warnings } = checkTheme({ ...theme, extra: "dropped", tokens: { ...tokens, bg: "#F6F7FB" } });
  assert.deepEqual(errors, []);
  assert.deepEqual(warnings, []);
  assert.equal(t?.tokens.bg, "#f6f7fb");
  assert.equal((t as Record<string, unknown>).extra, undefined);
});

test("bad themes are refused with reasons", () => {
  assert.match(checkTheme(null).errors[0], /isn't a theme file/);
  assert.match(checkTheme([]).errors[0], /isn't a theme file/);
  const bad = checkTheme({ ...theme, id: "Bad Id", tokens: { ...tokens, fg: "red; background:url(x)" } });
  assert.equal(bad.theme, undefined);
  assert.ok(bad.errors.some((e) => e.includes('"id"')));
  assert.ok(bad.errors.some((e) => e.includes('"tokens.fg"')));
  // Only the backdrop may be rgba().
  assert.ok(checkTheme({ ...theme, tokens: { ...tokens, bg: "rgba(0,0,0,.5)" } }).errors.length > 0);
});

test("low contrast is a warning, not an error", () => {
  const { theme: t, warnings } = checkTheme({ ...theme, tokens: { ...tokens, muted: "#c0c4cc" } });
  assert.ok(t);
  assert.ok(warnings.some((w) => w.startsWith("Quiet text on background")));
});

test("every built-in-style pair is checked", () => {
  assert.equal(contrastReport(tokens).length, 8);
  assert.ok(contrastReport(tokens).every((r) => r.ok));
});

test("nearestReadable finds a readable colour of the same hue", () => {
  const fixed = nearestReadable("#c0c4cc", "#f6f7fb", 4.5)!;
  assert.ok(contrast(fixed, "#f6f7fb") >= 4.5);
  assert.notEqual(fixed, "#c0c4cc");
});

test("nearestReadable tries black and white at the very end", () => {
  // Floating-point steps used to skip past black here (review on #5).
  assert.equal(nearestReadable("#666666", "#767676", 4.5), "#000000");
  assert.equal(nearestReadable("#000000", "#000000", 30), undefined);
});

test("text on the soft accent fixes the soft accent, not the body text", () => {
  assert.deepEqual(tokenToFix({ fg: "fg", bg: "accentSoft" }), { change: "accentSoft", against: "fg" });
  assert.deepEqual(tokenToFix({ fg: "muted", bg: "bg" }), { change: "muted", against: "bg" });
});

test("slugify makes ids from names, accents and all", () => {
  assert.equal(slugify("Café Noite!"), "cafe-noite");
  assert.equal(slugify("Mãe"), "mae");
  assert.equal(slugify("***"), "my-theme");
});
