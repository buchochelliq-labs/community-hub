/**
 * Share cards: the 1200×630 picture shown when a link to the hub is posted
 * in a chat or on social media. Drawn when the site is built.
 *
 * Satori lays the card out and turns its text into shapes, using font files
 * from node_modules, so a build machine's own fonts don't matter. sharp then
 * makes the PNG and adds the herd. The colours are the Mãe theme's: purple,
 * like the Buchochelliq Labs elephant.
 */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import satori from "satori";
import sharp from "sharp";
import { site } from "../site.config";
import { cssVar, type TokenKey } from "./theme-format";
import { themes } from "./themes";

export const CARD = { width: 1200, height: 630 } as const;

export interface Card {
  /** Small label above the title: the kind of post. */
  label?: string;
  title: string;
  description: string;
  /** Bottom line: who and when. */
  footer: string;
}

const colours = themes.find((t) => t.id === "mae")!.tokens;

// ---------- fonts ----------
const fontFile = (family: string, subset: string, weight: number) =>
  readFile(join(process.cwd(), "node_modules/@fontsource", family, "files", `${family}-${subset}-${weight}-normal.woff`));

// Each family comes as two files: Latin, and the rest of the Latin alphabet's
// accents. They get separate names, so one can stand in for the other.
const loadFonts = async () =>
  Promise.all(
    ([["inter", "Inter", 500], ["inter", "Inter", 600], ["bricolage-grotesque", "Bricolage", 700]] as const).flatMap(
      ([family, name, weight]) =>
        (["latin", "latin-ext"] as const).map(async (subset) => ({
          name: subset === "latin" ? name : `${name} Ext`,
          weight,
          style: "normal" as const,
          data: await fontFile(family, subset, weight),
        })),
    ),
  );

// ---------- pictures ----------
/** The SVG inside one of our .astro drawings, with the theme's colours filled in. */
async function drawing(component: string, width: number): Promise<Buffer> {
  const source = await readFile(join(process.cwd(), "src/components", `${component}.astro`), "utf8");
  const svg = /<svg[\s\S]*<\/svg>/.exec(source)?.[0];
  if (!svg) throw new Error(`${component}.astro has no <svg> to put on share cards`);
  const vars = Object.fromEntries(Object.entries(colours).map(([k, v]) => [cssVar(k as TokenKey), v]));
  const filled = svg
    .replace(/^<svg[^>]*?(viewBox="[^"]+")[^>]*>/, `<svg xmlns="http://www.w3.org/2000/svg" $1 width="${width}">`)
    .replace(/var\((--[a-z0-9-]+)\)/g, (_, name) => vars[name] ?? "none");
  return sharp(Buffer.from(filled)).resize({ width }).png().toBuffer();
}

let assets: Promise<{ fonts: Awaited<ReturnType<typeof loadFonts>>; mark: Buffer; herd: Buffer }> | undefined;
const loadAssets = () =>
  (assets ??= Promise.all([loadFonts(), drawing("ElephantMark", 56), drawing("Herd", 340)]).then(([fonts, mark, herd]) => ({ fonts, mark, herd })));

// ---------- the card ----------
type Node = { type: string; props: { style: Record<string, string | number>; children?: Node[] | string } };
const box = (style: Record<string, string | number>, children?: Node[] | string): Node => ({
  type: "div",
  props: { style: { display: "flex", ...style }, children },
});
const clamp = (lines: number) => ({ display: "block", lineClamp: lines });
const display = "Bricolage, Bricolage Ext";
const titleSize = (title: string) => (title.length <= 32 ? 84 : title.length <= 60 ? 70 : 58);
const PAD = 64;

export async function shareCard(card: Card): Promise<Buffer> {
  const { fonts, mark, herd } = await loadAssets();
  const tree = box(
    {
      width: CARD.width, height: CARD.height, boxSizing: "border-box", padding: PAD, flexDirection: "column", justifyContent: "space-between",
      background: colours.bg, color: colours.fg, fontFamily: "Inter, Inter Ext", fontWeight: 500,
    },
    [
      box({ alignItems: "center", justifyContent: "space-between", width: "100%", height: 56 }, [
        // The mark is added by sharp, in the space left here.
        box({ fontFamily: display, fontWeight: 700, fontSize: 32, paddingLeft: 74 }, site.name),
        ...(card.label
          ? [box({ background: colours.accentSoft, borderRadius: 999, padding: "10px 24px", fontSize: 24, fontWeight: 600 }, card.label)]
          : []),
      ]),
      box({ flexDirection: "column", width: "100%", flexGrow: 1, paddingTop: 44 }, [
        box({ ...clamp(3), fontFamily: display, fontWeight: 700, fontSize: titleSize(card.title), lineHeight: 1.08, letterSpacing: "-0.02em" }, card.title),
        box({ ...clamp(3), width: 680, marginTop: 24, fontSize: 29, lineHeight: 1.4, color: colours.muted }, card.description),
      ]),
      box({ ...clamp(1), width: 680, fontSize: 25, fontWeight: 600, color: colours.accent }, card.footer),
    ],
  );
  const svg = await satori(tree as unknown as Parameters<typeof satori>[0], { ...CARD, fonts });
  const { height: herdHeight = 0, width: herdWidth = 0 } = await sharp(herd).metadata();
  return sharp(Buffer.from(svg))
    .composite([
      { input: mark, left: PAD, top: PAD },
      { input: herd, left: CARD.width - herdWidth - 48, top: CARD.height - herdHeight - 36 },
    ])
    .png({ palette: true, quality: 90 })
    .toBuffer();
}
