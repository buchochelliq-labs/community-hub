/**
 * Everything that makes the hub personal: theme, followed sections, saved
 * posts, reading progress, "new since your last visit", text size and the
 * Community checklist. All of it lives in the visitor's own browser
 * (localStorage, keys starting "hub:"); nothing is sent anywhere.
 */

import { CUSTOM, findCustom, loadCustomThemes, paintTokens } from "./theme-store";

// ---------- storage ----------
function load<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem("hub:" + key);
    return v === null ? fallback : (JSON.parse(v) as T);
  } catch {
    return fallback;
  }
}
function save(key: string, value: unknown) {
  try {
    localStorage.setItem("hub:" + key, JSON.stringify(value));
  } catch {
    /* private mode or storage full: the page still works, it just forgets */
  }
}
const $$ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) =>
  Array.from(root.querySelectorAll<T & Element>(sel)) as T[];
const root = document.documentElement;
const plural = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;

// ---------- theme ----------
// The inline script in Base.astro already applied the saved theme. It stores
// the plain id (not JSON) so that script can read it without parsing. Themes
// the visitor made or installed have ids "user:<id>" (see theme-store.ts).
const giscusThemes: Record<string, string> = (window as any).__hubGiscusThemes ?? {};
const builtInOptions = $$<HTMLButtonElement>(".theme-option");
const builtInNames = Object.fromEntries(builtInOptions.map((b) => [b.dataset.themeId!, b.querySelector(".theme-option-name")!.textContent!]));
const builtInKinds = Object.fromEntries(builtInOptions.map((b) => [b.dataset.themeId!, b.dataset.themeKind!]));
let appliedTheme = root.dataset.theme!;

const themeName = (id: string) => builtInNames[id] ?? findCustom(id)?.name ?? "Theme";
const systemDefault = () => (matchMedia("(prefers-color-scheme: dark)").matches ? "midnight" : "daylight");

/** Shows a theme without remembering it. Returns false for one that no longer exists. */
function showTheme(id: string): boolean {
  const own = findCustom(id);
  if (!own && !builtInKinds[id]) return false;
  const kind = own ? own.kind : builtInKinds[id];
  root.dataset.theme = id;
  root.dataset.themeKind = kind;
  paintTokens(root, own ?? null);
  const giscus = own ? (kind === "dark" ? "dark" : "light") : giscusThemes[id];
  const frame = document.querySelector<HTMLIFrameElement>("iframe.giscus-frame");
  frame?.contentWindow?.postMessage({ giscus: { setConfig: { theme: giscus ?? "preferred_color_scheme" } } }, "https://giscus.app");
  return true;
}
function applyTheme(id: string) {
  if (!showTheme(id)) return;
  appliedTheme = id;
  try {
    localStorage.setItem("hub:theme", id);
  } catch {}
  const name = themeName(id);
  for (const n of $$("[data-theme-name]")) n.textContent = name;
  for (const b of $$<HTMLButtonElement>(".theme-option")) b.setAttribute("aria-pressed", String(b.dataset.themeId === id));
  for (const b of $$<HTMLButtonElement>("[data-theme-open]")) b.setAttribute("aria-label", `Colour theme: ${name}. Change`);
  document.dispatchEvent(new CustomEvent("hub:theme-applied", { detail: id }));
}
applyTheme(appliedTheme);

// Other scripts (the Theme studio) apply, preview and change themes by event.
document.addEventListener("hub:apply-theme", (e) => applyTheme((e as CustomEvent<string>).detail));
document.addEventListener("hub:preview-theme", (e) => showTheme((e as CustomEvent<string | null>).detail ?? appliedTheme));
document.addEventListener("hub:themes-changed", () => {
  // The theme in use was removed: fall back to the default for the system setting.
  applyTheme(appliedTheme.startsWith(CUSTOM) && !findCustom(appliedTheme) ? systemDefault() : appliedTheme);
});
// Another tab changed the theme or the list.
window.addEventListener("storage", (e) => {
  if (e.key === "hub:theme" && e.newValue) applyTheme(e.newValue);
  if (e.key === "hub:customThemes") document.dispatchEvent(new CustomEvent("hub:themes-changed"));
});

// One-click theme buttons elsewhere on the page (the home page's "Make it yours").
const applyButtons = $$<HTMLButtonElement>("[data-apply-theme]");
const markApplyButtons = () => {
  for (const b of applyButtons) b.setAttribute("aria-pressed", String(b.dataset.applyTheme === appliedTheme));
};
for (const b of applyButtons) b.addEventListener("click", () => applyTheme(b.dataset.applyTheme!));
document.addEventListener("hub:theme-applied", markApplyButtons);
markApplyButtons();

const normalise = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

const dialog = document.querySelector<HTMLDialogElement>("#theme-dialog");
if (dialog) {
  const filter = dialog.querySelector<HTMLInputElement>("#theme-filter")!;
  const list = dialog.querySelector<HTMLUListElement>(".theme-list")!;
  const ownHeading = list.querySelector<HTMLElement>("[data-own-heading]")!;
  const ownEnd = list.querySelector<HTMLElement>("[data-own-end]")!;
  const empty = dialog.querySelector<HTMLElement>(".theme-empty")!;
  const options = () => $$<HTMLButtonElement>(".theme-option", list);
  const visible = () => options().filter((o) => !o.closest("li")!.hidden);

  // The visitor's own themes go at the top, rebuilt each time the picker opens.
  const template = builtInOptions[0];
  function renderOwn() {
    for (const li of $$("li[data-own]", list)) li.replaceWith();
    const own = loadCustomThemes();
    ownHeading.hidden = ownEnd.hidden = own.length === 0;
    for (const t of own) {
      const b = template.cloneNode(true) as HTMLButtonElement;
      b.dataset.themeId = CUSTOM + t.id;
      b.dataset.themeKind = t.kind;
      b.dataset.search = normalise(`${t.name} ${t.kind} yours ${t.author ?? ""}`);
      const sw = $$<HTMLElement>(".swatches > span", b);
      [t.tokens.bg, t.tokens.surface, t.tokens.accent, t.tokens.accent2, t.tokens.fg].forEach((c, i) => {
        if (sw[i]) sw[i].style.background = c;
      });
      b.querySelector(".theme-option-name")!.textContent = t.name;
      b.querySelector(".theme-option-kind")!.textContent = `${t.kind === "dark" ? "Dark" : "Light"} · ${t.author ? "by " + t.author : "yours"}`;
      b.setAttribute("aria-pressed", String(b.dataset.themeId === appliedTheme));
      const li = document.createElement("li");
      li.dataset.own = "";
      li.append(b);
      ownEnd.before(li);
    }
  }

  for (const b of $$("[data-theme-open]"))
    b.addEventListener("click", () => {
      renderOwn();
      filter.value = "";
      filter.dispatchEvent(new Event("input"));
      dialog.showModal();
      options().find((o) => o.dataset.themeId === appliedTheme)?.focus();
    });
  // Closing without choosing puts the applied theme back.
  dialog.addEventListener("cancel", () => showTheme(appliedTheme));
  dialog.addEventListener("close", () => showTheme(appliedTheme));
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog) dialog.close(); // the backdrop
  });
  dialog.querySelector("[data-theme-close]")?.addEventListener("click", () => dialog.close());
  list.addEventListener("mouseleave", () => showTheme(appliedTheme));

  const optionOf = (e: Event) => (e.target as Element).closest<HTMLButtonElement>(".theme-option");
  list.addEventListener("mouseover", (e) => {
    const o = optionOf(e);
    if (o) showTheme(o.dataset.themeId!);
  });
  list.addEventListener("focusin", (e) => {
    const o = optionOf(e);
    if (o) showTheme(o.dataset.themeId!);
  });
  list.addEventListener("click", (e) => {
    const o = optionOf(e);
    if (!o) return;
    applyTheme(o.dataset.themeId!);
    dialog.close();
  });
  filter.addEventListener("input", () => {
    const q = normalise(filter.value.trim());
    for (const o of options()) o.closest("li")!.hidden = !o.dataset.search!.includes(q);
    ownHeading.hidden = ownEnd.hidden = !visible().some((o) => o.dataset.themeId!.startsWith(CUSTOM));
    empty.hidden = visible().length > 0;
  });
  filter.addEventListener("keydown", (e) => {
    const first = visible()[0];
    if (e.key === "ArrowDown" && first) {
      e.preventDefault();
      first.focus();
    } else if (e.key === "Enter" && first) {
      e.preventDefault();
      first.click();
    }
  });
  list.addEventListener("keydown", (e) => {
    const ev = e as KeyboardEvent;
    if (ev.key !== "ArrowDown" && ev.key !== "ArrowUp") return;
    ev.preventDefault();
    const shown = visible();
    const i = shown.indexOf(document.activeElement as HTMLButtonElement);
    if (ev.key === "ArrowUp" && i <= 0) return filter.focus();
    shown[Math.min(shown.length - 1, Math.max(0, i + (ev.key === "ArrowDown" ? 1 : -1)))]?.focus();
  });
}

// ---------- "/" opens search ----------
document.addEventListener("keydown", (e) => {
  if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
  const t = e.target as HTMLElement;
  if (t.closest("input, textarea, select, [contenteditable]") || dialog?.open) return;
  e.preventDefault();
  const box = document.querySelector<HTMLInputElement>(".pagefind-ui__search-input");
  if (box) box.focus();
  else location.href = "/search/";
});

// ---------- new since your last visit ----------
// The baseline is the previous visit's time, kept for the whole browser
// session so it doesn't reset as the visitor moves between pages.
let since: number | null = null;
try {
  const kept = sessionStorage.getItem("hub:since");
  if (kept !== null) since = kept === "first" ? null : Number(kept);
  else {
    const last = load<number | null>("lastVisit", null);
    since = last;
    sessionStorage.setItem("hub:since", last === null ? "first" : String(last));
  }
} catch {}
save("lastVisit", Date.now());

const cards = $$("[data-post-id]");
const fresh = since === null ? [] : cards.filter((c) => Number(c.dataset.postTime) > since!);
for (const c of fresh) c.classList.add("is-new");
const greet = document.querySelector<HTMLElement>("[data-greeting]");
if (greet) {
  const newPosts = since === null ? 0 : countNewPosts(since);
  const variant = since === null ? "first" : newPosts > 0 ? "new" : "back";
  for (const v of $$("[data-greet]", greet)) v.hidden = v.dataset.greet !== variant;
  const n = greet.querySelector("[data-new-count]");
  if (n) n.textContent = `${newPosts} new`;
}
/** Posts newer than `t`, from the list the home page embeds of every post's date. */
function countNewPosts(t: number): number {
  const times: number[] = JSON.parse(document.querySelector("#post-times")?.textContent ?? "[]");
  return times.filter((x) => x > t).length;
}

// ---------- follow ----------
let follows = load<string[]>("follow", []);
function renderFollows() {
  for (const b of $$<HTMLButtonElement>("[data-follow]")) {
    const on = follows.includes(b.dataset.follow!);
    b.setAttribute("aria-pressed", String(on));
    const label = b.querySelector("[data-follow-label]");
    if (label) label.textContent = (on ? "Following " : "Follow ") + b.dataset.followName;
  }
  const note = document.querySelector("[data-follow-note]");
  if (note)
    note.textContent = follows.length
      ? `Following ${follows.length}. The Following filter shows just these.`
      : "Pick a few, then use the Following filter.";
  renderChecklist();
  applyFilter();
}
for (const b of $$<HTMLButtonElement>("[data-follow]"))
  b.addEventListener("click", () => {
    const k = b.dataset.follow!;
    follows = follows.includes(k) ? follows.filter((x) => x !== k) : [...follows, k];
    save("follow", follows);
    renderFollows();
  });

// ---------- feed filter ----------
let filter = "all";
function applyFilter() {
  const feed = document.querySelector("[data-feed]");
  if (!feed) return;
  let shown = 0;
  for (const c of $$("[data-post-id]", feed)) {
    const s = c.dataset.postSection!;
    const ok = filter === "all" || (filter === "following" ? follows.includes(s) : s === filter);
    c.closest("li")!.hidden = !ok;
    if (ok) shown++;
  }
  for (const b of $$<HTMLButtonElement>("[data-filter]")) b.setAttribute("aria-pressed", String(b.dataset.filter === filter));
  const empty = document.querySelector<HTMLElement>("[data-feed-empty]");
  if (empty) {
    empty.hidden = shown > 0;
    empty.textContent =
      filter === "following" && follows.length === 0
        ? "You're not following any sections yet. Pick some above and their posts will show here."
        : "Nothing here yet. Follow this section and it'll be in your Following feed when something lands.";
  }
}
for (const b of $$<HTMLButtonElement>("[data-filter]"))
  b.addEventListener("click", () => {
    filter = b.dataset.filter!;
    applyFilter();
  });

// ---------- saved for later ----------
type Saved = Record<string, { title: string; url: string; at: number }>;
let saved = load<Saved>("saved", {});
function renderSaves() {
  for (const b of $$<HTMLButtonElement>("[data-save]")) {
    const on = !!saved[b.dataset.save!];
    b.setAttribute("aria-pressed", String(on));
    b.setAttribute("aria-label", `${on ? "Saved" : "Save for later"}: ${b.dataset.title}`);
    b.title = on ? "Saved. Click to remove" : "Save for later";
  }
}
for (const b of $$<HTMLButtonElement>("[data-save]"))
  b.addEventListener("click", () => {
    const id = b.dataset.save!;
    if (saved[id]) delete saved[id];
    else saved[id] = { title: b.dataset.title!, url: b.dataset.url!, at: Date.now() };
    save("saved", saved);
    renderSaves();
  });

// ---------- reading progress ----------
type Progress = Record<string, { title: string; url: string; pct: number; heading?: string; at: number }>;
const article = document.querySelector<HTMLElement>("[data-track-progress]");
const bar = document.querySelector<HTMLElement>("[data-read-bar]");
if (article) {
  const id = article.dataset.trackProgress!;
  const headings = $$<HTMLHeadingElement>(".prose h2", article);
  let queued = false;
  let lastSaved = 0;
  const RESUME = "#continue-reading";
  // Arriving from "Continue reading": scroll back to where they were, then
  // drop the marker so a reload or a shared link starts at the top.
  const resumeFrom = location.hash === RESUME ? load<Progress>("progress", {})[id] : undefined;
  if (location.hash === RESUME) history.replaceState(null, "", location.pathname + location.search);
  if (resumeFrom) {
    const r = article.getBoundingClientRect();
    const total = r.height - innerHeight;
    if (total > 0) scrollTo({ top: scrollY + r.top + (total * resumeFrom.pct) / 100, behavior: "instant" as ScrollBehavior });
  }
  const update = (initial = false) => {
    queued = false;
    const r = article.getBoundingClientRect();
    const total = r.height - innerHeight;
    const pct = Math.round(Math.min(1, Math.max(0, total > 0 ? -r.top / total : 1)) * 100);
    if (bar) bar.style.transform = `scaleX(${pct / 100})`;
    if (Date.now() - lastSaved < 1000 && pct < 100) return;
    lastSaved = Date.now();
    const heading = headings.filter((h) => h.getBoundingClientRect().top < innerHeight / 3).pop()?.textContent?.trim();
    const all = load<Progress>("progress", {});
    // Opening a post you've read before mustn't wipe your place: only
    // scrolling records progress for it.
    if (initial && all[id]) return;
    all[id] = { title: article.dataset.title!, url: location.pathname, pct, heading, at: Date.now() };
    // Keep the 20 most recent.
    const keep = Object.entries(all).sort((a, b) => b[1].at - a[1].at).slice(0, 20);
    save("progress", Object.fromEntries(keep));
  };
  addEventListener("scroll", () => {
    if (!queued) {
      queued = true;
      requestAnimationFrame(() => update());
    }
  }, { passive: true });
  update(true);
}

// Home: pick up where you left off, else your reading list, else the default card.
const cont = document.querySelector<HTMLElement>("[data-continue]");
if (cont) {
  const inProgress = Object.values(load<Progress>("progress", {}))
    .filter((p) => p.pct >= 5 && p.pct < 95)
    .sort((a, b) => b.at - a.at)[0];
  const list = Object.values(saved).sort((a, b) => b.at - a.at);
  const show = (name: string) => {
    for (const v of $$("[data-variant]", cont)) v.hidden = v.dataset.variant !== name;
  };
  if (inProgress) {
    const v = cont.querySelector<HTMLElement>('[data-variant="progress"]')!;
    (v as HTMLAnchorElement).href = inProgress.url + "#continue-reading";
    v.querySelector("[data-slot=title]")!.textContent = inProgress.title;
    v.querySelector("[data-slot=where]")!.textContent = inProgress.heading
      ? `You stopped at “${inProgress.heading}”`
      : `${inProgress.pct}% read`;
    v.querySelector<HTMLElement>("[data-slot=bar]")!.style.width = `${inProgress.pct}%`;
    show("progress");
  } else if (list.length) {
    const v = cont.querySelector<HTMLElement>('[data-variant="saved"]')!;
    v.querySelector("[data-slot=count]")!.textContent = plural(list.length, "post");
    const ul = v.querySelector("ul")!;
    ul.replaceChildren(
      ...list.slice(0, 3).map((s) => {
        const li = document.createElement("li");
        const a = document.createElement("a");
        a.href = s.url;
        a.textContent = s.title;
        li.append(a);
        return li;
      }),
    );
    show("saved");
  }
}

// ---------- text size ----------
function renderTextSize() {
  const z = root.dataset.textSize ?? "m";
  for (const b of $$<HTMLButtonElement>("[data-text-size]")) b.setAttribute("aria-pressed", String(b.dataset.textSize === z));
}
for (const b of $$<HTMLButtonElement>("[data-text-size]"))
  b.addEventListener("click", () => {
    root.dataset.textSize = b.dataset.textSize!;
    try {
      localStorage.setItem("hub:textSize", b.dataset.textSize!);
    } catch {}
    renderTextSize();
  });
renderTextSize();

// ---------- copy link ----------
for (const b of $$<HTMLButtonElement>("[data-copy-link]"))
  b.addEventListener("click", async () => {
    const url = b.dataset.copyLink || location.href;
    try {
      await navigator.clipboard.writeText(url);
      b.setAttribute("aria-label", "Link copied");
      b.classList.add("is-done");
      setTimeout(() => {
        b.setAttribute("aria-label", "Copy link");
        b.classList.remove("is-done");
      }, 2000);
    } catch {
      prompt("Copy this link:", url);
    }
  });

// ---------- weekly digest ----------
for (const f of $$<HTMLFormElement>("[data-digest-form]"))
  f.addEventListener("submit", () => {
    // The form posts to the email service in a new tab; this page says thanks.
    save("digest", true);
    setTimeout(() => {
      f.hidden = true;
      const thanks = f.parentElement?.querySelector<HTMLElement>("[data-digest-thanks]");
      if (thanks) thanks.hidden = false;
      renderChecklist();
    });
  });

// ---------- Community: your first week ----------
function renderChecklist() {
  const box = document.querySelector<HTMLElement>("[data-checklist]");
  if (!box) return;
  const manual = load<Record<string, boolean>>("checklist", {});
  const auto: Record<string, boolean> = { follow: follows.length > 0, digest: load("digest", false) };
  const steps = $$<HTMLButtonElement>("[data-step]", box);
  let n = 0;
  for (const s of steps) {
    const k = s.dataset.step!;
    const done = !!(manual[k] || auto[k]);
    if (done) n++;
    s.setAttribute("aria-pressed", String(done));
  }
  box.querySelector<HTMLElement>("[data-checklist-bar]")!.style.width = `${Math.round((n / steps.length) * 100)}%`;
  box.querySelector("[data-checklist-text]")!.textContent =
    n === steps.length ? "All done. Welcome in!" : `${n} of ${steps.length} done`;
}
for (const s of $$<HTMLButtonElement>("[data-step]"))
  s.addEventListener("click", () => {
    const manual = load<Record<string, boolean>>("checklist", {});
    manual[s.dataset.step!] = s.getAttribute("aria-pressed") !== "true";
    save("checklist", manual);
    renderChecklist();
  });
for (const a of $$<HTMLAnchorElement>("[data-marks-step]"))
  a.addEventListener("click", () => {
    const manual = load<Record<string, boolean>>("checklist", {});
    manual[a.dataset.marksStep!] = true;
    save("checklist", manual);
  });

// ---------- comments (giscus) ----------
// Loaded only when the comments come near the screen.
const giscus = document.querySelector<HTMLElement>("[data-giscus]");
if (giscus) {
  const io = new IntersectionObserver((entries) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    io.disconnect();
    const s = document.createElement("script");
    s.src = "https://giscus.app/client.js";
    s.async = true;
    s.crossOrigin = "anonymous";
    const d = giscus.dataset;
    const attrs: Record<string, string> = {
      repo: d.repo!, "repo-id": d.repoId!, category: d.category!, "category-id": d.categoryId!,
      mapping: "pathname", strict: "1", "reactions-enabled": "1", "emit-metadata": "0",
      "input-position": "top", lang: "en", loading: "lazy",
      theme: giscusThemes[appliedTheme] ?? "preferred_color_scheme",
    };
    for (const [k, v] of Object.entries(attrs)) s.setAttribute("data-" + k, v);
    giscus.append(s);
  }, { rootMargin: "600px" });
  io.observe(giscus);
}

renderFollows();
renderSaves();
renderChecklist();
