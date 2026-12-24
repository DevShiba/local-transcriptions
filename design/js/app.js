// The app around the picture: the words in the sky, the row of recordings, moving between screens, menus and questions.
"use strict";
{
  const L = window.LT, { S, DO, $, lim, calm, art } = L;
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const clock = (ms) => `${Math.floor(ms / 6e4)}:${String(Math.floor(ms / 1e3) % 60).padStart(2, "0")}`;
  const title = (s) => esc(s).replace(/[^\s-]+(?:-[^\s-]+)+/g, '<span class="whole">$&</span>');
  const many = (n, w) => `${n} ${n === 1 ? w : w.endsWith("y") ? `${w.slice(0, -1)}ies` : `${w}s`}`;
  const long = (r) => (r.dur < 6e4 ? `${Math.round(r.dur / 1e3)} seconds` : many(Math.round(r.dur / 6e4), "minute"));
  const about = (r) => `${long(r)}${r.voices.length > 1 ? `, ${many(r.voices.length, "voice")}` : ""}. ${r.when}.`;
  const LANG = { en: "English", pt: "Portuguese", de: "German", es: "Spanish", auto: "Not known" };
  const all = window.SAMPLES.map((r) => ({ ...r, segs: r.segs || [], voices: [...r.voices], tags: [...r.tags], tr: {}, dur: r.segs?.length ? r.segs.at(-1)[1] + 1500 : 0, place: window.LANDS[r.id] }));
  all.find((r) => r.id === "cinema").tr = { Portuguese: window.SAMPLES.find((r) => r.id === "cinema").tr.Portuguese };
  Object.assign(L, { esc, clock, title, many, long, about, LANG, list: all.filter((r) => !r.incoming), coming: all.find((r) => r.incoming), cur: all[0], ready: (id) => window.SAMPLES.find((r) => r.id === id)?.tr || {} });

  const svg = (d, box = 18) => `<svg viewBox="0 0 ${box} ${box}" aria-hidden="true">${d}</svg>`;
  const ICON = (L.ICON = {
    play: svg('<path d="M3 2.600c0-1.200 1.200-1.800 2.200-1.200l10 6.200c1 .6 1 2.200 0 2.800l-10 6.200c-1 .6-2.200 0-2.200-1.200z"/>'), pause: svg('<rect x="2.500" y="1" width="4.600" height="16" rx="1.500"/><rect x="10.900" y="1" width="4.600" height="16" rx="1.500"/>'),
    more: svg('<circle cx="3" cy="9" r="1.900"/><circle cx="9" cy="9" r="1.900"/><circle cx="15" cy="9" r="1.900"/>'),
    loud: svg('<path d="M1 6.500h3.200L8.500 3v12l-4.300-3.500H1z"/><path class="ln" d="M11.200 6.300a4 4 0 0 1 0 5.400M13.500 4a7.200 7.200 0 0 1 0 10"/>'), mute: svg('<path d="M1 6.500h3.200L8.500 3v12l-4.300-3.500H1z"/><path class="ln" d="M11.500 6.500l5 5M16.500 6.500l-5 5"/>'),
    up: svg('<path class="ln" d="M4 11.500l5-5 5 5"/>'), down: svg('<path class="ln" d="M4 6.500l5 5 5-5"/>'), close: svg('<path class="ln" d="M4 4l10 10M14 4L4 14"/>'),
  });
  const pill = (L.pill = (does, text, line, more = "") => `<button type="button" class="pill${line ? " line" : ""}" data-do="${does}"${more}>${text}</button>`);
  const options = (L.options = (list, on) => list.map((x) => { const [v, t] = Array.isArray(x) ? x : [x, x]; return `<option value="${esc(v)}"${v === on ? " selected" : ""}>${esc(t)}</option>`; }).join(""));

  /* Playing */
  S.loud = 0.8;
  L.tick = (dt) => {
    if (S.play) { S.ms += dt * 1000; if (S.ms >= L.cur.dur) { S.play = false; S.ms = 0; draw(); } else words(); }
    L.work?.(dt);
  };
  const heard = (r) => r?.segs.length > 0 && !r.noaudio;
  L.player = (full) => `<div class="go"><input id="seek" type="range" min="0" max="${Math.round(L.cur.dur)}" aria-label="Position"><span id="time"></span>${full ? `<button type="button" class="icon" data-do="mute" aria-label="${S.loud ? "Turn the sound off" : "Turn the sound on"}">${S.loud ? ICON.loud : ICON.mute}</button><input id="loud" type="range" min="0" max="1" step="0.05" value="${S.loud}" style="--p:${S.loud * 100}%" aria-label="Loudness">` : ""}</div>`;
  L.playButton = () => pill("play", S.play ? `${ICON.pause}Pause` : `${ICON.play}Play`);
  function words() {
    const r = L.cur; if (!r.segs.length) return; const i = Math.max(0, r.segs.findLastIndex((g) => S.ms >= g[0] - 80)), g = r.segs[i];
    if (i !== S.phrase) {
      S.phrase = i; const q = $("#line");
      if (q) { q.textContent = g[2]; q.classList.remove("in"); void q.offsetWidth; q.classList.add("in"); $("#who").textContent = r.voices[g[3]] || r.title; }
      L.follow?.(i);
    }
    const s = $("#seek"); if (s) { s.value = S.ms; s.style.setProperty("--p", `${(S.ms / r.dur) * 100}%`); $("#time").textContent = `${clock(S.ms)} of ${clock(r.dur)}`; }
  }

  /* Words in the sky */
  function say(first) {
    const r = L.cur, el = $("#say"), more = `<button type="button" class="pill line dots" data-do="more" aria-label="More for this recording" aria-haspopup="menu">${ICON.more}</button>`, read = pill("read", "Read the text", heard(r));
    el.className = S.view; S.phrase = -1;
    if (S.view === "job") el.innerHTML = `<h1>${title(S.job.title)}</h1><p class="meta" id="pct"></p>`;
    else if (S.view === "new") el.innerHTML = L.newForm();
    else if (S.view !== "main") el.innerHTML = "";
    else if (!r) el.innerHTML = `<h1>Nothing here yet</h1><p class="meta">Your first recording will get a place of its own.</p><div class="do">${pill("new", "New recording")}</div>`;
    else if (r.failed) el.innerHTML = `<h1>${title(r.title)}</h1><p class="meta">${esc(r.failed)}</p><div class="do">${pill("again", "Try again")}${more}</div>`;
    else if (S.play || S.ms > 0) el.innerHTML = `<p class="who" id="who"></p><blockquote id="line"></blockquote><div class="do">${L.playButton()}${read}${more}</div>${L.player()}`;
    else el.innerHTML = `<h1>${title(r.title)}</h1><p class="meta">${esc(about(r))}${r.noaudio ? " The sound was removed." : ""}</p><div class="do">${heard(r) ? L.playButton() : ""}${read}${more}</div>`;
    if (first) el.classList.add("show"); if (S.view === "main" && r) words(); L.job?.();
  }

  /* Screens. The landscape stays; everything to read or fill in is one page beside it. */
  const PAGES = ["text", "sums", "settings"];
  /** Which place to show, and how light it is there. */
  const target = () => { const r = L.view?.() || L.cur; if (S.view === "job") return [L.coming.place, art.made()]; if (S.view === "new") return [L.coming.place, art.NIGHT]; return r ? [r.place, 1] : [window.LANDS.cinema, art.NIGHT]; };
  function draw(first) {
    const page = PAGES.includes(S.view), el = $("#page"), was = el.dataset.view, top = $("#sheet")?.scrollTop || 0; document.body.dataset.view = S.view; document.body.classList.toggle("paged", page); say(first);
    el.hidden = !page; el.dataset.view = page ? S.view : ""; el.classList.toggle("wide", S.view === "text" && !S.edit && S.show === "both");
    if (page) { const [bar, body, foot] = { text: L.text, sums: L.sums, settings: L.settings }[S.view](); el.innerHTML = `<header id="bar">${bar}</header><div id="sheet" tabindex="-1">${body}</div>${foot ? `<footer id="foot">${foot}</footer>` : ""}`; if (was === S.view && !first) $("#sheet").scrollTop = top; if (S.view === "text") { L.opened?.(); words(); } }
    $("#find").hidden = S.view !== "find"; if (S.view === "find") L.gallery(first);
    L.fill(); shelf(); art.again();
  }
  L.rehang = () => art.hang(...target());
  let turn = 0;
  async function go(view, then) {
    if (S.edit && !(await L.leaveEdit())) return; menu();
    const same = view === S.view; if (view !== "main" && view !== "text") S.play = false;
    clearTimeout(turn); then?.(); S.view = view; S.finding = null; if (view !== "text") S.show = "original"; const [place, day] = target(), moves = place !== art.A.place; art.hang(place, day);
    if (calm() || same || !moves || view === "find" || PAGES.includes(view)) { $("#say").classList.remove("off"); draw(true); return; }
    $("#say").classList.add("off"); $("#page").hidden = true; $("#find").hidden = true; document.body.dataset.view = view; document.body.classList.remove("paged"); shelf(); turn = setTimeout(() => { $("#say").classList.remove("off"); draw(true); }, 700);
  }
  const pick = (r, view = r.failed || S.view !== "text" ? "main" : "text", ms = 0) => { if (r === L.cur && view === S.view && !ms) return; return go(view, () => { S.play = false; S.ms = ms; L.cur = r; }); };

  /* The row of recordings */
  function shelf() {
    const slim = S.view === "find" || S.view === "new" || (S.view === "job" && !L.list.length), row = $("#row"), y = row.scrollLeft; $("#shelf").classList.toggle("slim", slim);
    const card = (r, job) => { const b = document.createElement("button"), t = document.createElement("span"), on = job ? S.view === "job" : r === L.cur && S.view !== "job" && S.view !== "new"; b.type = "button"; b.dataset.id = job ? "job" : r.id; if (on) b.setAttribute("aria-current", "true"); t.textContent = job ? S.job.title : r.title; b.title = t.textContent; b.append(slim ? art.twin(r) : art.thumb(r), t); return b; };
    row.replaceChildren(...(S.job && S.view !== "new" ? [card(L.coming, true)] : []), ...(slim ? [L.cur].filter(Boolean) : L.list).map((r) => card(r))); if (S.job) L.job();
    row.scrollLeft = y; const on = !slim && row.querySelector("[aria-current]"); if (on) { const a = on.offsetLeft - row.offsetLeft, end = a + on.offsetWidth + 54; if (a < y || end > y + row.clientWidth) row.scrollLeft = a < y ? a - 30 : end - row.clientWidth; }
    $("#new b").textContent = S.job ? "Working" : "New"; $("#new span").textContent = S.job ? "One recording at a time" : "Drop a file or paste a link";
    for (const b of document.querySelectorAll("#places button")) if (b.dataset.do === S.view) b.setAttribute("aria-current", "true"); else b.removeAttribute("aria-current");
  }

  /* Menus and questions */
  function menu(from, items) {
    const old = $("#menu"); if (old) { const back = old.from; old.remove(); if (!from) back?.focus({ preventScroll: true }); if (from === back) return; } if (!from) return;
    const m = document.createElement("div"), box = from.getBoundingClientRect(); m.id = "menu"; m.role = "menu"; m.from = from; m.className = from.closest("#page") ? "onpage" : "onwall";
    m.innerHTML = items.filter(Boolean).map(([text, does, arg]) => (text === "-" ? "<hr>" : `<button type="button" role="menuitem" data-do="${does}"${arg ? ` data-arg="${esc(arg)}"` : ""}>${esc(text)}</button>`)).join(""); document.body.append(m);
    m.style.left = `${lim(box.left, 10, innerWidth - m.offsetWidth - 10)}px`; m.style.top = `${box.bottom + m.offsetHeight + 16 > innerHeight ? Math.max(10, box.top - m.offsetHeight - 8) : box.bottom + 8}px`; m.querySelector("button").focus({ preventScroll: true });
  }
  /** Asks something in a sheet. Resolves to the name of the pressed button, or "" when closed. */
  L.ask = (html, buttons, set) => new Promise((done) => {
    menu(); const d = document.createElement("dialog"); d.innerHTML = `<form method="dialog">${html}<div class="do">${buttons.map(([v, t], i) => `<button class="pill${i ? " line" : ""}" value="${v}">${esc(t)}</button>`).join("")}</div></form>`; document.body.append(d); set?.(d);
    d.addEventListener("click", (e) => { if (e.target === d) d.close(""); }); d.addEventListener("close", () => { d.remove(); done(d.returnValue); }); d.returnValue = ""; d.showModal();
  });
  const sure = (L.sure = async (head, text, yes) => (await L.ask(`<h2>${esc(head)}</h2><p>${esc(text)}</p>`, [["yes", yes], ["", "Keep it"]])) === "yes");
  /** Shows for a moment on the button itself that it worked. */
  L.did = (b, text) => { if (!b) return; const was = b.innerHTML; b.textContent = text; b.disabled = true; setTimeout(() => { b.innerHTML = was; b.disabled = false; }, 1400); };
  L.store = async (text, b) => { try { await navigator.clipboard.writeText(text); L.did(b, "Copied"); } catch { L.did(b, "Not allowed here"); } };

  L.moreItems = () => { const r = L.cur, t = r.segs.length > 0; return [t && ["Save as a file", "save"], t && ["Summarize", "summarize"], ["Rename", "rename"], ["Tags", "tags"], ["-"], [r.failed ? "Try again" : "Transcribe again", "again"], heard(r) && ["Remove the sound", "unsound"], ["Delete", "remove"]]; };
  Object.assign(DO, {
    play() { if (!L.cur || !heard(L.cur)) return; S.play = !S.play; const top = $("#sheet")?.scrollTop; draw(); if (top != null) $("#sheet").scrollTop = top; },
    mute() { S.was = S.loud || S.was; S.loud = S.loud ? 0 : S.was; const b = $("[data-do=mute]"); b.innerHTML = S.loud ? ICON.loud : ICON.mute; b.ariaLabel = S.loud ? "Turn the sound off" : "Turn the sound on"; const l = $("#loud"); l.value = S.loud; l.style.setProperty("--p", `${S.loud * 100}%`); },
    read: () => go("text"), main: () => go("main"), find: () => go(S.view === "find" ? "main" : "find"), sums: () => go(S.view === "sums" ? "main" : "sums"), settings: () => go(S.view === "settings" ? "main" : "settings"),
    new: () => go(S.job ? "job" : "new"),
    more: (b) => menu(b, L.moreItems()),
    async rename() { const r = L.cur; let f; if ((await L.ask(`<h2>Rename</h2><input class="field" value="${esc(r.title)}" aria-label="Name" maxlength="120">`, [["yes", "Rename"], ["", "Cancel"]], (d) => { f = d.querySelector("input"); setTimeout(() => f.select()); })) === "yes" && f.value.trim()) { r.title = f.value.trim(); draw(); } },
    async tags() {
      const r = L.cur, known = [...new Set(L.list.flatMap((x) => x.tags))].sort(), on = new Set(r.tags); let f;
      const v = await L.ask(`<h2>Tags</h2><div class="picks">${known.map((t) => `<label><input type="checkbox" value="${esc(t)}"${on.has(t) ? " checked" : ""}><span>${esc(t)}</span></label>`).join("")}</div><input class="field" placeholder="Add a new tag" aria-label="New tag" maxlength="40">`, [["yes", "Save"], ["", "Cancel"]], (d) => { f = d; });
      if (v === "yes") { r.tags = [...f.querySelectorAll(":checked")].map((x) => x.value); const n = f.querySelector(".field").value.trim(); if (n && !r.tags.includes(n)) r.tags.push(n); draw(); }
    },
    async unsound() { const r = L.cur; if (await sure("Remove the sound?", "The copy this app keeps for playing goes away and frees space. The text stays, and so does your original file.", "Remove the sound")) { r.noaudio = true; S.play = false; S.ms = 0; draw(true); } },
    async remove() {
      const r = L.cur, n = (window.SUMMARIES || []).filter((s) => s.recs[0] === r.id).length, extra = [n && many(n, "summary"), Object.keys(r.tr).length && many(Object.keys(r.tr).length, "translation")].filter(Boolean).join(" and ");
      if (await sure(`Delete “${r.title}”?`, `The text${extra ? `, with its ${extra},` : ""} is deleted for good. Your original file is not touched.`, "Delete")) { const i = L.list.indexOf(r); L.list.splice(i, 1); window.SUMMARIES = window.SUMMARIES.filter((s) => s.recs[0] !== r.id); go("main", () => { S.play = false; S.ms = 0; L.cur = L.list[Math.min(i, L.list.length - 1)]; }); }
    },
    async removeAll() { if (await sure(`Delete all ${many(L.list.length, "recording")}?`, "Every text, summary and translation is deleted for good. Your original files are not touched.", "Delete everything")) { L.list.length = 0; window.SUMMARIES = []; go("main", () => { L.cur = undefined; }); } },
    again: () => go("new", () => L.prefill(L.cur)),
  });

  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-do], [data-id], [data-i]"), m = $("#menu"); if (m && !m.contains(e.target) && !(b && m.from === b)) menu();
    if (!b || b.disabled) return;
    if (b.dataset.do) { if (m?.contains(b)) menu(); DO[b.dataset.do](b, b.dataset.arg); return; }
    if (b.dataset.id) { if (b.dataset.id === "job") go("job"); else pick(L.list.find((r) => r.id === b.dataset.id), S.view === "sums" || S.view === "settings" ? "main" : undefined); return; }
    if (S.edit) return; const ms = L.cur.segs[b.dataset.i][0]; if (S.view !== "text" || !heard(L.cur) || String(getSelection())) return; S.ms = ms; if (S.play) words(); else { S.play = true; draw(); }
  });
  document.addEventListener("input", (e) => {
    const t = e.target; if (t.id === "seek") { S.ms = +t.value; words(); art.again(); } if (t.id === "loud") { S.loud = +t.value; t.style.setProperty("--p", `${S.loud * 100}%`); $("[data-do=mute]").innerHTML = S.loud ? ICON.loud : ICON.mute; }
    if (t.dataset.set) L.set?.(t);
  });
  document.addEventListener("keydown", (e) => {
    const m = $("#menu"), typing = e.target.closest("input:not([type=range]), textarea, select, [contenteditable]"); if ($("dialog[open]")) return;
    if (m) { const b = [...m.querySelectorAll("button")], i = b.indexOf(document.activeElement); if (e.key === "Escape") menu(); else if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); b[(i + (e.key === "ArrowDown" ? 1 : -1) + b.length) % b.length].focus(); } else if (e.key === "Tab") menu(); return; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f") { e.preventDefault(); if (S.view === "text") DO.seek(); else if (S.view !== "find") DO.find(); return; }
    if (e.key === "Escape") { if (S.finding != null) DO.unseek(); else if (S.edit) DO.cancelEdit(); else if (S.view === "sums" && L.back?.()) return; else if (S.view !== "main" && S.view !== "job") go("main"); return; }
    if (e.key === " " && !typing && !e.target.closest("button") && (S.view === "main" || S.view === "text") && !S.edit) { e.preventDefault(); DO.play(); }
  });
  $("#row").addEventListener("wheel", (e) => { if (e.deltaY) $("#row").scrollLeft += e.deltaY; }, { passive: true });

  Object.assign(L, { go, pick, draw, say, words, shelf, menu, heard });
  L.boot = () => {
    if (new URLSearchParams(location.search).has("empty")) { L.list.length = 0; L.cur = undefined; window.SUMMARIES = []; }
    art.hang(...target()); draw(true); art.start();
  };
}
