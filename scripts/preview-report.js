#!/usr/bin/env node
// Shows where each song's clip comes from (iTunes, Deezer, YouTube, or not found), using the server's cache in data/tracks.json.
//   node scripts/preview-report.js          all years
//   node scripts/preview-report.js 2005     one year
// Run it after the server has started at least once (it fills the cache in the background).
const fs = require("fs"), path = require("path");
const AOS = require("../public/songs.js");
let tracks = {};
try { tracks = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "data", "tracks.json"), "utf8")); } catch { console.log("No data/tracks.json yet: start the server once and wait for \"Preview cache warmed\"."); process.exit(); }
const only = +process.argv[2];
const count = {}, yt = [], none = [], unchecked = [];
for (const y of AOS.years) {
  if (only && y !== only) continue;
  for (const s of AOS.list(y)) {
    const c = tracks[s.id];
    const src = s.yt ? "youtube (pinned)" : !c || c.v !== 2 ? "not checked yet" : !c.hit ? "none" : c.hit.source === "youtube" ? (c.hit.yt === s.ytv ? "youtube (song's video)" : "youtube (search)") : c.hit.source;
    count[src] = (count[src] || 0) + 1;
    const line = `  ${y}  ${s.anime} – ${s.title} (${s.artist})`;
    if (src.startsWith("youtube")) yt.push(line + "  [" + src + "]");
    else if (src === "none") none.push(line);
    else if (src === "not checked yet") unchecked.push(line);
  }
}
console.log("Where the clips come from:");
for (const [k, n] of Object.entries(count).sort((a, b) => b[1] - a[1])) console.log(`  ${k.padEnd(24)} ${n}`);
if (yt.length) console.log("\nPlaying from YouTube:\n" + yt.join("\n"));
if (none.length) console.log("\nNo clip found:\n" + none.join("\n"));
if (unchecked.length) console.log(`\nNot checked yet (${unchecked.length}): the server is still warming its cache, run this again in a few minutes.`);
