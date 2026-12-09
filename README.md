# Rank the Streams

Pick a year, then rank that year's ten anime openings from MOST streamed to LEAST streamed. Lock it in to see the real numbers, your score out of 100, and what other players guessed. The original "Save One" game is archived in `save-one-v1.zip`.

## Run it
    node server.js            # Node 18+, no npm install. Open http://localhost:3000
    node server.js --demo     # try the game now with made-up numbers (clearly labelled DEMO)

Years only become playable once `data/stats.json` has numbers for all ten songs (see below; it is automatic once you add an API key). The stream numbers live on the server and are never sent to the browser until a ranking is submitted, so players can't peek.

## Score
Total = YouTube views + Spotify streams + Last.fm plays (whichever exist). Score = 100 x (1 - sum of rank errors / 50). Perfect = 100, fully reversed = 0. The reveal also shows each song's average rank across all players.

Apple Music publishes no play counts, and Spotify's API gives no stream counts, so: Last.fm plays stand in for Apple Music, and Spotify streams come from kworb.net or are typed in.

## Getting the real numbers (automatic)
1. Get a free **YouTube Data API v3** key (console.cloud.google.com: new project, enable "YouTube Data API v3", Credentials, API key). A free Last.fm key (last.fm/api/account/create) is optional but adds a second source.
2. Copy `.env.example` to `.env` (same folder as `server.js`) and paste the keys in.
3. Run `node server.js`. The server fetches the counts for every year by itself (three years at a time, years without numbers first), saves each song as soon as it has its numbers, prints a summary per year, and refreshes daily. The menu shows "fetching 4/10…" and updates by itself; each year unlocks as soon as its ten songs have numbers. Every request gives up after 15 seconds, and if Spotify or kworb.net stops answering they are skipped for 30 minutes so YouTube and Last.fm numbers still come through. To limit it, set `STATS_YEARS=2010,2011` in `.env` (the old `FETCH_YEARS` line is ignored).

Notes on the sources:
- YouTube views and Last.fm plays are official APIs, so they are automatic.
- Spotify and Apple Music have no public play-count API. Spotify streams are read from kworb.net, which needs the artist's Spotify id: either add `SPOTIFY_CLIENT_ID` / `SPOTIFY_CLIENT_SECRET` to `.env` (free, lets the server look the artist up) or pin it by hand in `data/sources.json`:

      { "2010-irony-claris": { "yt": "VIDEO_ID", "spotify": { "artistId": "SPOTIFY_ARTIST_ID", "track": "irony" } } }

- Spotify matching: the table printed by `node scripts/fetch-stats.js 2010` shows which Spotify track was matched ("Spotify: name - artist") or why none was. Japanese-titled songs are searched with the `q` / `sp` hint from `public/songs.js` (for example `["Uragiri no Yuuyake", "Theatre Brook", "Durarara!!", { sp: "裏切りの夕焼け THEATRE BROOK" }]`). Check each match.
- Every song except the 2010 ones already has its YouTube video picked in `public/songs.js` (`ytv`: the most-viewed upload of that opening found on YouTube), so the server only spends 1 quota unit per song instead of 100 for a search. The free key allows 10,000 units a day, plenty for all years. If a search does run out of quota, searching pauses until the next day and the rest keeps working. To use a different video, change its `ytv`, or pin one with `"yt"` in `data/sources.json`. `node scripts/fetch-stats.js 2014` prints a table for any year and flags searched (unpinned) videos with CHECK.
- Anything can also be typed into `data/stats.json` by hand with `"manual": true`, and it is never overwritten:

      "2010-irony-claris": { "spotify": { "streams": 51234567, "manual": true } }

## Listening round
Each opening previews for 10 seconds (`CLIP_MS` in `public/app.js`), one after another. Click anywhere (or press Space / the right arrow) to skip to the next song. After the round, the ▶ on a card plays the full 30-second preview, and pressing it again after a pause resumes from where you stopped. In every year (`SOLO_YEARS` in `public/app.js`), the cards appear one at a time with a fade, so you never see all ten songs at once. Preview links are checked by the server (dead ones are replaced from Deezer or YouTube), and a song that still cannot play is flagged on its card and skipped.

## Song lists
Each year has the ten TV anime with the most MyAnimeList members that were airing that year:
- shows that premiered that year (all four seasons, sequels included), with their main opening;
- plus at most ONE long-running show (40+ episodes: One Piece, Naruto, Bleach, Gintama, Fairy Tail, Black Clover…) that was still airing from an earlier year (20+ episodes that year). When several qualify, the one whose opening for that year has the most YouTube views wins. Its song is the opening that played on the most episodes that year (from MyAnimeList's episode air dates). A long-running show always counts normally in the year it premiered.

One entry per show per year (the season/part with more members wins). Openings used for a single episode are skipped for the show's main opening. Member counts were checked in November 2026, and 2026 is still in progress. Continuing shows are marked with a comment in `public/songs.js`.

## Matching
A preview or a Spotify count is only used when BOTH the title and the artist match (romaji, or the Japanese title/artist in a song's `q`). A same-named song by another artist or a cover is never used. When iTunes/Deezer have no confident match, the card plays the song's own YouTube video (`ytv`) instead. Spotify numbers come from kworb.net, which only tracks artists with enough Spotify listeners; songs by smaller or older artists show "Spotify n/a" even when the song is on Spotify.

## Where the clips come from
Each clip is looked up in this order: a clip pinned in `public/songs.js` (`yt`, with `start` = seconds in) → iTunes (30-second preview) → Deezer (30-second preview) → the song's own YouTube video (`ytv`). iTunes and Deezer are only used when both the title and artist match. `node scripts/preview-report.js` (or `... 2005` for one year) lists where every clip comes from and which play from YouTube.

To fix a song by hand, paste its Apple Music link (gives the clean 30-second iTunes preview):
`["Motteke! Sailor Fuku", "...", "Lucky☆Star", { itunes: "https://music.apple.com/us/song/motteke-sailor-fuku/1722608210" }]`
or give it a YouTube video: `["We Can!", "Kishidan to Hiroshi Kitadani", "One Piece", { yt: "6SDH4ZObIMo", start: 20 }]`.

## Spotify numbers you look up yourself
kworb.net only tracks artists with enough Spotify listeners, so some songs have no Spotify count. Open the song's album in the Spotify app (it shows each track's play count) and add it to that song's options in `public/songs.js`: `{ spn: 12345678 }`. The server picks it up on the next start and never overwrites it.

## Cover art
Clips from iTunes/Deezer show the single's cover. Clips that play from YouTube show the anime's poster from MyAnimeList (`mal` in `public/songs.js`) instead of a video thumbnail.

## Repeats
A long-running show is left out of a year if its opening for that year was already used in an earlier year (One Piece 2021 = 2020's "DREAMIN' ON").

## Notes
- The kworb.net scraper is untested against the live site (the build sandbox had no access). If it finds nothing, type Spotify streams in by hand.
- Audio previews: iTunes, then Deezer, then YouTube, same as v1 (see `public/songs.js` for per-song overrides, `YOUTUBE_API_KEY` also enables the YouTube search fallback in the server).
- Player rankings are stored in `data/ranks.json`.
- "Save one song" votes are stored in `data/votes.json` (see them at `/api/votes`).

## Put it online (GitHub Pages + Supabase, free)
The `docs/` folder is a version of the game that needs no server: stream numbers and song clips are built in, and votes/rankings go to a free Supabase database.

1. **Database (once):** make a free project at supabase.com. Open *SQL Editor*, paste all of `static/setup.sql`, press *Run*. Then open *Project Settings → API* and copy the *Project URL* and the *anon public* key into `docs/config.js`.
2. **Build:** after the server has filled in the numbers, run `node scripts/build-static.js`. It rewrites everything in `docs/` except your `config.js`.
3. **Publish:** put this folder in a GitHub repository (`.gitignore` keeps `.env` and `data/` out), then *Settings → Pages → Deploy from a branch → main → /docs*. The game appears at `https://<your-name>.github.io/<repo-name>/`.
4. **Updating:** change songs or refresh numbers on your PC, run step 2 again, and push.

Votes and rankings are in Supabase under *Table Editor* (`votes`, `ranks`), with the names players typed in Settings. Without keys in `config.js`, the site still works but only saves results in each player's own browser.
