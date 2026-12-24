// The other screens: the gallery, a new recording, summaries and settings.
"use strict";
{
  const L = window.LT, { S, DO, $, esc, options, pill, art, many, calm } = L, find = (id) => L.list.find((r) => r.id === id);
  const again = (id) => { const e = $(id); e.focus(); e.setSelectionRange?.(e.value.length, e.value.length); };
  const tagRow = (tags, on, does) => (tags.length ? `<div class="picks" role="group" aria-label="Tags">${tags.map((t) => `<button type="button" data-do="${does}" data-arg="${esc(t)}" aria-pressed="${on === t}">${esc(t)}</button>`).join("")}</div>` : "");
  /** Puts the small pictures into a page that was just written. */
  L.fill = () => { if (L.up) for (const e of document.querySelectorAll("[data-twin]")) { const r = find(e.dataset.twin); if (r) e.replaceWith(e.dataset.big ? art.picture(r) : art.twin(r)); } };

  /* The gallery: every place at once. Typing also looks inside the texts. */
  S.word = ""; S.tag = "";
  L.gallery = (first) => {
    if (first) { S.word = ""; S.tag = ""; $("#find").scrollTop = 0; } const tags = [...new Set(L.list.flatMap((r) => r.tags))].sort();
    $("#find").innerHTML = `<input id="word" type="search" placeholder="Find a name or something said" value="${esc(S.word)}" aria-label="Find a name or something said">${tagRow(tags, S.tag, "tag")}<div id="found"></div>`; found(); if (first) $("#word").focus({ preventScroll: true });
  };
  function found() {
    const w = S.word.trim(), pool = L.list.filter((r) => !S.tag || r.tags.includes(S.tag)), el = $("#found");
    if (!w) {
      el.className = "hung"; el.innerHTML = pool.map((r) => `<button type="button" class="work" data-id="${r.id}" style="--a:${art.shape(r)}"><i data-twin="${r.id}" data-big="1"></i><b>${esc(r.title)}</b><span>${r.failed ? "It could not be transcribed." : esc(L.about(r))}</span></button>`).join("") + "<i></i>" + (L.list.length && !S.tag ? `<p class="end"><button type="button" class="tool" data-do="removeAll">Delete all recordings</button></p>` : "");
    } else {
      const got = pool.map((r) => ({ r, name: L.has(`${r.title} ${r.tags.join(" ")}`, w), said: r.segs.flatMap((g, i) => (L.has(g[2], w) ? [i] : [])) })).filter((x) => x.name || x.said.length).sort((a, b) => b.said.length - a.said.length), total = got.reduce((n, x) => n + x.said.length, 0);
      el.className = "said"; el.innerHTML = `<p role="status">${got.length ? `${total ? `Said ${many(total, "time")}, in` : "Found"} ${many(got.length, "recording")}.` : `Nobody says “${esc(w)}”, and no recording is called that.`}</p>` + got.map(({ r, said }) => `<section><button type="button" class="work" data-id="${r.id}"><i data-twin="${r.id}"></i></button><div><h2>${L.marked(r.title, w)}</h2>${said.slice(0, 4).map((i) => `<button type="button" class="hit" data-do="hear" data-arg="${r.id} ${i}"><time>${L.clock(r.segs[i][0])}</time><span>${L.marked(r.segs[i][2], w)}</span></button>`).join("")}${said.length > 4 ? `<button type="button" class="hit" data-do="hear" data-arg="${r.id} ${said[4]}"><time></time><span>${said.length - 4} more</span></button>` : ""}</div></section>`).join("");
    }
    L.fill();
  }
  document.addEventListener("input", (e) => { if (e.target.id === "word") { S.word = e.target.value; found(); } });
  Object.assign(DO, {
    tag(_, t) { S.tag = S.tag === t ? "" : t; L.gallery(); },
    hear(_, a) { const [id, i] = a.split(" "), w = S.word; L.go("text", () => { L.cur = find(id); S.ms = 0; S.go = +i; }).then(() => { S.finding = w; const n = L.cur.segs.slice(0, i).reduce((s, g) => s + (L.marked(g[2], w).match(/<mark>/g) || []).length, 0); S.at = n; S.go = +i; if (S.view === "text" && !$("#page").hidden) L.draw(); }); },
  });

  /* A new recording. Its place waits at night. */
  const empty = () => ({ from: "", link: "", name: "", lang: "auto", voices: "one", n: 2, model: S.model, quality: "best" });
  S.model = "large-v3-turbo"; S.form = empty();
  const YT = /^https?:\/\/((www|m)\.)?(youtube\.com|youtu\.be)\/\S+/i, SPOKEN = [["auto", "Find out by itself"], ["en", "English"], ["pt", "Portuguese"], ["es", "Spanish"], ["fr", "French"], ["de", "German"], ["ja", "Japanese"], ["zh", "Chinese"]];
  const WHISPER = [["large-v3-turbo", "large-v3-turbo, 1.6 GB"], ["medium", "medium, 1.5 GB"], ["small", "small, 0.5 GB"]];
  L.prefill = (r) => { S.form = { ...empty(), from: r.file, link: r.file.includes("youtube") ? "https://www.youtube.com/watch?v=example" : "", name: r.title, lang: r.lang }; };
  L.newForm = () => {
    const f = S.form; if (!f.from) return `<h1>New recording</h1><p class="meta">Drop a sound or video file anywhere in the window.</p><div class="do">${pill("choose", "Choose a file")}</div><label class="link"><span>Or paste a YouTube link</span><input id="link" class="field" type="url" value="${esc(f.link)}" placeholder="https://www.youtube.com/watch?v=" spellcheck="false"></label><p class="meta" id="linkno" role="status"></p>`;
    const row = (t, inner) => `<label><span>${t}</span>${inner}</label>`, sel = (k, list) => `<select data-form="${k}">${options(list, f[k])}</select>`;
    return `<input id="name" value="${esc(f.name)}" placeholder="${f.link ? "Name of the video" : "Name"}" aria-label="Name" maxlength="120"><p class="meta">From ${esc(f.link || f.from)}. <button type="button" class="plain" data-do="unchoose">Choose something else</button></p><div class="rows">${row("Language", sel("lang", SPOKEN))}${row("Voices", `${sel("voices", [["one", "Don't tell them apart"], ["apart", "Tell them apart"], ["exact", "Tell apart exactly"], ...(f.link ? [] : [["stereo", "One in each stereo side"]])])}${f.voices === "exact" ? `<input data-form="n" type="number" min="1" max="20" value="${f.n}" aria-label="How many voices">` : ""}`)}${row("Model", sel("model", WHISPER))}${f.link ? row("Sound", sel("quality", [["best", "Best"], ["medium", "Medium, up to 128 kbps"], ["low", "Low, the smallest file"]])) : ""}</div><div class="do">${pill("start", "Start")}${pill("main", "Cancel", true)}</div>`;
  };
  const chosen = (name, link = "") => { Object.assign(S.form, { from: name, link, name: link ? "" : name.replace(/\.[^.]+$/, "") }); if (S.view === "new") { L.say(true); again("#name"); } else L.go("new"); };
  document.addEventListener("input", (e) => { const k = e.target.dataset.form; if (e.target.id === "name") S.form.name = e.target.value; if (k) { S.form[k] = k === "n" ? Math.max(1, Math.min(20, +e.target.value || 1)) : e.target.value; if (k === "voices") { L.say(); $("[data-form=voices]").focus(); } } if (e.target.id === "link") { S.form.link = e.target.value; const v = e.target.value.trim(); if (YT.test(v)) chosen(v, v); else $("#linkno").textContent = v.length > 11 ? "That is not a YouTube link." : ""; } });
  for (const [t, on] of [["dragover", 1], ["dragleave", 0], ["drop", 0]]) addEventListener(t, (e) => {
    if (![...(e.dataTransfer?.types || [])].includes("Files")) return; e.preventDefault(); if (t === "dragleave" && e.relatedTarget) return; S.drag = !!on && !S.job; art.again();
    if (on && S.view !== "new" && !S.job && !S.edit) L.go("new", () => { S.form = empty(); }); if (t === "drop" && !S.job && e.dataTransfer.files[0]) chosen(e.dataTransfer.files[0].name);
  });
  Object.assign(DO, {
    choose: () => chosen("gettysburg.mp3"), unchoose() { S.form = empty(); L.say(true); },
    start() { const f = S.form; S.job = { title: f.name.trim() || (f.link ? "The Gettysburg Address, read aloud" : f.from.replace(/\.[^.]+$/, "")), pct: 0, t: 0, stage: f.link ? "Downloading the sound" : "Preparing the sound", link: !!f.link, apart: f.voices === "apart" || f.voices === "exact" }; S.form = empty(); drawn = 0; if (L.up) { art.thumb(L.coming); art.redo(L.coming, art.NIGHT); } L.go("job"); },
  });
  L.job = () => { const j = S.job; if (!j) return; const text = j.stage === "Writing it down" ? `${j.stage}, ${Math.floor(j.pct * 100)}%` : j.stage, a = $("#pct"), b = $('#row [data-id="job"] span'); if (a) a.textContent = `${text}. You can look at other recordings meanwhile.`; if (b) b.textContent = text; };
  let drawn = 0;
  function working(dt) {
    const j = S.job; j.t += dt; const wait = j.link ? 3 : 1.4;
    if (j.t > wait && j.pct < 1) { j.stage = "Writing it down"; j.pct = Math.min(1, j.pct + dt / 18); j.end = j.t; } else if (j.pct < 1 && j.link && j.t > 2) j.stage = "Preparing the sound";
    if (j.pct >= 1 && j.apart) j.stage = "Telling the voices apart"; if (!calm() && Math.abs(j.pct - drawn) > 0.08) { drawn = j.pct; art.redo(L.coming, art.made()); } L.job();
    if (j.pct < 1 || (j.apart && j.t < j.end + 1.8)) return; const r = { ...L.coming, segs: L.coming.segs.map((g) => [...g]), tags: [], tr: {}, title: j.title, when: "Just now" };
    L.list = [r, ...L.list.filter((x) => x.id !== r.id)]; S.job = null; drawn = 0; art.redo(r, 1); const here = S.view === "job"; if (here) { L.cur = r; S.view = "main"; S.ms = 0; L.rehang(); L.draw(true); $("#row").scrollLeft = 0; } else if (S.view === "find") found(); else L.shelf();
  }

  /* Summaries: written by a model on this computer about one recording or several. */
  Object.assign(S, { sum: null, sumForm: null, sumWord: "", sumTag: "" }); S.sumModel = L.MODELS[0];
  const SPEAK = ["English", "Portuguese", "Spanish", "French", "German", "Japanese", "Chinese", "Italian", "Russian", "Arabic"];
  const names = (s) => s.recs.map((id) => find(id)?.title).filter(Boolean);
  L.view = () => { if (S.view !== "sums") return null; const s = window.SUMMARIES.find((x) => x.id === S.sum), id = S.writing?.recs[0] || (S.sumForm ? [...S.sumForm.recs][0] : s?.recs[0]); return id && find(id); };
  L.back = () => { if (S.sumForm && !S.writing) { S.sumForm = null; L.draw(true); L.rehang(); return true; } if (S.sum) { S.sum = null; L.draw(); L.rehang(); return true; } return false; };
  /** Models answer with headings and lists; those two are shown as such, everything else as plain text. */
  const rich = (t) => t.trim().split(/\n{2,}/).map((b) => { let html = "", list = false; for (const l of b.split("\n")) { const li = /^[-*] (.*)/.exec(l), h = /^#+ (.*)/.exec(l); if (list && !li) { html += "</ul>"; list = false; } if (li && !list) { html += "<ul>"; list = true; } html += li ? `<li>${esc(li[1])}</li>` : h ? `<h3>${esc(h[1])}</h3>` : `<p>${esc(l)}</p>`; } return html + (list ? "</ul>" : ""); }).join("");
  L.sums = () => {
    const f = S.sumForm, w = S.writing, close = pill("main", "Close", true), have = L.list.filter((r) => r.segs.length);
    if (w) return ["<strong>Writing</strong>", `<h1>${esc(w.prompt)}</h1><p class="meta">About ${esc(names(w).join(" and "))}.</p><div id="stream" class="rich" aria-live="off"></div>`, ""];
    if (f) return ["<strong>New summary</strong>", `<textarea id="ask" rows="3" placeholder="What do you want to know?" aria-label="What do you want to know?">${esc(f.prompt)}</textarea><h2>About which recordings?</h2><div class="choose">${have.map((r) => `<label><input type="checkbox" data-rec="${r.id}"${f.recs.has(r.id) ? " checked" : ""}><i data-twin="${r.id}"></i><span>${esc(r.title)}</span></label>`).join("")}</div><div class="rows"><label><span>Answer in</span><select data-ask="lang">${options(SPEAK, f.lang)}</select></label><label><span>Model</span><select data-ask="model">${options(L.MODELS, f.model)}</select></label></div>`, `<div class="do">${pill("writeSum", "Write it", false, f.prompt.trim() && f.recs.size ? "" : " disabled")}${pill("dropSum", "Cancel", true)}</div><p class="hint" id="need">${f.recs.size ? "" : "Choose at least one recording."}</p>`];
    const word = S.sumWord.trim(), tags = [...new Set(window.SUMMARIES.flatMap((s) => s.recs.flatMap((id) => find(id)?.tags || [])))].sort();
    const got = window.SUMMARIES.filter((s) => (!word || L.has(`${s.prompt} ${s.text} ${names(s).join(" ")}`, word)) && (!S.sumTag || s.recs.some((id) => find(id)?.tags.includes(S.sumTag))));
    const list = got.map((s) => { const on = s.id === S.sum; return `<article${on ? ' class="open"' : ""}><button type="button" class="sum" data-do="openSum" data-arg="${s.id}" aria-expanded="${on}"><span class="pics">${s.recs.map((id) => `<i data-twin="${id}"></i>`).join("")}</span><span><b>${esc(s.prompt)}</b><small>About ${esc(names(s).join(" and "))}. ${esc(s.when)}.</small></span></button>${on ? `<div class="rich">${rich(s.text)}</div><p class="hint">Written in ${esc(s.lang)} by ${esc(s.model)} on this computer. It can contain mistakes.</p><div class="tools"><button type="button" class="tool" data-do="copySum" data-arg="${s.id}">Copy</button><button type="button" class="tool" data-do="saveSum">Save as a file</button><button type="button" class="tool" data-do="killSum" data-arg="${s.id}">Delete</button></div>` : ""}</article>`; }).join("");
    const none = window.SUMMARIES.length ? "Nothing matches." : have.length ? "No summaries yet. Ask a question about one recording or several." : "Summaries need a recording first.";
    return [window.SUMMARIES.length ? `<input id="sumword" class="field" type="search" placeholder="Find in summaries" value="${esc(S.sumWord)}" aria-label="Find in summaries">` : "", `<h1>Summaries</h1>${tagRow(tags, S.sumTag, "sumTag")}<div class="sumlist">${list || `<p class="meta">${none}</p>`}</div>${got.length > 1 && !word && !S.sumTag ? `<p class="end"><button type="button" class="tool" data-do="killSums">Delete all ${many(window.SUMMARIES.length, "summary")}</button></p>` : ""}`, `<div class="do">${have.length ? pill("newSum", "New summary") : ""}${close}</div>`];
  };
  document.addEventListener("input", (e) => {
    const t = e.target, f = S.sumForm; if (t.id === "sumword") { S.sumWord = t.value; L.draw(); again("#sumword"); }
    if (!f) return; if (t.id === "ask") f.prompt = t.value; if (t.dataset.ask) f[t.dataset.ask] = t.value; if (t.dataset.rec) { t.checked ? f.recs.add(t.dataset.rec) : f.recs.delete(t.dataset.rec); L.rehang(); }
    const b = $("[data-do=writeSum]"); if (b) { b.disabled = !f.prompt.trim() || !f.recs.size; $("#need").textContent = f.recs.size ? "" : "Choose at least one recording."; }
  });
  const newSum = (recs) => { S.sumForm = { prompt: "", recs: new Set(recs), lang: "English", model: S.sumModel }; S.sum = null; };
  Object.assign(DO, {
    openSum(_, id) { S.sum = S.sum === id ? null : id; L.draw(); L.rehang(); }, sumTag(_, t) { S.sumTag = S.sumTag === t ? "" : t; L.draw(); },
    newSum() { newSum(L.cur?.segs.length ? [L.cur.id] : []); L.draw(true); L.rehang(); $("#ask").focus(); }, dropSum: () => L.back(),
    async summarize() { const id = L.cur.id; await L.go("sums", () => newSum([id])); $("#ask")?.focus(); },
    writeSum() { const f = S.sumForm; S.writing = { id: `s${Date.now()}`, recs: [...f.recs], prompt: f.prompt.trim(), lang: f.lang, model: f.model, when: "Just now", text: window.NEW_SUMMARY, n: 0 }; S.sumForm = null; L.draw(true); art.again(); },
    copySum: (b, id) => L.store(window.SUMMARIES.find((s) => s.id === id).text, b),
    saveSum: () => L.ask("<h2>This is where Windows asks for a folder</h2><p>The prototype doesn't write files.</p>", [["", "Close"]]),
    async killSum(_, id) { const s = window.SUMMARIES.find((x) => x.id === id); if (await L.sure("Delete this summary?", `“${s.prompt}” is deleted for good. The recording stays.`, "Delete")) { window.SUMMARIES = window.SUMMARIES.filter((x) => x !== s); S.sum = null; L.draw(); L.rehang(); } },
    async killSums() { if (await L.sure(`Delete all ${many(window.SUMMARIES.length, "summary")}?`, "They are deleted for good. The recordings stay.", "Delete all")) { window.SUMMARIES = []; S.sum = null; L.draw(); L.rehang(); } },
  });
  function writing(dt) {
    const w = S.writing; w.n += dt * 75; const el = $("#stream"); if (el) { el.innerHTML = rich(w.text.slice(0, w.n)); }
    if (w.n < w.text.length) return; const { n, ...s } = w; window.SUMMARIES = [s, ...window.SUMMARIES]; S.writing = null; S.sum = s.id; if (S.view === "sums") L.draw(true); L.rehang();
  }
  L.work = (dt) => { if (S.job) working(dt); if (S.writing) writing(dt); L.translate(dt); };

  /* Settings */
  Object.assign(S, { copyAs: "txt", copyTimes: true, ollama: "http://localhost:11434", pyannote: "pyannote/speaker-diarization-3.1", key: false });
  const READY = [["Graphics card", "Does the heavy work.", 1], ["Whisper", "Turns speech into text.", 1], ["FFmpeg", "Opens sound and video files.", 1], ["yt-dlp", "Downloads from links.", 1], ["Ollama", "Writes summaries and translations.", 1], ["Python", "Tells voices apart.", 0]];
  L.settings = () => {
    const choice = (k, list) => `<div class="picks" role="group">${list.map(([v, t]) => `<button type="button" data-do="put" data-arg="${k} ${v}" aria-pressed="${String(S[k]) === String(v)}">${t}</button>`).join("")}</div>`, row = (t, d, c) => `<div class="set"><div><b>${t}</b><span>${d}</span></div>${c}</div>`;
    const some = window.SAMPLES.find((r) => r.id === "cinema"), look = L.write({ ...some, segs: some.segs.slice(3, 6) }, S.copyAs, { times: S.copyTimes, voices: true });
    return ["", `<h1>Settings</h1>
      <h2>Look</h2>${row("Page colour", "For texts, summaries and this page.", choice("page", [["auto", "Like the sky"], ["light", "Light"], ["dark", "Dark"]]))}${row("Movement", "Busy means playing or transcribing. A moving landscape uses the graphics card a little.", choice("move", [["always", "Always"], ["playing", "When busy"], ["never", "Never"]]))}
      <h2>Models</h2>${row("Writing down", "Used for new recordings.", `<select data-set="model">${options(WHISPER, S.model)}</select>`)}${row("Summaries and translations", "One of the models you have in Ollama.", `<select data-set="sumModel">${options(L.MODELS, S.sumModel)}</select>`)}${row("Telling voices apart", "A model from Hugging Face.", `<input class="field" data-set="pyannote" value="${esc(S.pyannote)}" aria-label="Model for telling voices apart" spellcheck="false">`)}${row("Hugging Face key", S.key ? "Saved in the password store of Windows." : "Needed once, to download the model above.", S.key ? `<button type="button" class="tool" data-do="put" data-arg="key ">Remove</button>` : `<span class="join"><input class="field" type="password" id="key" placeholder="Paste the key" aria-label="Hugging Face key" autocomplete="off"><button type="button" class="tool" data-do="keepKey">Save</button></span>`)}${row("Ollama address", "Only on this computer or your own network.", `<input class="field" data-set="ollama" value="${esc(S.ollama)}" aria-label="Ollama address" spellcheck="false">`)}
      <h2>What this computer has</h2><ul class="ready">${READY.map(([t, d, ok]) => `<li class="${ok ? "ok" : "no"}"><b>${t}</b><span>${d}${ok ? "" : " Without it, everything else still works, and a stereo recording can still be split into two voices."}</span><em>${ok ? "Ready" : "Missing"}</em></li>`).join("")}</ul><p><button type="button" class="tool" data-do="check">Check again</button></p>
      <h2>Copying a text</h2>${row("Copy as", "", choice("copyAs", [["txt", "Plain text"], ["json", "Data (JSON)"]]))}${row("With times", "", choice("copyTimes", [[true, "Yes"], [false, "No"]]))}<pre aria-label="How a copied text looks">${esc(look)}</pre>`, `<div class="do">${pill("main", "Close", true)}</div>`];
  };
  L.set = (t) => { S[t.dataset.set] = t.value; if (t.dataset.set === "model") S.form.model = t.value; };
  Object.assign(DO, {
    put(_, a) { const [k, v] = a.split(" "); S[k] = v === "true" ? true : v === "false" ? false : v; art.dress(); L.draw(); document.querySelector(`[data-arg="${a}"]`)?.focus({ preventScroll: true }); if (k === "move") L.rehang(); },
    keepKey() { if ($("#key").value.trim()) { S.key = true; L.draw(); } }, check: (b) => L.did(b, "Nothing changed"),
  });

  L.boot();
}
