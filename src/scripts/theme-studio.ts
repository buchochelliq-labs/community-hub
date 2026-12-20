/**
 * The Theme studio (/themes/): the builder, the visitor's own themes,
 * installing from a file or a share link, and the community shelf.
 */
import {
  checkTheme, contrastReport, hex6, nearestReadable, slugify, tokenInfo, tokenToFix, THEME_FORMAT, tokenKeys,
  type ThemeFile, type TokenKey, type Tokens,
} from "../lib/theme-format";
import {
  CUSTOM, downloadTheme, findCustom, installTheme, loadCustomThemes, paintTokens,
  previewTheme, readShareLink, removeTheme, shareLink, useTheme,
} from "./theme-store";

const $ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector(sel) as T;
const $$ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) => Array.from(root.querySelectorAll(sel)) as T[];
const root = document.documentElement;
const starters: { id: string; name: string; kind: "light" | "dark"; tokens: Tokens }[] = JSON.parse($("#theme-starters").textContent!);

/** Shows a theme on the whole page without applying it (put back with previewTheme(null)). */
function paintPage(theme: ThemeFile) {
  root.dataset.themeKind = theme.kind;
  paintTokens(root, theme);
}

function setStatus(el: HTMLElement, text: string, tone: "ok" | "error" | "" = "") {
  el.textContent = text;
  el.hidden = !text;
  el.dataset.tone = tone;
}

// ---------- the builder ----------
const form = $<HTMLFormElement>("[data-studio]");
const startSel = $<HTMLSelectElement>("[data-start]", form);
const preview = $("[data-preview]");
const status = $("[data-studio-status]");
const tryBtn = $<HTMLButtonElement>("[data-try]");
let tokens: Tokens = { ...starters[0].tokens };
/** The id of the visitor's theme being edited, so saving updates it. */
let editing: string | null = null;
let trying = false;

const field = (name: string) => form.elements.namedItem(name) as HTMLInputElement;
const kind = () => (form.querySelector<HTMLInputElement>('input[name="kind"]:checked')?.value === "dark" ? "dark" : "light");

function scrimFor(t: Tokens, k: "light" | "dark") {
  if (k === "dark") return "rgba(0,0,0,.6)";
  const h = hex6(t.fg);
  return `rgba(${[1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).join(",")},.4)`;
}

function current(): ThemeFile {
  const name = field("name").value.trim() || "My theme";
  const k = kind();
  const t: ThemeFile = {
    format: THEME_FORMAT, version: 1, id: editing ?? slugify(name), name, kind: k,
    tokens: { ...tokens, scrim: scrimFor(tokens, k) },
  };
  const author = field("author").value.trim();
  const description = field("description").value.trim();
  if (author) t.author = author;
  if (description) t.description = description;
  return t;
}

function render() {
  const theme = current();
  for (const k of tokenKeys) {
    const c = form.querySelector<HTMLInputElement>(`[data-token="${k}"]`);
    const h = form.querySelector<HTMLInputElement>(`[data-hex="${k}"]`);
    if (c && c.value !== tokens[k]) c.value = tokens[k];
    if (h && document.activeElement !== h) h.value = tokens[k];
  }
  paintTokens(preview, theme);
  if (trying) paintPage(theme);
  const report = contrastReport(theme.tokens);
  const failing = report.filter((r) => !r.ok).length;
  $("[data-check-summary]").textContent = failing ? `${failing} to look at` : "All easy to read";
  const list = $("[data-checks]");
  list.replaceChildren(
    ...report.map((r) => {
      const li = document.createElement("li");
      li.dataset.ok = String(r.ok);
      const mark = document.createElement("span");
      mark.className = "check-mark";
      mark.textContent = r.ok ? "✓" : "!";
      mark.setAttribute("aria-hidden", "true");
      const label = document.createElement("span");
      label.textContent = r.label;
      const ratio = document.createElement("span");
      ratio.className = "small muted";
      ratio.textContent = `${r.ratio.toFixed(1)}:1${r.ok ? "" : ` · needs ${r.min}:1`}`;
      li.append(mark, label, ratio);
      if (!r.ok) {
        // One click to the nearest readable colour, same hue.
        const { change, against } = tokenToFix(r);
        const fixed = nearestReadable(tokens[change], tokens[against], r.min);
        if (fixed) {
          const b = document.createElement("button");
          b.type = "button";
          b.className = "btn btn-quiet btn-sm check-fix";
          b.textContent = "Fix";
          b.title = `Change ${tokenInfo[change].label.toLowerCase()} to ${fixed}`;
          b.setAttribute("aria-label", `Fix ${r.label.toLowerCase()}: change ${tokenInfo[change].label.toLowerCase()} to ${fixed}`);
          b.addEventListener("click", () => {
            tokens[change] = fixed;
            render();
            setStatus(status, `${tokenInfo[change].label} is now ${fixed}.`, "ok");
            ($('[data-checks] .check-fix') ?? $('[data-check-summary]'))?.focus?.();
          });
          li.append(b);
        }
      }
      return li;
    }),
  );
}

function load(t: { kind: "light" | "dark"; tokens: Tokens; name?: string; author?: string; description?: string }, editId: string | null) {
  tokens = Object.fromEntries(tokenKeys.map((k) => [k, k === "scrim" ? t.tokens[k] : hex6(t.tokens[k])])) as Tokens;
  editing = editId;
  form.querySelector<HTMLInputElement>(`input[name="kind"][value="${t.kind}"]`)!.checked = true;
  field("name").value = editId ? t.name ?? "" : "";
  field("author").value = editId ? t.author ?? "" : "";
  field("description").value = editId ? t.description ?? "" : "";
  setStatus(status, editId ? `Editing “${t.name}”. Saving updates it.` : "");
  render();
}

function fillStartOptions() {
  for (const g of $$("optgroup[data-own]", startSel)) g.replaceWith();
  const own = loadCustomThemes();
  if (!own.length) return;
  const group = document.createElement("optgroup");
  group.label = "Your themes";
  group.dataset.own = "";
  for (const t of own) group.append(new Option(t.name, CUSTOM + t.id));
  startSel.prepend(group);
}

startSel.addEventListener("change", () => {
  const own = findCustom(startSel.value);
  if (own) load(own, own.id);
  else load(starters.find((s) => s.id === startSel.value)!, null);
});
for (const c of $$<HTMLInputElement>("[data-token]", form))
  c.addEventListener("input", () => {
    tokens[c.dataset.token as TokenKey] = c.value;
    render();
  });
for (const h of $$<HTMLInputElement>("[data-hex]", form)) {
  h.addEventListener("input", () => {
    const v = h.value.trim().replace(/^([0-9a-f])/i, "#$1");
    if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v)) {
      tokens[h.dataset.hex as TokenKey] = hex6(v);
      h.removeAttribute("aria-invalid");
      render();
    } else h.setAttribute("aria-invalid", "true");
  });
  h.addEventListener("blur", () => {
    h.value = tokens[h.dataset.hex as TokenKey];
    h.removeAttribute("aria-invalid");
  });
}
form.addEventListener("change", (e) => {
  if ((e.target as HTMLInputElement).name === "kind") render();
});
form.addEventListener("input", (e) => {
  if (["name", "author", "description"].includes((e.target as HTMLInputElement).name)) render();
});

function stopTrying() {
  if (!trying) return;
  trying = false;
  tryBtn.setAttribute("aria-pressed", "false");
  previewTheme(null);
}
tryBtn.addEventListener("click", () => {
  if (trying) return stopTrying();
  trying = true;
  tryBtn.setAttribute("aria-pressed", "true");
  render();
});

form.addEventListener("submit", (e) => {
  e.preventDefault();
  if (!field("name").value.trim()) {
    field("name").focus();
    return setStatus(status, "Give your theme a name first.", "error");
  }
  const theme = current();
  const replacing = !editing && findCustom(CUSTOM + theme.id);
  stopTrying();
  installTheme(theme);
  useTheme(CUSTOM + theme.id);
  editing = theme.id;
  setStatus(status, `${replacing ? "Updated" : "Saved"} “${theme.name}” and switched to it. It's in the theme picker too.`, "ok");
});
$("[data-download]").addEventListener("click", () => downloadTheme(current()));
$("[data-share]").addEventListener("click", async () => {
  const link = shareLink(current());
  try {
    await navigator.clipboard.writeText(link);
    setStatus(status, "Link copied. Anyone who opens it can install your theme.", "ok");
  } catch {
    setStatus(status, link);
  }
});

// ---------- the visitor's own themes ----------
const ownList = $("[data-own-list]");
const ownEmpty = $("[data-own-empty]");

function miniArt(t: ThemeFile): HTMLElement {
  const art = document.createElement("span");
  art.className = "theme-card-art";
  art.setAttribute("aria-hidden", "true");
  art.style.background = t.tokens.bg;
  art.style.borderColor = t.tokens.line;
  const card = document.createElement("span");
  card.style.background = t.tokens.surface;
  card.style.borderColor = t.tokens.line;
  for (const [tag, c] of [["i", t.tokens.fg], ["i", t.tokens.muted], ["b", t.tokens.accent], ["b", t.tokens.accent2]] as const) {
    const el = document.createElement(tag);
    el.style.background = c;
    card.append(el);
  }
  art.append(card);
  return art;
}

function button(label: string, cls: string, onClick: () => void) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = cls;
  b.textContent = label;
  b.addEventListener("click", onClick);
  return b;
}

function renderOwn() {
  const own = loadCustomThemes();
  const applied = root.dataset.theme;
  ownEmpty.hidden = own.length > 0;
  ownList.replaceChildren(
    ...own.map((t) => {
      const li = document.createElement("li");
      li.className = "card theme-card";
      const text = document.createElement("div");
      text.className = "theme-card-text";
      const name = document.createElement("strong");
      name.textContent = t.name;
      const meta = document.createElement("span");
      meta.className = "muted small";
      meta.textContent = `${t.kind === "dark" ? "Dark" : "Light"}${t.author ? " · by " + t.author : ""}`;
      text.append(name, meta);
      const inUse = applied === CUSTOM + t.id;
      const actions = document.createElement("div");
      actions.className = "row";
      const use = button(inUse ? "In use" : "Use", "btn btn-accent btn-sm", () => useTheme(CUSTOM + t.id));
      use.setAttribute("aria-pressed", String(inUse));
      actions.append(
        use,
        button("Edit", "btn btn-quiet btn-sm", () => {
          load(t, t.id);
          fillStartOptions();
          startSel.value = CUSTOM + t.id;
          $("#make").scrollIntoView({ behavior: "smooth" });
        }),
        button("Download", "btn btn-quiet btn-sm", () => downloadTheme(t)),
        button("Remove", "btn btn-quiet btn-sm", () => {
          if (confirm(`Remove “${t.name}” from your themes?`)) removeTheme(t.id);
        }),
      );
      li.append(miniArt(t), text, actions);
      return li;
    }),
  );
  fillStartOptions();
}
document.addEventListener("hub:themes-changed", renderOwn);
document.addEventListener("hub:theme-applied", () => {
  renderOwn();
  markInstalled();
});

// ---------- installing from a file ----------
const importStatus = $("[data-import-status]");

function installChecked(raw: unknown, from: string) {
  const { theme, errors, warnings } = checkTheme(raw);
  if (!theme) {
    const notATheme = errors.some((e) => e.startsWith('"format"') || e.startsWith("This isn't"));
    const detail = notATheme ? "It isn't a hub theme file." : errors.slice(0, 2).join(" ") + (errors.length > 2 ? ` (and ${errors.length - 2} more)` : "");
    return setStatus(importStatus, `${from} can't be installed. ${detail}`, "error");
  }
  installTheme(theme);
  useTheme(CUSTOM + theme.id);
  setStatus(importStatus, `Installed “${theme.name}” and switched to it.${warnings.length ? " Heads up: some text in it is low contrast." : ""}`, "ok");
}

async function importFile(file: File) {
  if (file.size > 64 * 1024) return setStatus(importStatus, "That file is too big to be a theme.", "error");
  try {
    installChecked(JSON.parse(await file.text()), `“${file.name}”`);
  } catch {
    setStatus(importStatus, `“${file.name}” isn't a theme file (it isn't JSON).`, "error");
  }
}
const fileInput = $<HTMLInputElement>("[data-import]");
fileInput.addEventListener("change", () => {
  const f = fileInput.files?.[0];
  if (f) importFile(f);
  fileInput.value = "";
});
const yours = $("#yours-title").closest("section")!;
yours.addEventListener("dragover", (e) => {
  e.preventDefault();
  yours.classList.add("is-dragging");
});
yours.addEventListener("dragleave", () => yours.classList.remove("is-dragging"));
yours.addEventListener("drop", (e) => {
  e.preventDefault();
  yours.classList.remove("is-dragging");
  const f = e.dataTransfer?.files[0];
  if (f) importFile(f);
});

// ---------- a theme shared by link ----------
const shared = $("[data-shared]");
function clearHash() {
  history.replaceState(null, "", location.pathname + location.search);
}
function showShared() {
  const raw = readShareLink(location.hash);
  if (raw === undefined) return;
  const { theme, errors, warnings } = checkTheme(raw);
  if (!theme) {
    clearHash();
    return setStatus(importStatus, `That share link doesn't hold a theme the hub can use. ${errors[0] ?? ""}`, "error");
  }
  $("[data-shared-name]", shared).textContent = theme.name;
  $("[data-shared-note]", shared).textContent =
    `${theme.kind === "dark" ? "Dark" : "Light"}${theme.author ? " · by " + theme.author : ""}${theme.description ? " · " + theme.description : ""}` +
    (warnings.length ? " · some text is low contrast" : "");
  $$<HTMLElement>("[data-shared-swatches] span", shared).forEach((s, i) => {
    s.style.background = [theme.tokens.bg, theme.tokens.surface, theme.tokens.accent, theme.tokens.accent2, theme.tokens.fg][i];
  });
  shared.hidden = false;
  shared.onmouseenter = () => paintPage(theme);
  shared.onmouseleave = () => previewTheme(null);
  $("[data-shared-install]", shared).onclick = () => {
    installTheme(theme);
    useTheme(CUSTOM + theme.id);
    shared.hidden = true;
    clearHash();
    setStatus(importStatus, `Installed “${theme.name}” and switched to it.`, "ok");
  };
  $("[data-shared-edit]", shared).onclick = () => {
    load(theme, null);
    field("name").value = theme.name;
    field("author").value = theme.author ?? "";
    field("description").value = theme.description ?? "";
    render();
    shared.hidden = true;
    previewTheme(null);
    clearHash();
    $("#make").scrollIntoView({ behavior: "smooth" });
  };
  $("[data-shared-dismiss]", shared).onclick = () => {
    shared.hidden = true;
    previewTheme(null);
    clearHash();
  };
}
window.addEventListener("hashchange", showShared);

// ---------- community themes ----------
const communityCards = $$<HTMLElement>("[data-community]");
function markInstalled() {
  for (const card of communityCards) {
    const t = JSON.parse(card.dataset.community!) as ThemeFile;
    const b = $<HTMLButtonElement>("[data-install]", card);
    const installed = !!findCustom(CUSTOM + t.id);
    const inUse = root.dataset.theme === CUSTOM + t.id;
    b.textContent = inUse ? "In use" : installed ? "Use" : "Install";
  }
}
for (const card of communityCards) {
  const t = JSON.parse(card.dataset.community!) as ThemeFile;
  card.addEventListener("mouseenter", () => paintPage(t));
  card.addEventListener("mouseleave", () => previewTheme(null));
  card.addEventListener("focusin", () => paintPage(t));
  card.addEventListener("focusout", (e) => {
    if (!card.contains(e.relatedTarget as Node)) previewTheme(null);
  });
  // Remix: a copy in the studio, crediting the original.
  $("[data-remix]", card).addEventListener("click", () => {
    previewTheme(null);
    load(t, null);
    field("name").value = `${t.name} remix`.slice(0, 40);
    field("description").value = `Remix of ${t.name}${t.author ? " by " + t.author : ""}.`.slice(0, 200);
    render();
    setStatus(status, `Remixing “${t.name}”. Change anything, then save it as your own.`);
    $("#make").scrollIntoView({ behavior: "smooth" });
    field("name").focus({ preventScroll: true });
  });
  $("[data-install]", card).addEventListener("click", () => {
    if (!findCustom(CUSTOM + t.id)) installTheme(t);
    useTheme(CUSTOM + t.id);
  });
}

// ---------- start ----------
// Begin from the theme in use, so the studio opens on familiar colours.
const inUse = root.dataset.theme ?? "";
const ownInUse = findCustom(inUse);
renderOwn();
markInstalled();
if (ownInUse) {
  startSel.value = inUse;
  load(ownInUse, ownInUse.id);
} else {
  const s = starters.find((x) => x.id === inUse) ?? starters.find((x) => x.id === "daylight") ?? starters[0];
  startSel.value = s.id;
  load(s, null);
}
showShared();
