/* Illini Grades — renders everything from data.json. No data lives in this file. */
(function () {
  "use strict";
  const S = window.Scoring;
  const $ = (sel) => document.querySelector(sel);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const fmtDate = (iso) => { if (!iso) return ""; const [, m, d] = iso.split("-").map(Number); return `${MONTHS[m - 1]} ${d}`; };
  // Per-friend themes from data.json → friendThemes (e.g. {"Don": "msu"})
  let THEMES = {};
  const th = (f) => (THEMES[f] ? " f-" + THEMES[f] : "");
  const badge = (f) => (THEMES[f] === "msu" ? ` <span class="spartan-badge">🛡️ Spartan</span>` : "");
  const fname = (f) => `<span class="fname${th(f)}">${esc(f)}</span>`;
  const isMsuGame = (g) => /michigan st/i.test(g.opponent) && Object.values(THEMES).includes("msu");
  const siteIcon = (s) => (s === "home" ? "🏠" : s === "away" ? "✈️" : "⚖️");

  // ---------- small renderers ----------
  function gradeChip(raw, big, spark) {
    const p = S.parseGrade(raw);
    if (raw == null || raw === "") return `<span class="g dnp">—</span>`;
    if (p.dnp) return `<span class="g dnp">${esc(raw)}</span>`;
    if (p.value == null) return `<span class="g joke" title="Doesn't count toward average">${esc(raw)}</span>`;
    const goat = p.letter === "S++" ? " 🐐" : "";
    const sp = spark && p.letter.startsWith("S") ? " sparkle" : "";
    return `<span class="g ${p.letter[0]}${big ? " big" : ""}${sp}" title="${esc(raw)} = ${p.value}">${esc(raw)}${raw.includes("🐐") ? "" : goat}</span>`;
  }
  function letterChip(letter, big) {
    if (!letter) return `<span class="g dnp">—</span>`;
    return `<span class="g ${letter[0]}${big ? " big" : ""}">${letter}</span>`;
  }
  function beverages(v) {
    if (v == null || v === "") return "—";
    const n = Number(v);
    if (!isNaN(n) && String(v).trim() !== "") {
      if (n <= 0) return `${esc(v)} ${n < 0 ? "🤷 (somehow)" : "🚱 sober"}`;
      return `<span class="bev">${"🍺".repeat(Math.min(n, 12))}</span> ${esc(v)}`;
    }
    const icon = /wine/i.test(v) ? "🍷 " : /many|lot|enough/i.test(v) ? "🍻 " : "🥤 ";
    return icon + esc(v);
  }

  // ---------- sections ----------
  function renderScoreboard(data, lb) {
    const rec = S.record(data.games);
    const post = (data.postseason || []).filter(S.isPlayed);
    const next = data.games.find((g) => !S.isPlayed(g));
    const leaders = lb.rows.filter((r) => r.rank === 1);
    const leaderTxt = !lb.gamesPlayed ? "TBD" : leaders.length === 1 ? leaders[0].friend : leaders.length === data.friends.length ? `${leaders.length}-way tie` : leaders.map((r) => r.friend).join(" & ");
    $("#scoreboard").innerHTML = `
      <div class="sb-cell"><div class="sb-label">Illini</div><div class="sb-val">${rec.text}</div>
        <div class="sb-sub">${post.length ? "Post " + S.record(post).text : `${32 - rec.w - rec.l} to play`}</div></div>
      <div class="sb-cell"><div class="sb-label">Leader</div><div class="sb-val">${esc(leaderTxt)}</div>
        <div class="sb-sub">${lb.gamesPlayed ? leaders[0].total + (leaders[0].total === 1 ? " pt" : " pts") : "tip-off soon"}</div></div>
      <div class="sb-cell"><div class="sb-label">Next</div><div class="sb-val">${next ? esc(next.opponent.replace(/^(at|neutral) /, "")) : "🏁"}</div>
        <div class="sb-sub">${next ? siteIcon(next.site) + " " + fmtDate(next.date) + (next.time ? " · " + esc(next.time) : "") : "season over"}</div></div>`;
    flipBoard();
  }

  function renderStandings(data, lb, av) {
    const played = data.games.filter(S.isPlayed);
    const all = S.allGames(data).filter(S.isPlayed);
    // fun stats
    let bev = 0, mystery = 0;
    all.forEach((g) => { const v = g.result.beverages; const n = Number(v); if (v != null && v !== "" && !isNaN(n)) bev += n; else if (v) mystery++; });
    const sGrades = av.players.reduce((s, p) => s + p.sCount, 0);
    const topPlayer = av.players.filter((p) => p.n).sort((a, b) => b.avg - a.avg)[0];
    const F = data.friends;
    const disputed = data.games.filter((g) => new Set(F.map((f) => g.picks[f])).size > 1).length;
    const contrarian = F.map((f) => ({ f, n: data.games.filter((g) => F.filter((o) => o !== f).every((o) => g.picks[o] !== g.picks[f])).length }))
      .sort((a, b) => b.n - a.n)[0];

    const rows = lb.rows.map((r) => {
      const imp = S.impliedRecord(data, r.friend);
      const pct = played.length ? Math.round((r.correct / played.length) * 100) : 0;
      return `<div class="lb-row r${r.rank}${th(r.friend)}">
        <div class="lb-rank">${r.rank === 1 && lb.gamesPlayed ? "👑" : "#" + r.rank}</div>
        ${avatar(data, r.friend, 54)}
        <div><div class="lb-name">${esc(r.friend)}${badge(r.friend)}</div>
          <div class="lb-detail">Picks ${r.correct}-${r.wrong}${played.length ? ` (${pct}%)` : ""} · bonus ${r.bonusPts} · predicted ${imp.text} · ${lockerLevel(data, r.total)}</div>
          <div class="bar"><i style="width:${pct}%"></i></div></div>
        <div class="lb-pts">${r.total}<small>PTS</small></div></div>`;
    }).join("");

    $("#tab-standings").innerHTML = `
      <h2>Standings <small>${lb.gamesPlayed}/32 games scored</small></h2>
      <div class="podium">${rows}</div>
      <div class="stat-grid">
        <div class="stat"><b>${S.record(data.games).text}</b><span>Illinois record</span></div>
        <div class="stat"><b>${bev}${mystery ? "+" : ""} 🍺</b><span>Beverages consumed${mystery ? ` (+${mystery} unquantifiable)` : ""}</span></div>
        <div class="stat"><b>${sGrades} ✨</b><span>S-tier grades handed out</span></div>
        <div class="stat"><b>${topPlayer ? esc(topPlayer.player.display) + " " + topPlayer.letter : "—"}</b><span>Top season average</span></div>
        <div class="stat"><b>${disputed}</b><span>Games the group disagreed on</span></div>
        <div class="stat"><b>${contrarian && contrarian.n ? esc(contrarian.f) : "—"}</b><span>Biggest contrarian${contrarian && contrarian.n ? ` (${contrarian.n} solo picks)` : ""}</span></div>
      </div>
      ${lockerRoomCard(data)}
      ${melonCard(data)}`;
  }

  function renderPicks(data) {
    const F = data.friends;
    const nextId = (data.games.find((g) => !S.isPlayed(g)) || {}).id;
    const body = data.games.map((g) => {
      const o = S.outcome(g);
      const res = o ? `<span class="result-pill ${o}">${o} ${g.result.illinois}-${g.result.opponent}</span>` : `<span class="result-pill tbd">—</span>`;
      const cells = F.map((f) => {
        const p = g.picks[f];
        const cls = o ? (p === o ? "right" : "wrong") : "";
        return `<td class="pc${th(f)}"><span class="pick ${cls}">${p}</span></td>`;
      }).join("");
      return `<tr class="${g.id === nextId ? "next" : ""}${isMsuGame(g) ? " rival" : ""}"><td>${g.id}</td>
        <td class="game"><div class="opp">${esc(g.opponent)}${isMsuGame(g) ? ` <span class="spartan-badge">⚔️ Rivalry</span>` : ""}</div><div class="meta">${siteIcon(g.site)} ${fmtDate(g.date)} · ${esc(g.tv)}</div></td>
        <td>${res}</td>${cells}</tr>`;
    }).join("");
    const foot = F.map((f) => `<td class="pc${th(f)}">${S.impliedRecord(data, f).text}</td>`).join("");
    $("#tab-picks").innerHTML = `
      <h2>The Picks <small>straight from the form</small></h2>
      <p class="hint">🟢 = nailed it · 🔴 = whiffed · highlighted row = next game</p>
      <div class="table-wrap"><table>
        <thead><tr><th>#</th><th style="text-align:left">Game</th><th>Result</th>${F.map((f) => `<th class="${th(f).trim()}">${THEMES[f] === "msu" ? "🛡️" : ""}${esc(f)}</th>`).join("")}</tr></thead>
        <tbody>${body}</tbody>
        <tfoot><tr><td></td><td class="game">Predicted record</td><td></td>${foot}</tr></tfoot>
      </table></div>`;
  }

  function renderGrades(data, av) {
    const games = S.allGames(data).filter(S.isPlayed);
    const cards = av.players.filter((p) => p.n).sort((a, b) => b.avg - a.avg).map((p) => `
      <div class="avg-card">${letterChip(p.letter, true)}
        <div><div class="who">${esc(p.player.display)}</div><div class="sub">${p.n} graded${p.sCount ? ` · ${p.sCount}× S-tier` : ""}</div></div>
        <div class="num">${p.player.number}</div></div>`).join("");
    const staffCards = av.staff.filter((s) => s.n).map((s) => `
      <div class="avg-card staff">${letterChip(s.letter, true)}
        <div><div class="who">${esc(s.label)}</div><div class="sub">${s.n} graded</div></div></div>`).join("");

    if (!games.length) {
      $("#tab-grades").innerHTML = `<h2>Report Card</h2>
        <div class="empty"><div class="big">📝</div><p><b>No grades yet.</b><br>The red pen comes out after the first game.</p></div>`;
      return;
    }
    const head = games.map((g) => {
      const o = S.outcome(g);
      return `<th class="gh">${esc(g.opponent.replace(/^neutral /, "vs "))}<span class="res ${o}">${o} ${g.result.illinois}-${g.result.opponent}</span></th>`;
    }).join("");
    const playerRows = av.players.filter((p) => games.some((g) => (g.result.grades || {})[p.player.name])).map((p) => `<tr><td><b>${esc(p.player.display)}</b> <small>#${p.player.number}</small></td>
      <td>${letterChip(p.letter)}</td>${games.map((g) => `<td>${gradeChip((g.result.grades || {})[p.player.name])}${retBadge(g, p.player.name)}</td>`).join("")}</tr>`).join("");
    const staffRows = av.staff.map((s, i) => `<tr class="staff${i === 0 ? " staff-first" : ""}"><td><b>${esc(s.label)}</b></td>
      <td>${letterChip(s.letter)}</td>${games.map((g) => `<td>${gradeChip(g.result[s.key])}</td>`).join("")}</tr>`).join("");

    $("#tab-grades").innerHTML = `
      <h2>Report Card <small>season averages</small></h2>
      <div class="avg-grid">${cards}${staffCards}</div>
      <h2>Every Grade <small>swipe sideways →</small></h2>
      <div class="table-wrap"><table class="grades-table">
        <thead><tr><th>Player</th><th>Avg</th>${head}</tr></thead>
        <tbody>${playerRows}${staffRows}</tbody>
      </table></div>`;
  }

  function renderLog(data) {
    const F = data.friends;
    const played = S.allGames(data).filter(S.isPlayed).sort((a, b) => (a.date < b.date ? 1 : -1));
    const cards = played.map((g) => {
      const r = g.result, o = S.outcome(g);
      const graded = data.roster.map((p) => ({ p, raw: (r.grades || {})[p.name], v: S.parseGrade((r.grades || {})[p.name]) }))
        .filter((x) => x.raw && !x.v.dnp);
      const best = graded.filter((x) => x.v.value != null).sort((a, b) => b.v.value - a.v.value)[0];
      const mini = graded.map((x) => `<span class="mg">${esc(x.p.display)} ${gradeChip(x.raw, false, r.spotlight === x.p.name)}${retBadge(g, x.p.name)}</span>`).join("");
      const pickLine = g.picks ? F.map((f) => `${fname(f)} <b class="${g.picks[f] === o ? "ok" : "no"}">${g.picks[f] === o ? "✓" : "✗"}</b>`).join(" · ") : "Postseason — no picks on the line";
      return `<article class="game-card">
        <div class="gc-head ${o}"><div><div class="opp">${o === "W" ? "🔥" : "🧊"} ${esc(g.round ? g.round + ": " : "")}${esc(g.opponent)}</div>
          <div class="date">${siteIcon(g.site)} ${fmtDate(g.date)}${g.tv ? " · " + esc(g.tv) : ""}</div></div>
          <div class="gc-score">${r.illinois}-${r.opponent}<small>${o === "W" ? "WIN" : "LOSS"}</small></div></div>
        <div class="gc-body">
          ${r.spotlight ? `<div class="spot-banner">✨ Spotlight: <b>${esc(r.spotlight)}</b>${r.notes ? " · " + esc(r.notes) : ""}</div>` : ""}
          <div class="vibes">
            <div class="vibe"><div class="lbl">🍺 Beverages</div><div class="val">${beverages(r.beverages)}</div></div>
            <div class="vibe"><div class="lbl">📈 Projection</div><div class="val">${esc(r.projection || "—")}</div></div>
            <div class="vibe"><div class="lbl">🧑‍🏫 Coaches</div><div class="val">${gradeChip(r.coaches)}</div></div>
            <div class="vibe"><div class="lbl">📣 Crowd</div><div class="val">${gradeChip(r.crowd)}</div></div>
            <div class="vibe"><div class="lbl">🎩 Opp. coach style</div><div class="val">${gradeChip(r.opposingCoach)}</div></div>
            <div class="vibe"><div class="lbl">🦓 Refs</div><div class="val">${gradeChip(r.refs)}</div></div>
          </div>
          ${best ? `<div class="star">⭐ Star of the night: <b>${esc(best.p.display)}</b> ${gradeChip(best.raw)}</div>` : ""}
          ${mini ? `<div class="mini-grades">${mini}</div>` : ""}
          ${r.notes ? `<p class="notes">${esc(r.notes)}</p>` : ""}
          <div class="picks-line">Picks: ${pickLine}</div>
        </div></article>`;
    }).join("");
    const upcoming = data.games.filter((g) => !S.isPlayed(g));
    const up = upcoming.map((g) => `<li><span>${siteIcon(g.site)} ${esc(g.opponent)}</span><span>${fmtDate(g.date)} · ${g.time ? esc(g.time) : "time TBD"}${g.tv && g.tv !== "TBD" ? " · " + esc(g.tv) : ""}</span></li>`).join("");
    $("#tab-log").innerHTML = `
      <h2>Game Log <small>newest first</small></h2>
      ${cards ? `<div class="log-list">${cards}</div>` : `<div class="empty"><div class="big">🍺</div><p><b>No games logged yet.</b><br>Hydrate accordingly.</p></div>`}
      ${upcoming.length ? `<details class="upcoming"${cards ? "" : " open"}><summary>📅 Still to play (${upcoming.length})</summary><ul class="up-list">${up}</ul></details>` : ""}`;
  }

  function renderQuestions(data, lb) {
    const F = data.friends;
    const qs = lb.questions.reduce((m, q) => ((m[q.id] = q), m), {});
    const ilFinal = lb.ilRecord.status === "final";
    const rec = S.record(data.games);
    const ilCard = `<div class="q-card"><div class="q-head"><h3>Illinois Record <small>(from your 32 picks)</small></h3>
        <span class="q-worth">3 to closest · <span class="badge ${ilFinal ? "final" : ""}">${ilFinal ? "final" : "live"}</span></span></div>
      <div class="q-answers">${F.map((f) => {
        const pts = lb.rows.find((r) => r.friend === f).bonus.il_record;
        return `<div class="q-ans${th(f)}"><span class="who">${esc(f)}</span><span class="txt">${S.impliedRecord(data, f).text}</span>
          <span class="pts ${pts ? "got" : ""}">${ilFinal ? "+" + pts : ""}</span></div>`;
      }).join("")}</div>
      <div class="q-actual">Currently: <b>${rec.text}</b></div></div>`;

    const cards = data.questions.map((q) => {
      const s = qs[q.id];
      const fin = s.status === "final";
      return `<div class="q-card"><div class="q-head"><h3>${esc(q.label)}</h3>
          <span class="q-worth">${esc(q.points)} · <span class="badge ${fin ? "final" : ""}">${fin ? "final" : "open"}</span></span></div>
        <div class="q-answers">${F.map((f) => {
          const pts = s.points[f];
          return `<div class="q-ans${th(f)}"><span class="who">${esc(f)}</span><span class="txt">${esc(q.answers[f])}</span>
            <span class="pts ${pts ? "got" : ""}">${fin ? "+" + (pts || 0) : ""}</span></div>`;
        }).join("")}</div>
        ${q.actual != null && q.actual !== "" ? `<div class="q-actual">Answer: <b>${esc(q.actual)}</b></div>` : ""}</div>`;
    }).join("");
    $("#tab-questions").innerHTML = `<h2>Season Questions <small>word-for-word, typos and all</small></h2>${ilCard}${cards}`;
  }

  // ---------- motion helpers ----------
  const reduceMotion = () => !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  // Scoreboard: split-flap ("departures board") flip whenever a value changes (and on first load).
  const lastBoard = {};
  function flipBoard() {
    document.querySelectorAll("#scoreboard .sb-val").forEach((el, ci) => {
      const txt = el.textContent;
      const prev = lastBoard[ci];
      lastBoard[ci] = txt;
      if (prev === txt || reduceMotion()) return;
      flipValue(el, txt, ci * 160);
    });
  }
  function flipValue(el, txt, delay) {
    const UP = "ABCDEFGHIJKLMNOPQRSTUVWXYZ", LO = "abcdefghijklmnopqrstuvwxyz", DIG = "0123456789";
    const rnd = (ch) => { const set = /[0-9]/.test(ch) ? DIG : /[a-z]/.test(ch) ? LO : /[A-Z]/.test(ch) ? UP : null; return set ? set[Math.floor(Math.random() * set.length)] : ch; };
    el.textContent = "";
    const spans = Array.from(txt).map((ch) => { const s = document.createElement("span"); s.className = "flap"; s.textContent = ch; el.appendChild(s); return s; });
    spans.forEach((s) => { s.style.width = s.getBoundingClientRect().width + "px"; });
    el.classList.add("flipping");
    let pending = 0;
    const done = () => { if (--pending <= 0 && el.isConnected && el.classList.contains("flipping")) { el.classList.remove("flipping"); el.textContent = txt; } };
    spans.forEach((s, i) => {
      const fin = s.textContent;
      if (!/[A-Za-z0-9]/.test(fin)) return;
      pending++;
      const steps = Math.min(7 + i * 2, 18);
      let k = 0;
      s.textContent = rnd(fin);
      const tick = () => {
        k++;
        s.classList.remove("tick"); void s.offsetWidth; s.classList.add("tick");
        s.textContent = k >= steps ? fin : rnd(fin);
        if (k < steps) setTimeout(tick, 70); else done();
      };
      setTimeout(tick, delay + 120 + i * 40);
    });
    if (!pending) { el.classList.remove("flipping"); el.textContent = txt; }
  }

  // ---------- tabs ----------
  function setupTabs() {
    const nav = document.getElementById("tabs");
    const main = document.querySelector("main");
    const buttons = Array.from(nav.querySelectorAll("button"));
    const order = buttons.map((b) => b.dataset.tab);
    const panels = Array.from(document.querySelectorAll(".panel"));
    const valid = (id) => !!document.getElementById("tab-" + id);
    const OUT_MS = 210, IN_MS = 320; // ~0.5 s page change in total
    let current = null, running = [];

    // sliding orange highlight
    const ink = document.createElement("span");
    ink.className = "tab-ink";
    ink.setAttribute("aria-hidden", "true");
    nav.prepend(ink);
    nav.classList.add("has-ink");
    const moveInk = (instant) => {
      const btn = buttons.find((b) => b.dataset.tab === current);
      if (!btn) return;
      if (instant) ink.style.transition = "none";
      ink.style.transform = `translate(${btn.offsetLeft}px, ${btn.offsetTop}px)`;
      ink.style.width = btn.offsetWidth + "px";
      ink.style.height = btn.offsetHeight + "px";
      if (instant) { void ink.offsetWidth; ink.style.transition = ""; }
      if (nav.scrollWidth > nav.clientWidth) {
        const left = btn.offsetLeft - (nav.clientWidth - btn.offsetWidth) / 2;
        nav.scrollTo({ left, behavior: instant || reduceMotion() ? "auto" : "smooth" });
      }
    };
    window.addEventListener("resize", () => moveInk(true));
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => moveInk(true));

    const stopRunning = () => { running.forEach((a) => a.cancel()); running = []; };
    const originFor = (el) => { const r = el.getBoundingClientRect(); return `${r.width / 2}px ${Math.max(0, window.innerHeight / 2 - r.top)}px`; };
    const cascade = (panel) => {
      Array.from(panel.children).slice(0, 12).forEach((el, i) => {
        running.push(el.animate(
          [{ opacity: 0, transform: "translateY(18px)" }, { opacity: 1, transform: "none" }],
          { duration: 420, delay: 90 + i * 70, easing: "cubic-bezier(.2,.8,.2,1)", fill: "backwards" }));
      });
    };

    // show a tab. opts.animate=false → instant; opts.from = starting transform of the outgoing panel (after a drag)
    const show = (id, opts = {}) => {
      if (!valid(id)) id = "standings";
      const animate = opts.animate !== false && !reduceMotion() && !!main.animate;
      buttons.forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tab === id)));
      try { localStorage.setItem("illini-tab", id); } catch (e) { /* ignore */ }
      const next = document.getElementById("tab-" + id);
      const prev = panels.find((p) => p.classList.contains("active"));
      const first = current === null;
      current = id;
      moveInk(first || !animate);
      stopRunning();
      if (prev === next) {
        if (opts.from) next.style.transform = next.style.opacity = "";
        if (first && animate) cascade(next);
        return;
      }
      const swap = () => {
        panels.forEach((p) => { p.classList.toggle("active", p === next); p.style.transform = p.style.opacity = ""; });
      };
      if (!animate || !prev) { swap(); if (animate) cascade(next); return; }
      prev.style.transformOrigin = originFor(prev);
      const out = prev.animate(
        [{ opacity: opts.fromOpacity == null ? 1 : opts.fromOpacity, transform: opts.from || "none" }, { opacity: 0, transform: "scale(.88)" }],
        { duration: OUT_MS, easing: "cubic-bezier(.4,0,1,1)", fill: "forwards" });
      running.push(out);
      out.onfinish = () => {
        swap();
        out.cancel();
        const nav = document.getElementById("tabs");
        { const mt = document.querySelector("main").offsetTop; if (window.scrollY > mt) window.scrollTo({ top: mt }); }
        next.style.transformOrigin = originFor(next);
        running.push(next.animate(
          [{ opacity: 0, transform: "scale(1.1)" }, { opacity: 1, transform: "none" }],
          { duration: IN_MS, easing: "cubic-bezier(.2,.8,.2,1)" }));
        cascade(next);
      };
    };
    const go = (id, opts) => {
      if (id === current && !opts) return;
      show(id, opts);
      history.replaceState(null, "", "#" + id);
      if (reduceMotion() || !main.animate) { { const mt = document.querySelector("main").offsetTop; if (window.scrollY > mt) window.scrollTo({ top: mt }); } }
    };
    buttons.forEach((b) => b.addEventListener("click", () => go(b.dataset.tab)));
    window.addEventListener("hashchange", () => show(location.hash.slice(1)));

    // phone swipe on the content area (same order as the tab bar)
    const hScroller = (el) => {
      for (; el && el !== main && el !== document.body; el = el.parentElement) {
        const ox = getComputedStyle(el).overflowX;
        if ((ox === "auto" || ox === "scroll") && el.scrollWidth > el.clientWidth + 1) return el;
      }
      return null;
    };
    let t0 = null;
    const resetDrag = (p) => { if (p) { p.style.transform = ""; p.style.opacity = ""; } };
    main.addEventListener("touchstart", (e) => {
      t0 = null;
      if (e.touches.length !== 1) return;
      if (hScroller(e.target) || e.target.closest("input, textarea, select")) return; // let tables scroll sideways
      const t = e.touches[0];
      t0 = { x: t.clientX, y: t.clientY, time: Date.now(), lock: null, dx: 0 };
    }, { passive: true });
    main.addEventListener("touchmove", (e) => {
      if (!t0) return;
      if (e.touches.length !== 1) { resetDrag(main.querySelector(".panel.active")); t0 = null; return; }
      const t = e.touches[0], dx = t.clientX - t0.x, dy = t.clientY - t0.y;
      if (!t0.lock) {
        if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
        t0.lock = Math.abs(dx) > Math.abs(dy) * 1.3 ? "h" : "v"; // vertical → normal page scroll
      }
      if (t0.lock !== "h") return;
      e.preventDefault();
      t0.dx = dx;
      if (reduceMotion()) return;
      const i = order.indexOf(current), edge = (dx > 0 && i === 0) || (dx < 0 && i === order.length - 1);
      const p = main.querySelector(".panel.active");
      const shift = dx * (edge ? 0.12 : 0.35);
      p.style.transformOrigin = originFor(p);
      p.style.transform = `translateX(${shift}px) scale(${1 - Math.min(Math.abs(dx), 300) / 3000})`;
      p.style.opacity = String(1 - Math.min(Math.abs(dx), 300) / 900);
    }, { passive: false });
    const endSwipe = (cancelled) => {
      if (!t0) return;
      const s = t0; t0 = null;
      if (s.lock !== "h") return;
      const p = main.querySelector(".panel.active");
      const dt = Math.max(1, Date.now() - s.time), i = order.indexOf(current);
      const fast = Math.abs(s.dx) > 30 && Math.abs(s.dx) / dt > 0.45;
      const target = cancelled ? -1 : s.dx < 0 ? i + 1 : i - 1;
      if ((Math.abs(s.dx) > 70 || fast) && target >= 0 && target < order.length) {
        go(order[target], { from: p.style.transform || "none", fromOpacity: parseFloat(p.style.opacity || "1") });
      } else if (p.style.transform) {
        const from = p.style.transform, op = p.style.opacity || "1";
        resetDrag(p);
        if (!reduceMotion()) running.push(p.animate([{ transform: from, opacity: op }, { transform: "none", opacity: 1 }], { duration: 260, easing: "cubic-bezier(.2,.8,.2,1)" }));
      }
    };
    main.addEventListener("touchend", () => endSwipe(false));
    main.addEventListener("touchcancel", () => endSwipe(true));

    let start = location.hash.slice(1);
    if (!valid(start)) { try { start = localStorage.getItem("illini-tab"); } catch (e) { start = null; } }
    show(start);
  }

  // ---------- past seasons (from the old grade sheet) ----------
  function gameTable(s) {
    const games = s.games;
    const head = games.map((g) => `<th class="gh${g.phase === "post" ? " post" : ""}">${esc(g.opponent)}</th>`).join("");
    const pRows = s.players.map((p) => `<tr><td><b>${esc(p)}</b></td>${games.map((g) => `<td>${gradeChip((g.grades || {})[p])}</td>`).join("")}</tr>`).join("");
    const sRows = [["coaches", "Coaches"], ["crowd", "Crowd"], ["crowdFemale", "Crowd (female)"], ["opposingCoach", "Opp. coach style"], ["refs", "Refs"]]
      .filter(([k]) => games.some((g) => g[k]))
      .map(([k, label], i) => `<tr class="staff${i === 0 ? " staff-first" : ""}"><td><b>${label}</b></td>${games.map((g) => `<td>${gradeChip(g[k])}</td>`).join("")}</tr>`).join("");
    return `<div class="table-wrap" style="margin-top:8px"><table class="grades-table">
      <thead><tr><th>Player</th>${head}</tr></thead><tbody>${pRows}${sRows}</tbody></table></div>`;
  }

  function compareHtml(s, data) {
    const a = s.actual;
    if (!a) return "";
    const P = s.predictions || {};
    const F = data.friends.filter((f) => Object.values(P).some((r) => r && r[f] != null));
    const roundCode = (t) => {
      const x = String(t || "").toLowerCase().replace(/\s+/g, "");
      if (/final|f4/.test(x)) return "F4";
      if (/^s16|sweet/.test(x)) return "S16";
      if (/^e8|elite/.test(x)) return "E8";
      if (/^r32|second/.test(x)) return "R32";
      return x;
    };
    const cell = (v, ok) => {
      const cls = ok === true ? "hit" : ok === false ? "miss" : "";
      return `<span class="cmp ${cls}">${esc(v == null ? "—" : v)}${ok === true ? " ✓" : ""}</span>`;
    };
    const row = (label, actual, key, test) => {
      const pred = P[key] || {};
      const cells = F.map((f) => {
        const v = pred[f];
        return `<td>${cell(v, v == null || actual == null || actual === "" ? null : test(v))}</td>`;
      }).join("");
      return `<tr><td><b>${label}</b></td><td><b>${esc(actual || "—")}</b></td>${cells}</tr>`;
    };
    const rows = [
      row("Record", a.record, "Record", (v) => v === a.record),
      row("Big Ten", a.conf, "Conference record", (v) => v === a.conf),
      row("Seed", a.seed, "Tourney seed", (v) => parseInt(v, 10) === parseInt(a.seed, 10)),
      row("NCAA finish", a.finishShort || a.finish, "Tourney finish", (v) => roundCode(v) === a.finishCode),
      row("Best win", a.bestWin, "Best win", (v) => String(v).toLowerCase() === String(a.bestWin).toLowerCase()),
      row("Worst loss", a.worstLoss, "Worst loss", (v) => String(v).toLowerCase() === String(a.worstLoss).toLowerCase()),
      row("MVP", a.mvp, "MVP", (v) => String(v).toLowerCase() === String(a.mvp).toLowerCase()),
    ].join("");
    return `<h3 class="ph">Predictions vs. actual</h3>
      <div class="table-wrap"><table class="cmp-table">
        <thead><tr><th>Stat</th><th>Actual</th>${F.map((f) => `<th>${esc(f)}</th>`).join("")}</tr></thead>
        <tbody>${rows}</tbody></table></div>
      <p class="hint">✓ = right. Best win, worst loss and MVP get marked once they're decided.</p>`;
  }

  // ---------- characters (sports-card busts that level up with points) ----------
  function lockerLevel(data, pts) {
    const L = levelFor(data, pts), ms = data.milestones || [];
    return L ? ms[L - 1].name : "Base look";
  }
  function levelFor(data, pts) {
    return (data.milestones || []).filter((m) => pts >= m.pts).length;
  }
  function leaderNames(lb) {
    const top = lb.rows.length ? Math.max(...lb.rows.map((r) => r.total)) : 0;
    return top > 0 ? lb.rows.filter((r) => r.total === top).map((r) => r.friend) : [];
  }
  function shade(hex, f) {
    const n = parseInt(hex.replace("#", ""), 16);
    const ch = (v) => Math.max(0, Math.min(255, Math.round(v * f)));
    const r = ch((n >> 16) & 255), g = ch((n >> 8) & 255), b = ch(n & 255);
    return "#" + [r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("");
  }
  function avatar(data, friend, px) {
    const c = (data.characters || {})[friend];
    if (!c) return "";
    const lb = S.leaderboard(data);
    const row = lb.rows.find((r) => r.friend === friend) || { total: 0 };
    const L = levelFor(data, row.total);
    const onFire = leaderNames(lb).includes(friend) && lb.gamesPlayed > 0;
    const slug = friend.toLowerCase().replace(/\W/g, "");
    const src = `img/portraits/${slug}-L${L}${onFire ? "-fire" : ""}.svg`;
    return `<div class="avatar${onFire ? " on-fire" : ""}" style="width:${px}px;height:${px}px">
      <img src="${src}" alt="${esc(friend)}'s card" width="${px}" height="${px}" loading="lazy"></div>`;
  }

  function lockerRoomCard(data) {
    const lb = S.leaderboard(data);
    const ms = data.milestones || [];
    const cards = data.friends.map((f) => {
      const row = lb.rows.find((r) => r.friend === f) || { total: 0 };
      const L = levelFor(data, row.total);
      const cur = L ? ms[L - 1] : null;
      const next = ms[L];
      const leader = leaderNames(lb).includes(f) && lb.gamesPlayed > 0;
      const egg = data.easterEgg || {};
      const eggOn = egg.active && egg.judge === f && data.games.some((g) => g.id === egg.gameId && !S.isPlayed(g));
      return `<div class="locker-card${eggOn ? " egg" : ""}">${avatar(data, f, 110)}
        <div class="locker-name">${esc(f)}${badge(f)}</div>
        <div class="locker-credits"><b>${row.total}</b> pts</div>
        <div class="locker-sub">${cur ? esc(cur.name) + " · " + esc(cur.look) : "Base look"}</div>
        <div class="locker-sub">${next ? (next.pts - row.total) + (next.pts - row.total === 1 ? " pt" : " pts") + " to " + esc(next.name) : "Max level"}${leader ? " · 🔥 on fire" : ""}</div></div>`;
    }).join("");
    const ladder = ms.map((m, i) => `<li><span><b>${m.pts} pts</b> · ${esc(m.name)}</span><span>${esc(m.look)}</span></li>`).join("");
    return `<div class="card locker">
      <h3>🏆 Locker Room <small>your card levels up with points</small></h3>
      <p class="hint">Each new milestone adds to the look, and the points leader's card catches fire.</p>
      <div class="locker-grid">${cards}</div>
      <details><summary>Milestone ladder</summary><ul class="shop-list">${ladder}</ul></details>
    </div>`;
  }

  // Easter egg: tap the judge's portrait 10 times to open the celebrity judge booth.
  let eggTaps = 0, eggTimer = null;
  document.addEventListener("click", (e) => {
    const av = e.target.closest(".locker-card.egg .avatar");
    if (!av) return;
    const card = av.closest(".locker-card");
    eggTaps++;
    clearTimeout(eggTimer);
    eggTimer = setTimeout(() => { eggTaps = 0; delete card.dataset.left; }, 3000);
    av.classList.remove("egg-tap"); void av.offsetWidth; av.classList.add("egg-tap");
    if (eggTaps >= 6 && eggTaps < 10) card.dataset.left = 10 - eggTaps;
    if (eggTaps >= 10) {
      eggTaps = 0; delete card.dataset.left;
      av.classList.add("egg-open");
      setTimeout(() => { location.href = "judge.html"; }, 650);
    }
  });

  // Coming Back from the judge page (phone back/forward cache): put the portrait back.
  window.addEventListener("pageshow", () => {
    eggTaps = 0;
    document.querySelectorAll(".locker-card.egg").forEach((c) => {
      delete c.dataset.left;
      const a = c.querySelector(".avatar"); if (a) a.classList.remove("egg-open", "egg-tap");
    });
  });

  // ---------- watermelon corner (meme) ----------
  function melonSvg(frac) {
    const f = Math.max(0, Math.min(1, frac));
    const r = f > 0 ? 10 + 34 * f : 0;
    return `<svg class="melon" viewBox="0 0 140 100" role="img" aria-label="Watermelon ${Math.round(f * 100)}% eaten">
      <defs><mask id="bite-meter"><rect width="140" height="100" fill="#fff"/><circle cx="122" cy="24" r="${r}" fill="#000"/></mask></defs>
      <g mask="url(#bite-meter)">
        <ellipse cx="70" cy="62" rx="62" ry="34" fill="#2e7d32"/>
        <ellipse cx="70" cy="62" rx="54" ry="27" fill="#e8f5e9"/>
        <ellipse cx="70" cy="62" rx="50" ry="23" fill="#ff3b5c"/>
        <g fill="none" stroke="#f7d774" stroke-width="2.2" stroke-linecap="round">
          <path d="M34 56 q4 -5 8 0 t8 0 t8 0 t8 0 t8 0 t8 0 t8 0 t8 0"/>
          <path d="M36 63 q4 5 8 0 t8 0 t8 0 t8 0 t8 0 t8 0 t8 0 t8 0"/>
          <path d="M40 70 q4 -5 8 0 t8 0 t8 0 t8 0 t8 0 t8 0 t8 0"/>
          <path d="M44 50 q4 4 8 0 t8 0 t8 0 t8 0 t8 0 t8 0"/>
        </g>
        <path d="M92 48 l9 -4" stroke="#43a047" stroke-width="3" stroke-linecap="round"/>
        <circle cx="46" cy="44" r="0" fill="none"/>
        <ellipse cx="104" cy="66" rx="5" ry="3.5" fill="#fff3c4" stroke="#f7d774" stroke-width="1"/><circle cx="104" cy="66" r="1.8" fill="#ff9800"/>
        <g fill="#1b1b1b"><circle cx="50" cy="60" r="2"/><circle cx="70" cy="54" r="2"/><circle cx="90" cy="60" r="2"/><circle cx="62" cy="70" r="2"/><circle cx="82" cy="70" r="2"/></g>
      </g></svg>`;
  }

  function melonCard(data) {
    const F = data.friends;
    const played = data.games.filter(S.isPlayed);
    const n = played.length;
    const wins = S.record(data.games).w;
    const frac = data.games.length ? wins / data.games.length : 0;
    let award;
    if (!n) {
      award = "Nobody's rotten yet. The first wrong pick gets the award.";
    } else {
      const c = F.map((f) => ({ f, c: played.filter((g) => g.picks[f] === S.outcome(g)).length }));
      const min = Math.min(...c.map((x) => x.c));
      const low = c.filter((x) => x.c === min).map((x) => x.f);
      award = low.length === F.length
        ? `Everyone is equally rotten (${min}/${n} right).`
        : `${low.map(esc).join(" &amp; ")} · ${min}/${n} picks right`;
    }
    return `<div class="card melon-card">
      <h3>🍉 The Watermelon Corner</h3>
      <div class="melon-row">
        ${melonSvg(frac)}
        <div>
          <div class="melon-pct">${Math.round(frac * 100)}% eaten</div>
          <p class="hint">The melon gets bitten a little more with every Illinois win (${wins}/${data.games.length} so far).</p>
        </div>
      </div>
      <div class="award"><b>Watermelon Award</b> <span class="award-sub">for the most wrong picks</span><div class="award-name">${award}</div></div>
    </div>`;
  }

  function exhibitHtml(data) {
    const m = (data.memes || {}).watermelon;
    if (!m) return "";
    return `<div class="card exhibit"><h3>🍉 ${esc(m.title)}</h3>
      <p class="hint">${esc(m.event)}</p>
      <div class="photos">${m.photos.map((src, i) => `<a href="${esc(src)}" target="_blank" rel="noopener"><img src="${esc(src)}" alt="Exhibit photo ${i + 1}" loading="lazy"></a>`).join("")}</div>
      <p class="caption">${esc(m.caption)}</p></div>`;
  }

  function historyHtml(data) {
    const H = data.history || [];
    if (!H.length) return "";
    const chips = (obj) => Object.entries(obj).map(([n, g]) => `<span class="mg">${esc(n)} ${letterChip(g)}</span>`).join("");
    const preds = (p) => Object.entries(p).map(([q, a]) => `<h3 class="ph">${esc(q)}</h3><div class="q-answers">${
      Object.entries(a).map(([who, txt]) => `<div class="q-ans"><span class="who">${esc(who)}</span><span class="txt">${esc(txt)}</span></div>`).join("")}</div>`).join("");
    return `<h2 class="past">Past Seasons <small>from your old grade sheet</small></h2>` + exhibitHtml(data) + H.map((s) => `
      <div class="card">
        <h3>${esc(s.season)} <span class="badge">${esc(s.note || "")}</span></h3>
        <p class="hint">Season averages</p>
        <div class="mini-grades">${chips(s.averages.players)}</div>
        <p class="hint">Staff</p>
        <div class="mini-grades">${chips(s.averages.staff)}</div>
        ${s.games ? `<details><summary>Game-by-game grades (${s.games.length} games, swipe →)</summary>${gameTable(s)}</details>` : ""}
        ${s.actual ? `<p class="hint"><b>Actual:</b> ${esc(s.actual.record)} overall · ${esc(s.actual.conf)} Big Ten · ${esc(s.actual.seed)} seed · ${esc(s.actual.finish)}</p>` : ""}
        ${compareHtml(s, data)}
        <details><summary>Friends' old predictions (full list)</summary>${preds(s.predictions)}</details>
      </div>`).join("");
  }

  // ---------- hype package (data.json → hype). Everything here switches itself off after hype.until ----------
  let HYPE = null; // { h, game, player } while the hype window is open
  function hypeInfo(data, now) {
    const h = data.hype;
    if (!h || !h.active) return null;
    const until = Date.parse(h.until);
    if (!isNaN(until) && now >= until) return null;
    const game = S.allGames(data).find((g) => g.id === h.gameId);
    if (!game) return null;
    const player = data.roster.find((p) => p.name === h.player) || { name: h.player, display: h.player, number: "" };
    return { h, game, player, until };
  }
  const isReturn = (g, name) => !!(HYPE && g.id === HYPE.h.gameId && name === HYPE.h.player);
  const retBadge = (g, name) => (isReturn(g, name) ? `<span class="ret-badge">${esc(HYPE.h.badge || "")}</span>` : "");
  function hypePhase(x, now) {
    if (S.isPlayed(x.game)) return "final";
    const tip = Date.parse(x.h.tipoff);
    return !isNaN(tip) && now >= tip ? "live" : "before";
  }
  const fill = (s, x) => esc(String(s || "").replace(/\{player\}/g, x.player.display));
  const pad2 = (n) => String(n).padStart(2, "0");
  function countdownText(ms) {
    const t = Math.max(0, Math.floor(ms / 1000));
    const d = Math.floor(t / 86400), hh = Math.floor((t % 86400) / 3600), mm = Math.floor((t % 3600) / 60), ss = t % 60;
    return `${d ? d + "d " : ""}${pad2(hh)}h ${pad2(mm)}m ${pad2(ss)}s`;
  }
  function tipText(x) {
    const g = x.game;
    let wd = "";
    try { wd = new Date(Date.parse(x.h.tipoff)).toLocaleDateString("en-US", { weekday: "short", timeZone: "America/Chicago" }) + " "; } catch (e) { /* ignore */ }
    return `${wd}${fmtDate(g.date)}${g.time ? " · " + esc(g.time) : ""}`;
  }
  function jerseySvg(x) {
    const nm = esc(String(x.player.display).toUpperCase()), num = esc(x.player.number);
    return `<svg viewBox="0 0 200 170" role="img" aria-label="${esc(x.player.display)} jersey graphic">
      <defs><pattern id="hype-dots" width="8" height="8" patternUnits="userSpaceOnUse"><circle cx="4" cy="4" r="1.6" fill="#13294B" opacity=".22"/></pattern>
        <radialGradient id="hype-glow" cx="50%" cy="45%" r="60%"><stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>
      <rect width="200" height="170" fill="#efe3cc"/><rect width="200" height="170" fill="url(#hype-dots)"/>
      <g stroke="#FF5F05" stroke-width="6" opacity=".9">${[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((a) => `<line x1="100" y1="88" x2="${100 + 160 * Math.cos(a * Math.PI / 180)}" y2="${88 + 160 * Math.sin(a * Math.PI / 180)}" opacity=".18"/>`).join("")}</g>
      <circle cx="100" cy="88" r="70" fill="url(#hype-glow)"/>
      <path d="M68 22 q32 26 64 0 l30 12 l10 40 l-22 8 l0 82 h-100 v-82 l-22 -8 l10 -40 z" fill="#FF5F05" stroke="#13294B" stroke-width="4" stroke-linejoin="round"/>
      <path d="M68 22 q32 26 64 0" fill="none" stroke="#13294B" stroke-width="9"/>
      <text x="100" y="66" text-anchor="middle" font-family="Bebas Neue, Impact, Arial Narrow, sans-serif" font-size="17" letter-spacing="2" fill="#13294B">${nm}</text>
      <text x="100" y="140" text-anchor="middle" font-family="Bebas Neue, Impact, Arial Narrow, sans-serif" font-size="78" fill="#fff" stroke="#13294B" stroke-width="3" paint-order="stroke">${num}</text>
    </svg>`;
  }
  function hypeBannerHtml(x, now) {
    const L = x.h.labels || {}, g = x.game;
    const where = [`vs ${esc(g.opponent.replace(/^(at|neutral) /i, ""))}`, esc(x.h.venue || ""), esc(g.tv || "")].filter(Boolean).join(" · ");
    const ph = hypePhase(x, now);
    if (ph === "final") {
      const raw = (g.result.grades || {})[x.h.player];
      const has = raw != null && raw !== "";
      return `<div class="hb-main">${has ? `${fill(L.result, x)} ${gradeChip(raw, true)}` : fill(L.noGrade, x)}</div>
        <div class="hb-sub">${where} · ${S.outcome(g)} ${g.result.illinois}-${g.result.opponent}</div>`;
    }
    if (ph === "live") return `<div class="hb-main"><i class="live-dot" aria-hidden="true"></i>${fill(L.live, x)}</div><div class="hb-sub">${where}</div>`;
    return `<div class="hb-main">${fill(L.countdown, x)} <b class="hb-clock">${countdownText(Date.parse(x.h.tipoff) - now)}</b></div>
      <div class="hb-sub">${where} · ${tipText(x)}</div>`;
  }
  function renderHype(data) {
    const now = Date.now();
    HYPE = hypeInfo(data, now);
    const old = document.getElementById("hype");
    if (old) old.remove();
    if (!HYPE) return;
    const x = HYPE, h = x.h, g = x.game, L = h.labels || {};
    let today = "";
    try { today = new Date(now).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "America/Chicago" }); } catch (e) { today = new Date(now).toDateString(); }
    const o = S.outcome(g);
    const picks = g.picks ? `<h4>${esc(L.picks || "")}</h4><ul class="np-picks">${data.friends.map((f) => `<li>${fname(f)} <b class="${o ? (g.picks[f] === o ? "ok" : "no") : ""}">${esc(g.picks[f])}</b></li>`).join("")}</ul>` : "";
    const sec = document.createElement("section");
    sec.id = "hype";
    sec.className = "hype";
    sec.setAttribute("aria-label", h.headline || "");
    sec.innerHTML = `
      <div class="paper">
        <div class="np-top"><span>${esc(h.edition || "")}</span><span>${esc(data.season)} · No. ${esc(g.id)}</span><span>${esc(h.price || "")}</span></div>
        <div class="np-mast">${esc(h.masthead || "")}</div>
        <div class="np-dateline">${esc(h.dateline || "")}${h.dateline ? " — " : ""}${esc(today)}</div>
        <h2 class="np-head"><span>${esc(h.headline || "")}</span></h2>
        <p class="np-dek">${esc(h.dek || "")}</p>
        <div class="np-cols">
          <figure class="np-photo">${jerseySvg(x)}<figcaption>${esc(h.photoCaption || "")}</figcaption></figure>
          <div class="np-col">
            <h4>${esc(L.game || "")}</h4>
            <p class="np-game"><b>vs ${esc(g.opponent.replace(/^(at|neutral) /i, ""))}</b><br>${esc(h.venue || "")}<br>${tipText(x)}${g.tv ? " · " + esc(g.tv) : ""}${o ? `<br><b class="np-final ${o}">${o} ${g.result.illinois}-${g.result.opponent}</b>` : ""}</p>
            ${picks}
          </div>
        </div>
      </div>
      <div class="hype-banner" data-phase="${hypePhase(x, now)}">${hypeBannerHtml(x, now)}</div>`;
    document.querySelector("header.hero").insertAdjacentElement("afterend", sec);
    const banner = sec.querySelector(".hype-banner");
    const timer = setInterval(() => {
      const t = Date.now();
      if (!hypeInfo(data, t)) { // window closed while the page was open: tidy everything away
        clearInterval(timer);
        HYPE = null;
        sec.remove();
        document.querySelectorAll(".ret-badge").forEach((b) => b.remove());
        return;
      }
      const ph = hypePhase(x, t);
      if (ph !== banner.dataset.phase) { banner.dataset.phase = ph; banner.innerHTML = hypeBannerHtml(x, t); return; }
      const clock = banner.querySelector(".hb-clock");
      if (clock) clock.textContent = countdownText(Date.parse(h.tipoff) - t);
    }, 1000);
  }

  // ---------- last updated (from the server's Last-Modified date on data.json) ----------
  let LAST_MOD = null;
  function lastUpdatedHtml() {
    const t = LAST_MOD ? new Date(LAST_MOD) : null;
    if (!t || isNaN(t)) return "";
    const when = t.toLocaleString("en-US", { timeZone: "America/Chicago", weekday: "short", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
    return `<p class="last-updated">Last updated ${esc(when)} CT</p>`;
  }

  // ---------- boot ----------
  fetch("data.json?v=" + Date.now())
    .then((r) => { if (!r.ok) throw new Error(r.status); LAST_MOD = r.headers.get("Last-Modified"); return r.json(); })
    .then((data) => {
      $("#season").textContent = data.season;
      THEMES = data.friendThemes || {};
      const lb = S.leaderboard(data);
      const av = S.averages(data);
      renderHype(data);
      renderScoreboard(data, lb);
      renderStandings(data, lb, av);
      renderPicks(data);
      renderGrades(data, av);
      $("#tab-grades").insertAdjacentHTML("beforeend", historyHtml(data));
      renderLog(data);
      renderQuestions(data, lb);
      $("#tab-standings").insertAdjacentHTML("beforeend", lastUpdatedHtml());
      setupTabs();
    })
    .catch((e) => {
      document.querySelector("main").innerHTML = `<div class="empty"><div class="big">🧱</div><p><b>Air ball.</b> Couldn't load data.json (${esc(e.message)}).</p></div>`;
    });
})();
