#!/usr/bin/env node
/* Builds the Game Card form's state (next unplayed games, roster, last projection) from data.json.
 * Usage: node tools/form_state.js <out.json>   then write it to the form's db doc config/state
 * (ArtifactData set, url https://claude.ai/artifact/Qs1n2BtGJUBDozhPJWmHjz, pin if_version). */
const fs = require("fs"), path = require("path");
const d = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "data.json"), "utf8"));
const played = d.games.filter((g) => g.result);
const proj = [...played].reverse().map((g) => g.result.projection).find((p) => /^\d+-\d+$/.test(p || "")) || null;
const state = { season: d.season, lastProjection: proj,
  roster: d.roster.map((p) => ({ name: p.name, display: p.display, number: p.number })),
  games: d.games.filter((g) => !g.result).map((g) => ({ id: g.id, opponent: g.opponent, date: g.date, time: g.time || null, site: g.site, tv: g.tv || null })),
  updatedAt: new Date().toISOString() };
const out = process.argv[2] || "form-state.json";
fs.writeFileSync(out, JSON.stringify(state, null, 1));
console.log("form state:", out, "| next:", state.games[0] && state.games[0].opponent, "| last projection:", proj);
