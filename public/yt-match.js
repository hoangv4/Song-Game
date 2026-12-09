// Decides whether a YouTube search result is an upload of a song's real (aired) recording.
// Used for the "top 5 most viewed uploads" YouTube count. No dependencies, so it also runs in a browser.
(function (root) {
  const norm = (s) => String(s || "").toLowerCase().normalize("NFKC").normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9぀-ヿ一-鿿]+/g, " ").trim();
  const roma = (x) => norm(x).replace(/ou/g, "o").replace(/uu/g, "u").replace(/oo/g, "o"); // Kouji = Koji, Yuuki = Yuki
  const flat = (x) => roma(x).replace(/ /g, "");
  const tokens = (x) => roma(x).split(" ").filter((t) => t.length > 2);
  const cjk = (s) => String(s || "").match(/[぀-ヿ一-鿿][぀-ヿ一-鿿ー・！!？?♡☆★〜～ー\-]*[぀-ヿ一-鿿]|[぀-ヿ一-鿿]{2,}/g) || []; // "青春は残酷じゃない 花江夏樹" = title, artist
  const esc = (w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

  // covers, nightcore, remixes, instrument versions, reactions, translations, loops...
  const SKIP = /cover|カバー|歌ってみた|弾いてみた|叩いてみた|piano|ピアノ|guitar|ギター|drum|bass\b|violin|orchestra|music ?box|オルゴール|reaction|react|nightcore|karaoke|カラオケ|instrumental|inst\.?\b|off ?vocal|remix|8d|slowed|sped ?up|reverb|\bamv\b|\bmad\b|\bmmd\b|tutorial|lesson|fandub|english ver|english cover|spanish|latino|español|portugu|russian|french|german|italiano|\bhours?\b|\d ?hours?|1時間|耐久|loop|mash-?up|medley|parody|meme|tiktok|shorts|vocaloid|miku|ai cover|lofi|lo-fi|lullaby|子守唄|metal ver|rock ver|jazz ver|\bmix\b|medieval|bardcore|extended|improved|but with|but (it|with|every)|メドレー|踊ってみた|dance practice|dance cover|playlist|op ?[\/&] ?ed|海外の反応|初めて聞いた|genshin|\bvas\b|歌う|切り抜き|歌わせて|english(?! ?(sub|lyric|trans|\/|&|romaji|\+))|\bdub\b|吹き替え|amalee|jonathan young|studio yuraki|sam luff|cristina vee|natewantstobattle|epic version|string version|wedding|bootleg|tribute|osu!|voice cast|アカペラ|a ?cappella|3d audio|symphonic|syphonic|pv第|予告|trailer|\bremake\b|(porter robinson|plexi\.?|original) edit|madeon|takes it all|dance performance|リミックス|弾き語り|synthesia|warframe|mandachord|8-?bit|16-?bit|chiptune|star wars|smash bros|reversed|jazz|合作|teaser|ティーザー|otomachi|sings like|utau|taiko|太鼓|アニうた|\svs\.?\s|\(from ["“]|ハモリ|練習用|hololive|ホロライブ|vtuber|full anime song edition|\bamv\b|\bsings\b|singing|\[insane\]|\[hard\]|darksonic|london|分析|解説|analysis|聴く|\btabs\b|studio musix|livescope|livedom|sessions|multilanguage|振り返り|fan mv|best scene|stepmania|エレクトーン|electone|\bsang\b|sung by|slowed|\bbut\b|gawr gura|合奏|\bamtv\b|se付き|siivagunner|kaldicore|day ?\d|台北/i;
  // uploaders that only post covers / dubs / fan versions
  const CHSKIP = /amalee|studio yuraki|sam luff|jonathan young|cristina vee|natewantstobattle|cover|カバー|歌ってみた|piano|nightcore|karaoke|8-?bit|hololive|vtuber|caleb hyles|pellek|rob landes|halfhydra|\bamv\b|miura jam|billy qvarnstr|holo music/i;
  // single uploads checked by hand: fan edits, covers and other recordings the rules can't tell apart
  const BL = new Set("kx-NeOXxIZc m6Ruks5rRio xq3HE-IuyMI NllCp44QBs8 1tAfPM6BZ9Y HSHZbIjEcsI WkzaQ_EPZ4I vaRiYKhctm8 -ZcE3XCC68A WIkJMe63b4U F3a95iHjjOM 1nmz1lvowXM kQZ2McL9WMw PEKDdig2Nms NlA-iNOh_qg etWcZEkQH5w ZXGyjQvNfn0 E69cfs4BUwE lS1dQyF47ic Cd-Ojv8y048 Hr0-HXVu1N4 jga9WmFtmZE 3TN64svUVyI jhnaWh2Rsas GRA9zby1nVI cJnRRLcgEGI TpPclnV3HQ0 6ybZqhPXBQ0 ap0SrIlhjkc JBqCAVOZObs y0dU-TFjXio PopnJe2u1Og WcBR53LYDj8 RSxElX8Q2zk ybajUemBqJY QLXM2Qnk2yA qoqCwcIa8qA SJMYUKoLvvw V6JB8EHL07E tSckYFxh4l4 CWR7iJ4SA7k Z6oMnvkSl_w Gd5wxddh9cU FPC3jiQehcY ZhArpReZIN4 yyO37e8y5CI aX1vcTfdTSk v1cSdDHG0Ns YAtFk5pUxr8 KOPMLOgzjHE iWXtpQgmCc4 jqPmp6HPh6E H8CdGZ-yALM 3GhHAX-Iesc iAFDOcDFCOg U7OuHvwo62Y x49XFbL1nEQ Qtc6tfdu8c4 -i-TkI_Nhuk FVtAjJyrZ9U -tN87MVgDZM 4PzG9Xu31Rc QGp9Agp96bg JmUFPUMM0_U 89EbObfZmtc SUO_ktH7ceI RXCdBw5Ft2s w5O62TTwGiA LW8YQdUPnYM KXd3t2OIzfg sC7W6rzzIoA 34rttAGJAU0 3VuYOGixwlI -sOEMrJu2vU ZNJgBqFVoNI LhhIBOk5Hbs nqeDcpldqFs VoXqsQatUbI jNSCxULjV7M tAfZDLpZwHI rXUTviEcZjM bhiQbnJExMM Qk7_QufdZv0 zLd9zytjxIM bMEkzXhJVZk VgFnoA7_j5U 4LdWPbLgf9g W2qOxBlhS6U 2F5UcmJk_Ws pyfmxmn0mI8".split(" "));
  // re-performances are not the version that aired: THE FIRST TAKE, live / TV performances, anniversary or re-recorded versions
  const REDO = /first ?take|ファーストテイク|\blive\b|ライブ|concert|コンサート|\btour\b|duet|anniversary|周年|re-?record|self ?cover|セルフカバー|acoustic|unplugged|arrange|アレンジ|symphon|\b(19|20)\d\d ?ver|ver(sion)?\.? ?(19|20)\d\d|披露|生歌|歌唱|本人|music station|ミュージックステーション|紅白|\bcdtv\b|the first|音楽の日|ドレミファドン|\bfns\b|\bperforms?\b|\b(19|20)\d{6}\b|武道館|anime friends|sidnad|\b(19|20)\d\d[./]\d\d?[./]\d\d?\b/i;
  // "(Monday Afternoon ver.)", "（スーパーちょろゴンず ver.）": another version; TV size / short / full / anime versions are fine
  const verWord = (t) => (String(t).match(/[^\s\[\]()（）【】「」『』\-–~～〜|｜]+\s?ver(sion)?\b/gi) || []).some((m) => !/^(tv|short|full|anime|single|original|size|edit|op|mv|music|official|lyric|creditless|movie|radio|album|long|フル|ショート|アニメ|tvアニメ|tvsize|tvサイズ|youtube|game|ゲーム|sp|special|ed|ending|opening|オープニング|主題歌|劇場|劇場版|配信|完全)/i.test(m.replace(/\s?ver(sion)?$/i, "")) );
  const otherVer = (t) => verWord(t) || (String(t).match(/[（(【\[［][^）)】\]］]*\bver(sion)?\b\.?[^）)】\]］]*[）)】\]］]|[-₋~～〜][^-₋~～〜]*\bver(sion)?\b\.?[^-₋~～〜]*[-₋~～〜]/gi) || []).some((m) => !/tv|short|full|anime|single|original|size|edit|\bop\b|\bmv\b|music video|official|lyric|creditless|non.?credit|ノンクレジット|フル|ショート/i.test(m));
  // "One Piece Opening 10", "OP01", "オープニング1": the opening number a video names
  const opNumber = (t) => { const m = String(t).match(/(?:\bop|opening|オープニング)\s*(?:theme\s*)?#?0*(\d{1,3})\b/i); return m ? +m[1] : null; };

  // The song's Japanese title and Japanese artist name, taken from its q ("日本語タイトル 日本語アーティスト").
  // A q that starts with the latin title ("Cry Baby Official髭男dism") has the artist's name in Japanese, not the title.
  function jpNames(song) {
    const q = String(song.q || "").trim(), parts = cjk(q).map((x) => x.trim());
    if (!parts.length) return { jp: "", jpA: "" };
    if (!cjk(song.title).length && !/^[぀-ヿ一-鿿]/.test(q)) return { jp: "", jpA: parts[0] };
    return { jp: parts[0], jpA: parts[1] || "" };
  }

  function topicOk(song, v, jpA) {
    const ch = String(v.channel || "");
    if (!/- ?Topic$/.test(ch) || /^Release/i.test(ch)) return true;
    const c = roma(ch).replace(/ /g, ""), toks = roma(String(song.artist) + " " + String(song.anime).split(":")[0]).split(" ").filter((t) => t.length >= 2);
    return toks.some((t) => c.includes(t)) || (jpA && ch.includes(jpA)) || c.includes(roma(song.artist).replace(/ /g, "").slice(0, 4));
  }

  // ctx.shared: another opening of the same show has the same title (then a video must name this artist or this opening number)
  // ctx.longer: titles of other songs that contain this one ("Golden Time Lover" for "Golden Time")
  function ok(song, v, ctx = {}) {
    const { jp, jpA } = jpNames(song);
    const st = flat(song.title), bt = flat(String(song.title).replace(/[(（\[［<＜〈【~～〜].*$/, "").replace(/\s[-–—]\s.*$/, "").replace(/\s(feat\.?|ft\.)\s.*$/i, "").replace(/\s-[^-]+-\s*$/, ""));
    const t = flat(v.title), tl = roma(v.title + " " + v.channel);
    // words of the song's own title / artist / anime never count as "cover", "x", "orchestra"... ("Sleep Walking Orchestra", "Hunter x Hunter")
    let vt = " " + v.title + " ";
    // (whole words only: "Over" is removed from "Over Soul", not from "covered")
    const cut = (x) => { const e = esc(x); vt = vt.replace(/^[\x00-\x7f]+$/.test(x) ? new RegExp("(^|[^a-z0-9])" + e + "(?=[^a-z0-9]|$)", "ig") : new RegExp(e, "ig"), "$1 ".replace("$1", /^[\x00-\x7f]+$/.test(x) ? "$1" : "")); };
    for (const p of [song.title, song.artist, song.anime, jp, jpA].filter(Boolean).sort((a, b) => b.length - a.length)) cut(p);
    for (const w of `${song.title} ${song.artist} ${song.anime}`.split(/\s+/)) if (w.length > 2) cut(w);
    vt = vt.normalize("NFKC");
    if (!topicOk(song, v, jpA)) return false; // "X - Topic" uploads are by artist X: another artist's Topic channel is a cover
    if (SKIP.test(vt) || REDO.test(vt) || otherVer(vt) || CHSKIP.test(v.channel || "") || BL.has(v.id)) return false;
    vt = vt.replace(/\s?[x×]\s?(tv|アニメ|anime)/gi, " "); // "Artist × TV Anime「…」" is a tie-in, not a collaboration
    if (/\s(x|&)\s|×/i.test(vt) && !/\s(x|&)\s|×|,|feat/i.test(song.title + " " + song.artist)) return false; // "Singer x Someone" / "Singer & Someone" = a collaboration performance
    const opN = opNumber(v.title);
    if (song.op && opN && opN !== song.op) return false; // a different opening of the same show
    for (const L of ctx.longer || []) if (t.includes(flat(L))) return false; // it's the longer-titled song
    // short one-word titles ("1", "99", "TOP", "GO!!!", "LEveL") must stand alone as a word: "TOPLINE" or "Solo Leveling" don't count
    const short = st.length <= 5, oneWord = st.length <= 6 && !/\s/.test(norm(song.title));
    const wordHit = new RegExp("(^|[^a-z0-9])" + esc(roma(song.title)) + "([^a-z0-9.]|$)").test(roma(v.title.replace(/(\d)\.(\d)/g, "$1d$2")));
    const jpHit = !!(jp && v.title.includes(jp));
    // 1-2 character titles ("1") also need quotes, the title alone, or "1 by MOB CHOIR"
    const tinyOk = st.length > 2 || new RegExp("[\"'「『“\\[|]\\s*" + esc(String(song.title)) + "\\s*([\"'」』”\\]|]|by\\b)", "i").test(v.title) || flat(v.title) === st;
    const titleHit = ((oneWord ? wordHit : t.includes(st) || (bt.length >= 3 && t.includes(bt))) && tinyOk) || jpHit;
    if (!titleHit) return false;
    // (the artist's words that are also in the title or show don't prove anything: "Oratorio The World God Only Knows")
    const own = new Set([...tokens(song.title), ...tokens(song.anime)]), artistT = tokens(String(song.artist).split(/ feat\.| x | × |,|&/i)[0]).filter((x) => !own.has(x));
    const artistHit = artistT.some((x) => tl.includes(x)) || (jpA && (v.title + v.channel).includes(jpA));
    if (ctx.shared) return artistHit || (song.op && opN === song.op);
    // the video is titled just the song (an official MV like 「甲賀忍法帖」(MV) or "What's up, people?!" on the band's channel)
    const onChannelE = artistT.some((x) => roma(v.channel).includes(x)) || (jpA && String(v.channel).includes(jpA)); // the uploader is the artist
    const bare = flat(String(v.title).replace(/official|music ?video|\bmv\b|\bpv\b|lyric(s)? ?video|\bfull\b|\bhd\b|\b4k\b|tv ?size|ver(sion)?\.?/gi, ""));
    // (only for distinctive titles: a video just called "Golden Time" could be anyone's song)
    const exact = ((bare === st || bare === bt) && st.length >= 12 && (onChannelE || /公式|official|topic|vevo/i.test(v.channel))) || (jp && jp.length >= 3 && (bare === flat(jp) || v.title.includes(jp)));
    // the anime's name counts, but not the words it shares with the song title (the anime "Golden Time" vs "Golden Time Lover")
    const tw = new Set(tokens(song.title)), animeHit = tokens(song.anime).filter((x) => !tw.has(x)).some((x) => tl.includes(x));
    const opWord = /\bop\b|\bop ?\d|opening|オープニング|主題歌|ノンクレジット|creditless/i.test(v.title);
    // a title that is just the show's name ("Date A Live", "Golden Time"): the artist alone isn't enough (their other songs for the show)
    const onChannel = tokens(String(song.artist).split(/ feat\.| x | × |,|&/i)[0]).some((x) => roma(v.channel).includes(x)) || (jpA && String(v.channel).includes(jpA));
    if (flat(String(song.anime).split(/:| season| part/i)[0]) === st) { // the title is the show's name
      const outside = flat(String(v.title).replace(/(tv ?)?(アニメ|anime)\s*[「『"“][^」』"”]*[」』"”]/gi, " ")); // "I swear (TVアニメ「デート・ア・ライブ」)" is another song
      const sequel = new RegExp(esc(st) + "(ii|iii|iv|v|[2-9])(?![a-z0-9])|" + (jp ? esc(flat(jp)) + "(ii|iii|iv|v|[2-9])" : "$^")).test(t) || /season|\b(2nd|3rd|[2-9]th)\b|ⅱ|ⅲ|ⅳ|ⅴ|\b(ii|iii|iv)\b|\bs[2-9]\b|ending|\bed\b/i.test(v.title);
      return !!(bare === st || (jp && bare === flat(jp)) || (!sequel && artistHit && (outside.includes(st) || (jp && outside.includes(flat(jp))))) || (opWord && !sequel && (!opN || opN === 1)));
    }
    // short titles ("You", "OK!", "Kaen"): the artist, the Japanese title, or the show's name together with "opening"
    // short titles ("You", "Voice", "OK!"): the artist together with the show / "opening" / their own channel, the Japanese title, or show + "opening"
    const artistFirst = (() => { const a = tokens(String(song.artist).split(/ feat\.| x | × |,|&/i)[0]); return a.length > 0 && roma(v.title).startsWith(a[0]); })() || (jpA && String(v.title).trim().startsWith(jpA)); // "sakanaction / Kaiju"
    if (short) return !!((artistHit && (animeHit || opWord || onChannel || artistFirst || bare === st)) || jpHit || (animeHit && opWord));
    const animeVideo = jp && v.title.includes(jp) && /ノンクレジット|オープニング|opテーマ|主題歌|アニメ|creditless|opening/i.test(v.title); // 「怪獣」 in a creditless opening upload
    return artistHit || exact || animeHit || animeVideo;
  }

  // context for every song of a list: same-title openings of the same show, and longer titles that contain it
  function contexts(songs) {
    const base = (T) => flat(String(T).replace(/[(（\[［<＜〈【~～〜].*$/, "").replace(/\s(feat\.?|ft\.)\s.*$/i, ""));
    const show = (a) => flat(String(a).split(/:| season| part/i)[0]), lead = (a) => flat(String(a).split(/ feat\.| x | × |,|&| and /i)[0]);
    const by = new Map(), titles = [...new Set(songs.map((s) => s.title))];
    for (const s of songs) { const k = flat(s.title) + "|" + show(s.anime); (by.get(k) || by.set(k, new Set()).get(k)).add(lead(s.artist)); }
    const out = new Map();
    for (const s of songs) out.set(s, {
      shared: by.get(flat(s.title) + "|" + show(s.anime)).size > 1,
      longer: titles.filter((T) => base(T) !== base(s.title) && base(T).length > base(s.title).length && base(T).includes(base(s.title)) && base(s.title).length >= 4), // (the same song written with "(feat. …)" is not a longer title)
    });
    return out;
  }

  const api = { ok, contexts, jpNames, opNumber, SKIP, REDO, flat, roma };
  if (typeof module === "object" && module.exports) module.exports = api; else root.YTMatch = api;
})(typeof self !== "undefined" ? self : this);
