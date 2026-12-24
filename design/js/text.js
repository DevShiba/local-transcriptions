// The page of one recording: reading, finding, correcting, translating, copying and saving.
"use strict";
{
  const L = window.LT, { S, DO, $, esc, clock, options, pill, ICON, calm } = L;
  S.show = "original";
  const LANGS = ["Arabic", "Chinese", "Dutch", "English", "French", "German", "Hindi", "Italian", "Japanese", "Korean", "Polish", "Portuguese", "Russian", "Spanish"];
  L.MODELS = ["qwen2.5:14b", "qwen2.5:7b"];
  const lines = () => (S.show !== "original" && S.show !== "both" ? L.cur.tr[S.show] : null);
  const lang = () => (S.show === "both" ? Object.keys(L.cur.tr)[0] : S.show), beside = () => S.show === "both" && L.cur.tr[lang()];

  /* Reading. Phrases run on as normal text; a new paragraph starts with a new voice, a pause, or when one gets long. */
  function paragraphs(r) {
    const out = []; let size = 0;
    r.segs.forEach((g, i) => { const p = r.segs[i - 1], turn = !p || g[3] !== p[3]; if (turn || g[0] - p[1] > 1500 || (size > 420 && /[.!?]["”]?$/.test(p[2]))) { out.push({ from: i, turn: turn && r.voices[g[3]], ids: [] }); size = 0; } size += g[2].length; out.at(-1).ids.push(i); });
    return out;
  }
  const phrase = (i, t, more = "") => `<span data-i="${i}"${more}>${esc(t)}</span>`;
  L.text = () => {
    const r = L.cur, e = S.edit, trs = Object.keys(r.tr), other = lines(), side = beside();
    if (e) return [`<strong>Editing</strong>${pill("saveEdit", "Save")}${pill("cancelEdit", "Cancel", true)}`, editBody(r, e), `<p class="hint" id="which">Click a phrase to change it.</p>`];
    const bar = S.finding != null
      ? `<input id="seeker" class="field" type="search" placeholder="Find in this text" value="${esc(S.finding)}" aria-label="Find in this text"><span id="hits" role="status"></span><button type="button" class="icon" data-do="prevHit" aria-label="Previous">${ICON.up}</button><button type="button" class="icon" data-do="nextHit" aria-label="Next">${ICON.down}</button><button type="button" class="icon" data-do="unseek" aria-label="Stop finding">${ICON.close}</button>`
      : `${[["seek", "Find"], ["copy", "Copy"], ["edit", "Edit"], ["translate", "Translate"]].map(([d, t]) => `<button type="button" class="tool" data-do="${d}">${t}</button>`).join("")}<button type="button" class="tool dots" data-do="more" aria-label="More for this recording" aria-haspopup="menu">${ICON.more}</button>`;
    const versions = trs.length ? `<div class="picks" role="group" aria-label="Language">${[["original", L.LANG[r.lang] || "Original"], ...trs.map((t) => [t, t]), ["both", "Side by side"]].map(([v, t]) => `<button type="button" data-do="version" data-arg="${v}" aria-pressed="${S.show === v}">${t}</button>`).join("")}</div>` : "";
    const job = S.translating?.r === r ? `<p class="note" id="trnote"></p>` : "";
    const text = paragraphs(r).map((p) => { const one = (src, extra) => `<p${extra}>${p.ids.map((i) => phrase(i, src ? src[i] : r.segs[i][2])).join(" ")}</p>`, time = `<time>${clock(r.segs[p.from][0])}</time>`; return `<section${p.turn ? ' class="turn"' : ""}>${p.turn ? `<h2>${esc(r.voices[r.segs[p.from][3]])}</h2>` : ""}${time}${one(other, "")}${side ? one(side, ` class="other" lang="${lang().slice(0, 2).toLowerCase()}"`) : ""}</section>`; }).join("");
    const tags = r.tags.length ? ` In ${r.tags.map(esc).join(" and ")}.` : "";
    return [bar, `<h1>${L.title(r.title)}</h1><p class="meta">${esc(L.about(r))}${tags}</p>${versions}${job}${text}${other || side ? '<p class="hint">Translated by a model on this computer. It can contain mistakes.</p>' : ""}`,
      L.heard(r) ? `<div class="do">${L.playButton()}${pill("main", "Close", true)}</div>${L.player(true)}` : `<div class="do">${pill("main", "Close", true)}</div><p class="hint">The sound was removed, so this text can't be played.</p>`];
  };
  L.opened = () => { S.phrase = -1; if (S.translating) L.translated(); if (S.finding != null) hits(S.at || 0, false); if (S.go != null) { const e = $(`#sheet [data-i="${S.go}"]`); S.go = null; e?.scrollIntoView({ block: "center" }); } };
  L.follow = (i) => {
    if (S.view !== "text" || S.edit) return; for (const e of document.querySelectorAll("#sheet .on")) e.classList.remove("on"); if (!S.play && !S.ms) return;
    const es = document.querySelectorAll(`#sheet [data-i="${i}"]`), t = $("#sheet"); for (const e of es) e.classList.add("on"); if (!es[0] || S.finding != null) return;
    const b = es[0].getBoundingClientRect(), box = t.getBoundingClientRect(); if (b.top < box.top + 30 || b.bottom > box.bottom - 60) t.scrollTo({ top: t.scrollTop + b.top - box.top - t.clientHeight * 0.3, behavior: calm() ? "auto" : "smooth" });
  };

  /* Finding */
  const plain = (s) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  /** Marks every place a word appears, ignoring case and accents. */
  L.marked = (text, word) => {
    const w = plain(word.trim()); if (!w) return esc(text); const from = [], flat = [...text].map((c, i) => { const p = plain(c); for (let k = 0; k < p.length; k++) from.push(i); return p; }).join(""), chars = [...text]; let out = "", at = 0;
    for (let i = flat.indexOf(w); i >= 0; i = flat.indexOf(w, i + w.length)) { const a = from[i], b = from[i + w.length - 1] + 1; out += `${esc(chars.slice(at, a).join(""))}<mark>${esc(chars.slice(a, b).join(""))}</mark>`; at = b; }
    return out + esc(chars.slice(at).join(""));
  };
  L.has = (text, word) => plain(text).includes(plain(word.trim()));
  function hits(at = 0, move = true) {
    for (const e of document.querySelectorAll("#sheet section [data-i]")) e.innerHTML = L.marked(e.textContent, S.finding);
    const m = [...document.querySelectorAll("#sheet mark")]; S.at = m.length ? (at + m.length) % m.length : 0; m[S.at]?.classList.add("here"); if (move) m[S.at]?.scrollIntoView({ block: "center", behavior: calm() ? "auto" : "smooth" });
    $("#hits").textContent = !S.finding.trim() ? "" : m.length ? `${S.at + 1} of ${m.length}` : "Not found";
  }
  document.addEventListener("input", (e) => { if (e.target.id === "seeker") { S.finding = e.target.value; hits(); } });
  document.addEventListener("keydown", (e) => { if (e.target.id === "seeker" && e.key === "Enter") { e.preventDefault(); hits(S.at + (e.shiftKey ? -1 : 1)); } });
  Object.assign(DO, {
    seek() { S.finding ??= ""; L.draw(); $("#seeker").focus(); $("#seeker").select(); }, unseek() { S.finding = null; S.at = 0; L.draw(); }, nextHit: () => hits(S.at + 1), prevHit: () => hits(S.at - 1),
    copy: (b) => L.store(L.write(L.cur, S.copyAs || "txt", { times: S.copyTimes !== false, voices: true, tr: lines() }), b),
    version(_, v) { S.show = v; L.draw(); },
  });

  /* Correcting: the same text, typed over in place. Names are changed once for the whole recording. */
  const editBody = (r, e) => `<h1>${L.title(r.title)}</h1>${e.voices.length ? `<div class="names">${e.voices.map((v, i) => `<label><span>Voice ${i + 1}</span><input class="field" data-voice="${i}" value="${esc(v)}" maxlength="60"></label>`).join("")}</div>` : ""}${paragraphs(r).map((p) => `<section${p.turn ? ' class="turn"' : ""}>${p.turn ? `<h2 data-name="${r.segs[p.from][3]}">${esc(e.voices[r.segs[p.from][3]])}</h2>` : ""}<time>${clock(r.segs[p.from][0])}</time><p>${p.ids.map((i) => phrase(i, e.text[i], ' contenteditable="true" spellcheck="true" role="textbox" aria-label="Phrase"')).join(" ")}</p></section>`).join("")}`;
  const changed = () => { const e = S.edit, r = L.cur; return e && (e.text.some((t, i) => t !== r.segs[i][2]) || e.voices.some((v, i) => v !== r.voices[i]) || e.who.some((v, i) => v !== r.segs[i][3])); };
  L.leaveEdit = async () => { if (changed() && (await L.ask("<h2>Leave without saving?</h2><p>Your changes to this text are lost.</p>", [["", "Keep editing"], ["yes", "Leave"]])) !== "yes") return false; S.edit = null; return true; };
  document.addEventListener("focusin", (e) => {
    const i = S.edit && e.target.dataset?.i; if (i == null || i === false) return; const r = L.cur, v = S.edit.voices;
    $("#which").innerHTML = `<span>At ${clock(r.segs[i][0])}</span>${v.length ? `<label>Said by <select data-who="${i}">${options(v.map((n, k) => [String(k), n || `Voice ${k + 1}`]), String(S.edit.who[i]))}</select></label>` : "<span>Type to change this phrase.</span>"}`;
  });
  document.addEventListener("input", (e) => { const d = e.target.dataset; if (!S.edit) return; if (d.i) S.edit.text[d.i] = e.target.textContent; if (d.voice) { S.edit.voices[d.voice] = e.target.value; for (const h of document.querySelectorAll(`[data-name="${d.voice}"]`)) h.textContent = e.target.value || `Voice ${+d.voice + 1}`; } if (d.who) S.edit.who[d.who] = +e.target.value; });
  document.addEventListener("keydown", (e) => { if (e.target.isContentEditable && e.key === "Enter") e.preventDefault(); });
  document.addEventListener("paste", (e) => { if (!e.target.isContentEditable && !e.target.closest?.("[contenteditable]")) return; e.preventDefault(); document.execCommand("insertText", false, e.clipboardData.getData("text/plain").replace(/\s+/g, " ")); });
  Object.assign(DO, {
    edit() { const r = L.cur; S.play = false; S.finding = null; S.show = "original"; S.edit = { text: r.segs.map((g) => g[2]), voices: [...r.voices], who: r.segs.map((g) => g[3]) }; L.draw(); },
    async cancelEdit() { if (await L.leaveEdit()) L.draw(); },
    saveEdit() { const e = S.edit, r = L.cur; r.voices = e.voices.map((v, i) => v.trim() || `Voice ${i + 1}`); r.segs = r.segs.map((g, i) => [g[0], g[1], e.text[i].trim() || g[2], e.who[i]]); S.edit = null; L.draw(); },
  });

  /* Translating: one line for each phrase, so both languages stay side by side. */
  DO.translate = async () => {
    const r = L.cur; let d; const v = await L.ask(`<h2>Translate</h2><div class="rows"><label><span>Into</span><select>${options(LANGS.filter((x) => x !== L.LANG[r.lang]), r.lang === "en" ? "Portuguese" : "English")}</select></label><label><span>With</span><select>${options(L.MODELS, S.sumModel || L.MODELS[0])}</select></label></div><p>It is done on this computer. Nothing is sent anywhere.</p>`, [["yes", "Translate"], ["", "Cancel"]], (x) => { d = x; });
    if (v !== "yes") return; const to = d.querySelector("select").value; S.translating = { r, to, n: 0, ok: L.ready(r.id)[to] }; S.show = "original"; L.draw(); L.art.again();
  };
  L.translated = () => { const t = S.translating, el = $("#trnote"); if (el) el.textContent = t.over ? `This prototype has no ${t.to} for this recording. Try Portuguese on the planning call, or English on Ana's message.` : `Translating into ${t.to}. Phrase ${Math.min(t.r.segs.length, Math.floor(t.n) + 1)} of ${t.r.segs.length}.`; };
  L.translate = (dt) => {
    const t = S.translating; if (!t || t.over) return; t.n += (dt * t.r.segs.length) / 3.5; if (t.n < (t.ok ? t.r.segs.length : 2)) return L.translated();
    if (!t.ok) { t.over = true; return L.translated(); } t.r.tr[t.to] = t.ok; S.translating = null; if (S.view === "text" && L.cur === t.r && !S.edit) { S.show = "both"; L.draw(); }
  };

  /* Writing it out */
  const stamp = (ms, dot) => { const p = (n, k = 2) => String(Math.floor(n)).padStart(k, "0"); return `${p(ms / 36e5)}:${p((ms / 6e4) % 60)}:${p((ms / 1e3) % 60)}${dot}${p(ms % 1e3, 3)}`; };
  L.write = (r, as, o) => {
    const who = (g) => (o.voices && r.voices[g[3]] ? r.voices[g[3]] : ""), t = (i) => (o.tr ? o.tr[i] : r.segs[i][2]);
    if (as === "json") return JSON.stringify(r.segs.map((g, i) => ({ ...(o.times ? { timestamp: clock(g[0]) } : {}), ...(who(g) ? { speaker: who(g) } : {}), text: t(i) })), null, 2);
    if (as === "srt" || as === "vtt") return (as === "vtt" ? "WEBVTT\n\n" : "") + r.segs.map((g, i) => `${as === "srt" ? `${i + 1}\n` : ""}${stamp(g[0], as === "srt" ? "," : ".")} --> ${stamp(g[1], as === "srt" ? "," : ".")}\n${who(g) ? `${who(g)}: ` : ""}${t(i)}`).join("\n\n");
    return r.segs.map((g, i) => [o.times ? `[${clock(g[0])}]` : "", who(g) ? `${who(g)}:` : "", t(i)].filter(Boolean).join(" ")).join("\n");
  };
  DO.save = async () => {
    const r = L.cur, trs = Object.keys(r.tr), kinds = [["txt", "Text", "To read or paste"], ["srt", "Subtitles", "For most video players"], ["vtt", "Web subtitles", "For video on a web page"], ["json", "Data", "For other programs"]], o = { as: "txt", times: true, voices: true, tr: lines() ? S.show : "" };
    const name = r.title.replace(/[<>:"/\\|?*]/g, "_").slice(0, 60);
    const v = await L.ask(`<h2>Save as a file</h2><div class="kinds">${kinds.map(([k, t, s]) => `<label><input type="radio" name="as" value="${k}"${k === "txt" ? " checked" : ""}><span><b>${t}</b>${s}</span></label>`).join("")}</div>${trs.length ? `<div class="rows"><label><span>Language</span><select name="tr">${options([["", L.LANG[r.lang]], ...trs], o.tr)}</select></label></div>` : ""}<div class="picks">${'<label class="t"><input type="checkbox" name="times" checked><span>With times</span></label>'}${r.voices.length ? '<label><input type="checkbox" name="voices" checked><span>With names</span></label>' : ""}</div><pre aria-label="How it will look"></pre><p id="fname"></p>`, [["yes", "Save"], ["", "Cancel"]], (d) => {
      const show = () => { const f = new FormData(d.querySelector("form")); Object.assign(o, { as: f.get("as"), times: f.has("times"), voices: f.has("voices"), tr: f.get("tr") || "" }); d.querySelector(".t").hidden = o.as === "srt" || o.as === "vtt"; d.querySelector("pre").textContent = L.write({ ...r, segs: r.segs.slice(0, 3) }, o.as, { ...o, tr: r.tr[o.tr] }).split("\n").slice(0, 7).join("\n"); d.querySelector("#fname").textContent = `${name}${o.tr ? ` (${o.tr})` : ""}.${o.as}`; };
      d.addEventListener("input", show); show();
    });
    if (v === "yes") await L.ask("<h2>This is where Windows asks for a folder</h2><p>The prototype doesn't write files.</p>", [["", "Close"]]);
  };
}
