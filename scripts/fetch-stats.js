#!/usr/bin/env node
// Collects real play counts for one year and writes data/stats.json.
//   YOUTUBE_API_KEY=... LASTFM_API_KEY=... node scripts/fetch-stats.js 2010
// Sources:  YouTube views (official Data API) · Last.fm plays (official API) · Spotify streams (kworb.net page, or typed by hand)
// Spotify and Apple Music offer no public play-count API, so Spotify needs `spotifyArtistId` in data/sources.json (see README), or enter streams manually in data/stats.json.
const fs = require("fs");
const path = require("path");
require("../lib/env.js")();
const AOS = require("../public/songs.js");

const DATA = path.join(__dirname, "..", "data");
const STATS_FILE = path.join(DATA, "stats.json"), SOURCES_FILE = path.join(DATA, "sources.json");
const load = (f) => { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch { return {}; } };
const norm = (s) => String(s).toLowerCase().normalize("NFKD").replace(/[^a-z0-9぀-ヿ一-龯]+/g, " ").trim();
let today = new Date().toISOString().slice(0, 10);

// every network call gives up after 15 s, so one slow site can never stall the whole fetch
const tfetch = (url, o = {}) => fetch(url, { ...o, signal: AbortSignal.timeout(15000) });
async function getJSON(url) { const r = await tfetch(url, { headers: { "user-agent": "anime-stream-rank/1.0" } }); if (!r.ok) throw new Error(r.status + " " + url.split("?")[0]); return r.json(); }

// A YouTube search costs 100 of the 10,000 free daily quota units; a view-count lookup costs 1. Most songs have their
// video pinned in songs.js (ytv), so searching is rare. If the quota does run out, searching pauses until the next day.
let ytQuotaDay = null;
async function youtubeViews(song, src, key, known) {
  let id = src.yt || song.ytv || song.yt || known, note = ""; // a video id found once is reused, so refreshes cost 1 quota unit instead of 100
  if (!id && ytQuotaDay === today) throw new Error("YouTube daily quota used up, will retry tomorrow");
  if (!id) { // no video chosen: search with progressively simpler queries. This is a guess, so CHECK the channel/title printed.
    const st = norm(song.title), seen = new Set();
    const queries = [`${song.title} ${song.artist}`, `${song.artist} ${song.title} ${song.anime} opening`, `${song.title} ${song.anime} opening`, `${song.title} ${song.anime}`, `${song.title}`, `${song.artist} ${song.anime} opening`];
    for (const q of queries) {
      if (seen.has(q)) continue; seen.add(q);
      let j;
      try { j = await getJSON("https://www.googleapis.com/youtube/v3/search?" + new URLSearchParams({ part: "snippet", q, type: "video", maxResults: "5", key })); }
      catch (e) { if (/^403/.test(e.message)) { ytQuotaDay = today; throw new Error("YouTube daily quota used up, will retry tomorrow"); } throw e; }
      const items = j.items || [];
      const it = items.find((i) => norm(i.snippet.title).includes(st)) || items[0];
      if (it) { id = it.id.videoId; note = `${it.snippet.channelTitle} | ${it.snippet.title}`; break; }
    }
    if (!id) return null;
  }
  const j = await getJSON("https://www.googleapis.com/youtube/v3/videos?" + new URLSearchParams({ part: "statistics,snippet", id, key }));
  const v = (j.items || [])[0]; if (!v) return null;
  return { views: +v.statistics.viewCount, videoId: id, url: "https://www.youtube.com/watch?v=" + id, channel: v.snippet.channelTitle, videoTitle: v.snippet.title, searched: !!note, pinned: !!(src.yt || song.ytv || song.yt) };
}
// ---- YouTube: add up the 5 most-viewed uploads of the song ----
// One video misses most of the listening (official MV + YouTube Music "Topic" track + lyric uploads + TV-size uploads),
// so we read YouTube's normal search results page (no quota), keep uploads whose title names the song, drop covers/remixes/etc.,
// and add the top 5. With an API key, the counts are then refreshed exactly (1 quota unit for all of them).
const YT_SKIP = /cover|カバー|歌ってみた|弾いてみた|叩いてみた|piano|ピアノ|guitar|ギター|drum|bass\b|violin|orchestra|music ?box|オルゴール|reaction|react|nightcore|karaoke|カラオケ|instrumental|inst\.?\b|off ?vocal|remix|8d|slowed|sped ?up|reverb|\bamv\b|\bmmd\b|tutorial|lesson|fandub|english ver|english cover|spanish|latino|español|portugu|russian|french|german|italiano|\bhours?\b|1時間|耐久|loop|mashup|medley|parody|meme|tiktok|shorts|vocaloid|miku|ai cover|lofi|lo-fi/i;
// YouTube blocks a computer that searches too fast (it redirects to a "sorry" captcha page for a while), so searches go
// one at a time, about 2 seconds apart, and stop for 45 minutes if YouTube starts refusing them.
let ytQueue = Promise.resolve(), ytNext = 0, ytBlockedUntil = 0;
const ytBlocked = () => Object.assign(new Error("YouTube is refusing searches for now (too many), will retry later"), { blocked: true });
function ytSearchPage(q) {
  const run = ytQueue.then(async () => {
    if (Date.now() < ytBlockedUntil) throw ytBlocked();
    const wait = ytNext - Date.now(); if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    ytNext = Date.now() + 1600 + Math.random() * 900;
    return ytSearchPageNow(q);
  });
  ytQueue = run.catch(() => {});
  return run;
}
async function ytSearchPageNow(q) {
  const r = await tfetch("https://www.youtube.com/results?" + new URLSearchParams({ search_query: q, sp: "EgIQAQ==" }), { headers: { "accept-language": "en-US,en;q=0.9", "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36", cookie: "CONSENT=YES+1" } });
  if (r.status === 429 || /\/sorry\//.test(r.url || "")) { ytBlockedUntil = Date.now() + 45 * 60e3; throw ytBlocked(); }
  if (!r.ok) throw new Error("youtube search page " + r.status);
  const html = await r.text(), m = html.match(/var ytInitialData = (\{[\s\S]*?\});<\/script>/);
  if (!m) { ytBlockedUntil = Date.now() + 45 * 60e3; throw ytBlocked(); } // a page without results data = YouTube is refusing us
  const out = [], walk = (o) => { if (!o || typeof o !== "object") return; if (o.videoRenderer) { const v = o.videoRenderer, t = (v.title && v.title.runs || []).map((x) => x.text).join(""), vc = (v.viewCountText && (v.viewCountText.simpleText || (v.viewCountText.runs || []).map((x) => x.text).join(""))) || ""; out.push({ id: v.videoId, title: t, channel: ((v.ownerText || {}).runs || [{}])[0].text || "", views: Number(vc.replace(/[^0-9]/g, "")) || 0 }); return; } for (const k in o) walk(o[k]); };
  walk(JSON.parse(m[1]));
  return out;
}
// Which search results count as uploads of the real song: see scripts/yt-match.js (covers, nightcore, remixes, live / THE FIRST TAKE
// versions, collaborations and other songs' videos are skipped; TV size, lyric and creditless uploads of the original count).
const YTMatch = require("./yt-match.js");
let ytCtx = null;
const ctxFor = (song) => { if (!ytCtx) { const all = []; for (const y of AOS.allYears) all.push(...AOS.list(y)); ytCtx = YTMatch.contexts(all); } for (const [s, c] of ytCtx) if (s.id === song.id) return c; return {}; };
// Songs with yt5 in songs.js (their 5 most viewed real uploads, already checked) only need those videos' view counts:
// one YouTube API call, no searching, so the count can't pick up covers or other songs and YouTube can't block it.
async function youtubeFixed(song, key) {
  const j = await getJSON("https://www.googleapis.com/youtube/v3/videos?" + new URLSearchParams({ part: "statistics,snippet", id: song.yt5.join(","), key }));
  const vids = (j.items || []).map((it) => ({ id: it.id, views: +it.statistics.viewCount || 0, title: it.snippet.title, channel: it.snippet.channelTitle })).sort((a, b) => b.views - a.views);
  if (!vids.length) return null;
  return { views: vids.reduce((a, v) => a + v.views, 0), videos: vids, videoId: vids[0].id, url: "https://www.youtube.com/watch?v=" + vids[0].id, channel: vids[0].channel, videoTitle: vids[0].title, method: "top5", fixed: song.yt5.join() }; // (fixed = the list counted, so an edited list in songs.js is recounted)
}
async function youtubeTop(song, src, key) {
  const pinned = src.yt || song.ytv || song.yt;
  const { jp } = YTMatch.jpNames(song), ctx = ctxFor(song);
  const queries = [`${song.title} ${song.artist}`, jp ? `${jp} ${song.artist}` : null, `${song.anime} opening ${song.title}`].filter(Boolean);
  const found = new Map();
  for (const q of queries) { for (const v of await ytSearchPage(q)) if (!found.has(v.id)) found.set(v.id, v); }
  const ok = (v) => v.id === pinned || YTMatch.ok(song, v, ctx);
  let vids = [...found.values()].filter(ok).sort((a, b) => b.views - a.views).slice(0, 5);
  if (pinned && !vids.some((v) => v.id === pinned)) vids = [{ id: pinned, views: 0, title: "", channel: "" }, ...vids].slice(0, 5);
  if (!vids.length) return null;
  if (key) { // exact counts (search pages round nothing, but this also fills in the pinned video)
    try { const j = await getJSON("https://www.googleapis.com/youtube/v3/videos?" + new URLSearchParams({ part: "statistics,snippet", id: vids.map((v) => v.id).join(","), key }));
      for (const it of j.items || []) { const v = vids.find((x) => x.id === it.id); v.views = +it.statistics.viewCount; v.title = it.snippet.title; v.channel = it.snippet.channelTitle; } } catch {}
  }
  vids.sort((a, b) => b.views - a.views);
  const top = vids[0];
  return { views: vids.reduce((a, v) => a + v.views, 0), videos: vids, videoId: top.id, url: "https://www.youtube.com/watch?v=" + top.id, channel: top.channel, videoTitle: top.title, pinned: !!pinned, method: "top5" };
}

async function lastfmPlays(song, src, key) {
  const lf = src.lastfm || {};
  const j = await getJSON("https://ws.audioscrobbler.com/2.0/?" + new URLSearchParams({ method: "track.getInfo", api_key: key, artist: lf.artist || song.artist, track: lf.track || song.title, autocorrect: "1", format: "json" }));
  if (!j.track) return null;
  return { plays: +j.track.playcount, listeners: +j.track.listeners, matched: `${j.track.artist.name} - ${j.track.name}` };
}
let spTok = null;
const roma = (x) => norm(x).replace(/ou/g, "o").replace(/uu/g, "u").replace(/oo/g, "o"); // Kouji = Koji, Yuuki = Yuki
const tokensOf = (x) => roma(x).split(" ").filter((t) => t.length > 1);
const flat = (s) => roma(s).replace(/ /g, "");
const baseT = (s) => flat(String(s).replace(/[(（\[［<＜〈【~～〜].*$/, "").replace(/\s[-–—]\s.*$/, "")); // title without "(TV size)", "~subtitle~", " - On The Way"
const cjk = (s) => (String(s).match(/[぀-ヿ一-龯]{2,}/g) || []);
// same rules as the clip matching in server.js: title AND artist must match (romaji or the Japanese names in q)
function matchScore(r, song) {
  const tf = flat(r.trackName || ""), a = roma(r.artistName || ""), af = flat(r.artistName || "");
  const st = flat(song.title), q = String([song.sp, song.q].filter(Boolean).join(" "));
  let ts = 0;
  const tb = baseT(r.trackName || ""), sb = baseT(song.title);
  if (tf === st || (tb && tb === sb)) ts = 4; else if (st.length >= 8 && tb.length >= 8 && (tb.includes(sb) || sb.includes(tb))) ts = 2; // "Drive to You" is not "You"
  if (cjk(r.trackName).some((x) => q.includes(x))) ts = Math.max(ts, 4);
  const main = String(song.artist).split(/\s+(?:feat\.?|ft\.?|x|×)\s+|,\s*|\s+&\s+/i)[0];
  const at = roma(main).split(" ").filter((x) => x.length > 1 && !["with", "and", "the"].includes(x)); // "JAM Project" needs both words, so "Miura Jam" is out
  const artistOk = (at.length && at.every((x) => [x, x.length > 4 ? x.replace(/s$/, "") : x].some((y) => a.includes(y) || af.includes(y)))) || (af && af.includes(flat(main))) || cjk(r.artistName).some((x) => q.includes(x)) || String(r.artistName || "").split(/,\s*|\s+&\s+/).some((n) => flat(n).length >= 4 && flat(q).includes(flat(n))); // an artist spelling listed in q, e.g. "Lilas" for Lilas Ikuta
  if (!ts || !artistOk) return 0;
  const extra = (r.trackName + " " + (r.collectionName || "") + " " + r.artistName).toLowerCase(), own = (song.title + " " + song.artist).toLowerCase();
  if (/karaoke|cover|tribute|instrumental|piano|music box|lullaby|orgel|オルゴール|off vocal|remix|\bmix\b|\blive\b|acoustic|カバー|ライブ|ホール|\bhall\b|\btour\b/.test(extra.replace(own, "")) && !/mix|live/.test(own)) return 0;
  return ts + 3;
}
let spOff = null; // set when Spotify refuses (bad keys, rate limit), so the rest of the run skips it instead of waiting on every song
async function spGet(url) {
  if (spOff) throw new Error(spOff);
  const { SPOTIFY_CLIENT_ID: id, SPOTIFY_CLIENT_SECRET: sec } = process.env;
  if (!spTok) { const r = await tfetch("https://accounts.spotify.com/api/token", { method: "POST", headers: { authorization: "Basic " + Buffer.from(id + ":" + sec).toString("base64"), "content-type": "application/x-www-form-urlencoded" }, body: "grant_type=client_credentials" }); if (!r.ok) { spOff = "Spotify login failed (" + r.status + "): check the client id/secret"; throw new Error(spOff); } spTok = (await r.json()).access_token; }
  const r = await tfetch(url, { headers: { authorization: "Bearer " + spTok } });
  if (r.status === 429 || r.status === 401 || r.status === 403) { spOff = "Spotify refused (" + r.status + (r.status === 429 ? ", rate limited" : "") + "), skipped for this run"; setTimeout(() => { spOff = null; spTok = null; }, 30 * 60e3).unref(); throw new Error(spOff); }
  if (!r.ok) throw new Error("Spotify search failed (" + r.status + ")");
  return r.json();
}
// Finds the song on Spotify. Titles can differ (Japanese script, other spellings), so several searches are tried
// and each result is scored on title, artist and the Japanese title hints (song.sp / song.q in songs.js).
async function spotifyTrack(song) {
  const jp = norm([song.sp, song.q].filter(Boolean).join(" ")), st = norm(song.title), at = tokensOf(song.artist);
  const queries = [...new Set([song.sp, `${song.title} ${song.artist}`, song.q, `${song.title} ${song.anime}`, song.title].filter(Boolean))];
  let best = null;
  for (const q of queries) {
    const j = await spGet("https://api.spotify.com/v1/search?" + new URLSearchParams({ q, type: "track", limit: "10" }));
    for (const t of (j.tracks && j.tracks.items) || []) {
      const sc = matchScore({ trackName: t.name, artistName: t.artists.map((x) => x.name).join(", "), collectionName: t.album && t.album.name }, song);
      if (sc >= 5 && (!best || sc > best.sc)) best = { sc, t };
    }
    if (best && best.sc >= 7) break;
  }
  return best ? best.t : null;
}
let kworbOff = null, kworbFails = 0;
async function kworbStreams(song, src) { // kworb.net lists total streams per track on each artist's page
  const sp = src.spotify || {};
  let track = null, artistIds = sp.artistId ? [sp.artistId] : [];
  if (!artistIds.length) {
    if (!process.env.SPOTIFY_CLIENT_ID || !process.env.SPOTIFY_CLIENT_SECRET) throw new Error("no Spotify keys in .env");
    track = await spotifyTrack(song);
    if (!track) throw Object.assign(new Error("not found on Spotify (try adding \"sp\": \"Japanese title artist\" to the song in songs.js)"), { notFound: true });
    artistIds = track.artists.map((a) => a.id);
  }
  const wantNames = [sp.track, track && track.name, song.title].filter(Boolean).map(norm);
  let best = null, missingPage = false;
  for (const aid of artistIds) {
    if (kworbOff) throw new Error(kworbOff);
    let r;
    try { r = await tfetch(`https://kworb.net/spotify/artist/${aid}_songs.html`, { headers: { "user-agent": "Mozilla/5.0 anime-stream-rank/1.0" } }); kworbFails = 0; }
    catch (e) { if (++kworbFails >= 2) { kworbOff = "kworb.net not answering, Spotify numbers skipped for now"; setTimeout(() => { kworbOff = null; kworbFails = 0; }, 30 * 60e3).unref(); } throw new Error("kworb.net did not answer (" + e.message + ")"); }
    if (r.status === 404) { missingPage = true; continue; } // kworb.net only tracks artists with enough Spotify listeners
    if (!r.ok) continue;
    const html = await r.text();
    for (const m of html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
      const cells = [...m[1].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((c) => c[1].replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").trim());
      if (cells.length < 2) continue;
      const n = Number((cells[1] || "").replace(/[^0-9]/g, ""));
      if (!n || !(wantNames.includes(norm(cells[0])) || (track && m[1].includes(track.id)))) continue;
      if (!best || n > best.n) best = { n, name: cells[0], aid }; // same song can appear on several releases: keep the biggest
    }
  }
  if (!best && missingPage) throw Object.assign(new Error(`on Spotify (${track ? track.name + " - " + track.artists.map((a) => a.name).join(", ") : "pinned artist"}), but kworb.net does not track this artist, so no stream count`), { notFound: true });
  if (!best) throw Object.assign(new Error(`kworb.net has no row for "${(track && track.name) || song.title}"` + (track ? ` (Spotify match: ${track.name} - ${track.artists.map((a) => a.name).join(", ")})` : "")), { notFound: true });
  return { streams: best.n, trackName: best.name, matched: track ? `${track.name} - ${track.artists.map((a) => a.name).join(", ")}` : best.name, source: "kworb.net" };
}

async function fetchYear(year, { ytKey = process.env.YOUTUBE_API_KEY, lfKey = process.env.LASTFM_API_KEY, quiet = false, onProgress = () => {} } = {}) {
  fs.mkdirSync(DATA, { recursive: true });
  today = new Date().toISOString().slice(0, 10);
  const stats = load(STATS_FILE), sources = load(SOURCES_FILE);
  const rows = [];
  for (const song of AOS.list(year).slice(0, year >= 10000 ? 99 : 10)) { // song-mode years: count every candidate, the server plays the top 10
    const src = sources[song.id] || {}, cur = (stats[song.id] = stats[song.id] || {}), flags = [];
    if (song.spn != null) cur.spotify = { streams: +song.spn, manual: true, source: "typed in songs.js (spn)" }; // a Spotify count you looked up yourself
    // YouTube: keep the last top-5 total while YouTube refuses searches; a single-video stand-in is redone at the next refresh
    for (const [name, fn] of [["youtube", async () => { if (song.yt5 && ytKey) { try { const r = await youtubeFixed(song, ytKey); if (r) return r; } catch (e) { if (!quiet) console.log("  youtube views failed for " + song.title + ": " + e.message); } } try { const r = await youtubeTop(song, src, ytKey); if (r) return r; } catch (e) { if (!quiet) console.log("  youtube top-5 failed for " + song.title + ": " + e.message); if (e.blocked && cur.youtube) return cur.youtube; } const one = ytKey && (await youtubeViews(song, src, ytKey, cur.youtube && cur.youtube.videoId)); return one && { ...one, method: "single" }; }], ["lastfm", () => lfKey && lastfmPlays(song, src, lfKey)], ["spotify", () => kworbStreams(song, src)]]) {
      if (cur[name] && cur[name].manual) continue; // never overwrite numbers you typed by hand
      try { const r = await fn(); if (r) cur[name] = r; else if (!cur[name]) flags.push(name + ": none"); }
      catch (e) { if (e.notFound && cur[name] && !cur[name].manual) delete cur[name]; flags.push(name + ": " + e.message); }
    }
    cur.asOf = today; cur.mv = 3; // mv 3 = YouTube = top 5 uploads added up
    const disk = load(STATS_FILE); disk[song.id] = cur; // save as we go (merged, so years fetched side by side don't overwrite each other)
    fs.writeFileSync(STATS_FILE, JSON.stringify(disk, null, 2));
    onProgress(rows.length + 1);
    rows.push([song.title, cur.youtube && cur.youtube.views, cur.spotify && cur.spotify.streams, cur.lastfm && cur.lastfm.plays, [cur.youtube && cur.youtube.searched ? `CHECK video: ${cur.youtube.channel} | ${cur.youtube.videoTitle}` : "", cur.spotify && cur.spotify.matched ? `Spotify: ${cur.spotify.matched}` : ""].filter(Boolean).join(" ; "), flags.join("; ")]);
  }
  if (!quiet) {
    console.log(`\n${year}  (written to data/stats.json)\n` + "title | youtube | spotify | lastfm | notes");
    for (const r of rows) console.log(r.map((x) => x ?? "-").join(" | "));
    console.log("\nAnything marked CHECK came from an automatic YouTube search: confirm it is the official video, then pin it in data/sources.json as {\"<song id>\": {\"yt\": \"VIDEO_ID\"}}.");
  }
  return rows;
}
module.exports = { fetchYear };

if (require.main === module) {
  const year = +process.argv[2];
  if (!AOS.BY_YEAR[year]) { console.error("usage: node scripts/fetch-stats.js <year>"); process.exit(1); }
  if (!process.env.YOUTUBE_API_KEY && !process.env.LASTFM_API_KEY) console.error("No YOUTUBE_API_KEY / LASTFM_API_KEY found (put them in .env, see README). Continuing with Spotify/kworb only.");
  fetchYear(year).catch((e) => { console.error(e); process.exit(1); });
}
