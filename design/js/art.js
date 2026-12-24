// The picture behind everything: which place is shown, its light and wind, the mist between places, and the small copies.
"use strict";
{
  const L = (window.LT = { S: { view: "main", play: false, ms: 0, job: null, writing: null, translating: null, edit: null, move: "always", page: "auto", drag: false }, DO: {}, $: (s) => document.querySelector(s) });
  const { S, $ } = L, lim = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), reduced = matchMedia("(prefers-reduced-motion: reduce)"), calm = () => reduced.matches || S.move === "never";
  const quick = location.hash === "#quick"; // for the checks: no small pictures
  const NIGHT = 0.04; // how light it is before anything is written
  Object.assign(L, { lim, calm });

  /* How loud the voice is at a moment, read from where the words are. The sign says who: the first voice blows from the left, the second from the right. */
  const at = (r, ms) => { let a = 0, b = r.segs.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (r.segs[m][0] <= ms) a = m; else b = m - 1; } return a; };
  function loud(r, ms) {
    if (ms < 0) return 0; const g = r.segs[at(r, ms)]; if (ms < g[0] || ms > g[1]) return 0;
    const u = (ms - g[0]) / (g[1] - g[0]), c = g[2][Math.floor(u * g[2].length)] || " ", ends = Math.min(1, (ms - g[0]) / 160, (g[1] - ms) / 200);
    return ends * (/[aeiouáéíóúâêôãõäöü]/i.test(c) ? 1 : /[\s,.;:—-]/.test(c) ? 0.12 : 0.55) * (0.75 + 0.25 * Math.sin(ms / 610 + g[0])) * (g[3] % 2 ? -1 : 1);
  }
  const swell = (r, ms) => { let s = 0; for (let k = -3; k <= 3; k++) s += loud(r, ms + k * 70) * (4 - Math.abs(k)); return s / 16; };

  const canvas = $("#land"), was = $("#was"), A = { place: null, day: 1, dressed: -1, mist: 0, change: null, voice: 0, time: 20, right: 0 };
  const hist = new Float32Array(48), eye = [0, 0], look = [0, 0], owed = [];
  let land, ready = false, scale = 1, last = 0, slow = 0, odd = false, dirty = true, restoring = false;
  const made = () => NIGHT + (1 - NIGHT) * S.job.pct;

  /* The words and the controls take their colours from the place. */
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), css = (c) => `rgb(${c.map(Math.round).join(" ")})`, tint = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
  function dress() {
    const p = A.place; if (!p) return; A.dressed = A.day;
    const night = A.day < 0.32, dawn = !night && A.day < 0.7, dark = S.page === "dark" || (S.page === "auto" && night), ground = rgb(p.grassA), deep = night ? [10, 16, 32] : ground.map((v, i) => v * 0.24 + [5, 6, 10][i]);
    const vars = {
      ink: night ? "#ffffff" : dawn ? "#0b0f22" : p.ink, sky: night ? "#1c2850" : dawn ? "#e3b9c0" : p.horizon, top: p.zenith, low: p.horizon, deep: css(deep), deepink: "#f8f4ea", mark: p.accent, markink: "#15120e",
      page: css(dark ? tint(deep, [18, 18, 24], 0.45) : tint(rgb(p.horizon), [255, 255, 255], 0.84)), pageink: css(dark ? tint(rgb(p.horizon), [255, 255, 255], 0.85) : tint(ground, [12, 12, 16], 0.82)),
      skyscheme: night ? "dark" : "light", pagescheme: dark ? "dark" : "light",
    };
    for (const k in vars) document.documentElement.style.setProperty(`--${k}`, vars[k]);
  }

  const fit = () => { const d = Math.min(devicePixelRatio || 1, 1.5) * scale; land.size(Math.round(innerWidth * d), Math.round(innerHeight * d)); };
  const view = () => { const shelf = 176 / innerHeight; return { zoom: 3 * (1 - shelf * 0.95), horizon: -0.3 * (1 - shelf) + shelf * 0.92 }; };
  function paint() {
    if (!ready) return; const r = L.cur, p = A.place; for (let k = 0; k < 48; k++) hist[k] = A.voice < 0.01 || !r?.segs.length ? 0 : swell(r, S.ms - k * 150) * A.voice;
    const f = (A.time % 64) / 26, busy = S.job || S.writing;
    land.draw({ place: p, day: A.day, time: A.time, hist, wind: busy ? 0.34 : 0.2, eye, mist: A.mist, flock: busy || f > 1 || p.kind === 4 || p.haze > 0.01 || A.day < 0.6 ? -1 : f, shift: -lim(A.right + p.focus, 0, 2 * A.right), ...view() });
  }
  function frame(now) {
    requestAnimationFrame(frame); const dt = Math.min(0.1, (now - last) / 1000 || 0); if (document.hidden) { last = now; return; }
    const lively = S.play || S.job || S.writing || S.translating || A.voice > 0.01 || A.change; odd = !odd; if (!lively && odd && dt < 0.03) return; last = now;
    L.tick(dt); if (restoring) fit(); A.voice += ((S.play ? 1 : 0) - A.voice) * Math.min(1, dt * 2.4); if (A.voice < 0.002) A.voice = 0;
    if (S.view === "job" && S.job && !A.change) A.day = made();
    if (Math.abs(A.day - A.dressed) > 0.008) { dress(); dirty = true; }
    // A page on the right leaves less window: the view moves over so the place stays in sight.
    const page = $("#page"), to = page.hidden || page.offsetWidth > innerWidth - 80 ? 0 : page.offsetWidth / innerWidth, gap = to - A.right; A.right = calm() || Math.abs(gap) < 0.002 ? to : A.right + gap * Math.min(1, dt * 5);
    const moving = !calm() && S.view !== "find" && (S.move === "always" || !!lively);
    if (moving) { A.time += dt; for (const i of [0, 1]) eye[i] += (look[i] - eye[i]) * Math.min(1, dt * 1.6); }
    const c = A.change;
    if (c) { c.t += dt; if (!c.met) { A.mist = lim(c.t / 0.65) ** 1.5; if (c.t >= 0.65) meet(c); } else { A.mist = (1 - lim((c.t - 0.7) / 1.25)) ** 1.7; if (c.t > 1.95) { A.mist = 0; A.change = null; } } }
    if (!moving && !c && !gap && !dirty) return; dirty = false; paint();
    if (dt > 0.024 && dt < 0.1) slow++; else slow = Math.max(0, slow - 0.5); if (ready && slow > 40 && scale > 0.55 && moving) { scale *= 0.84; slow = 0; fit(); }
  }
  /** Behind the mist the old place is swapped for the new one. */
  function meet(c) { was.width = canvas.width; was.height = canvas.height; paint(); was.getContext("2d").drawImage(canvas, 0, 0); was.classList.remove("go"); void was.offsetWidth; was.classList.add("go"); A.place = c.to; A.day = c.day; c.met = true; dress(); }
  /** Shows a place at an hour. Another place comes through mist. */
  function hang(place, day) {
    dirty = true; const c = A.change; if (c && !c.met) { Object.assign(c, { to: place, day }); return; }
    if (place === A.place) { A.day = day; dress(); return; }
    if (calm() || !ready) { Object.assign(A, { place, day, change: null, mist: 0 }); dress(); return; }
    A.change = { to: place, day, t: A.mist * 0.65 };
  }

  /* Small copies, drawn by the same code. Longer recordings get a wider picture in the gallery. */
  const shots = {}, wide = {}, shape = (r) => (r.dur < 6e4 ? 1.1 : r.dur < 9e5 ? 1.6 : 2.25);
  const later = (job) => (ready && !quick ? job() : owed.push(job));
  function shoot(r, into, w, h, day = 1) {
    land.size(w, h); land.draw({ place: r.place, day, time: 20, wind: 0.2, zoom: 2.7, horizon: -0.24, shift: r.place.kind === 0 ? -0.42 : -0.3, calm: 0, small: true, brush: 0.6 }); into.getContext("2d").drawImage(canvas, 0, 0, into.width, into.height);
    if (!restoring) { restoring = true; queueMicrotask(() => { restoring = false; fit(); paint(); }); } // the window gets its own picture back before it is shown
  }
  const blank = (w, h) => Object.assign(document.createElement("canvas"), { width: w, height: h });
  const thumb = (r) => { if (!shots[r.id]) { const c = (shots[r.id] = blank(296, 184)); later(() => shoot(r, c, 444, 276)); } return shots[r.id]; };
  const picture = (r) => { if (!wide[r.id]) { const w = Math.round(420 * shape(r)), c = (wide[r.id] = blank(w, 420)); later(() => shoot(r, c, Math.round(w * 1.25), 525)); } return wide[r.id]; };
  /** A second element showing a picture that is already shown elsewhere. */
  const twin = (r) => { const c = blank(148, 92), s = thumb(r); later(() => { const x = c.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(s, 0, 0, 148, 92); }); return c; };
  const redo = (r, day) => { delete wide[r.id]; const c = shots[r.id]; if (c) later(() => shoot(r, c, 444, 276, day)); };

  function start() {
    addEventListener("pointermove", (e) => { look[0] = (e.clientX / innerWidth) * 2 - 1; look[1] = 1 - (e.clientY / innerHeight) * 2; }, { passive: true });
    addEventListener("resize", () => { if (!ready) return; fit(); dirty = true; });
    requestAnimationFrame(frame);
    // The words are on screen before the heavy work starts.
    return (L.up = new Promise((r) => setTimeout(r, 60))
      .then(() => { land = new window.Land(canvas); return land.ready(); })
      .then(() => { ready = true; owed.splice(0).forEach((job) => quick || job()); fit(); paint(); canvas.classList.add("in"); })
      .catch((err) => { console.error(err); $("#sorry").hidden = false; }));
  }

  L.art = { A, NIGHT, again: () => { dirty = true; }, hang, dress, paint, thumb, picture, twin, redo, shape, made, start };
}
