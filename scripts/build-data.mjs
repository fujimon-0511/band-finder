// 日本のバンド一覧データ（data/bands.json）を作るスクリプトです。
//   npm run update-data
//
// しくみ：
//   1. MusicBrainz（無料の音楽データベース）から「日本の・グループ」をすべて集める
//   2. アイドル・声優ユニットなど「バンドではないもの」を外す
//   3. 出身地（市区町村など）を都道府県に変換する
//   4. Deezer（音楽配信サービス）でファン数・アーティスト画像を調べる（人気順・ランキングに使用）
//   5. MusicBrainz でメンバー情報・公式サイトを調べる（メンバー構成の絞り込みに使用）
//
// 途中結果は data/cache/ に保存されるので、止まっても続きから再開できます。
// MusicBrainz は「1秒に1回まで」というルールがあるため、全体で数時間かかることがあります。
// 2回目以降は、前回の結果を再利用するので短時間で終わります。

import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const CACHE = path.join(ROOT, "data", "cache");
const OUT = path.join(ROOT, "data", "bands.json");
const UA = "band-finder/1.0 ( https://github.com )";
// 再取得までの日数（これより新しい情報はキャッシュを使う）
const REFRESH_DAYS = { mbList: 25, deezer: 90, lookup: 90 };
const STAGES = new Set((process.argv[2] ?? "all") === "all" ? ["list", "areas", "deezer", "lookup", "write"] : process.argv.slice(2));

fs.mkdirSync(CACHE, { recursive: true });

// ---------- 共通 ----------
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const now = () => Date.now();
const days = (n) => n * 24 * 60 * 60 * 1000;
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

function load(name, fallback) {
  const p = path.join(CACHE, name);
  return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, "utf8")) : fallback;
}
function save(name, data) {
  const p = path.join(CACHE, name);
  fs.writeFileSync(p + ".tmp", JSON.stringify(data));
  fs.renameSync(p + ".tmp", p);
}

let lastMb = 0;
/** MusicBrainz API（1.1秒に1回まで・混雑時は待って再試行） */
async function mb(pathAndQuery) {
  for (let attempt = 0; attempt < 8; attempt++) {
    const wait = lastMb + 1100 - now();
    if (wait > 0) await sleep(wait);
    lastMb = now();
    try {
      const res = await fetch(`https://musicbrainz.org/ws/2/${pathAndQuery}`, {
        headers: { "User-Agent": UA, Accept: "application/json" },
      });
      if (res.status === 404) return null;
      if (res.ok) return await res.json();
      log(`MusicBrainz ${res.status}（${attempt + 1}回目）… 待って再試行`);
    } catch (e) {
      log(`MusicBrainz 通信エラー: ${e.message}`);
    }
    await sleep(3000 * (attempt + 1));
  }
  throw new Error(`MusicBrainz の取得に失敗: ${pathAndQuery}`);
}

let lastDz = 0;
/** Deezer API（1秒に約8回まで） */
async function dz(pathAndQuery) {
  for (let attempt = 0; attempt < 6; attempt++) {
    const wait = lastDz + 110 - now(); // Deezer は5秒に50回まで
    if (wait > 0) await sleep(wait);
    lastDz = now();
    try {
      // 国によって曲名・アルバム名が翻訳されるため、日本語（元の表記）を指定する
      const res = await fetch(`https://api.deezer.com/${pathAndQuery}`, { headers: { "Accept-Language": "ja" } });
      if (res.ok) {
        const json = await res.json();
        if (!json.error) return json;
        if (json.error.code !== 4) return null; // 4 = 回数制限
      }
    } catch {
      // 通信エラーは待って再試行
    }
    await sleep(2000 * (attempt + 1));
  }
  return null;
}

/** 名前の比較用：全角半角・大文字小文字・記号の違いをなくす */
function norm(s) {
  return (s ?? "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s\-‐‑–—_.,・･:;!?'"’“”`~^()（）［］\[\]「」『』〜～☆★♪/\\&+＆]/g, "")
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
}

// ---------- 1. MusicBrainz から日本のグループを集める ----------
// MusicBrainz の検索は1回500件までなので、ID の先頭2文字（00〜ff）で256回に分けて取得します。
async function stageList() {
  const cache = load("mb-list.json", { parts: {} });
  const hex = "0123456789abcdef";
  const prefixes = [...hex].flatMap((a) => [...hex].map((b) => a + b));
  let done = 0;
  for (const p of prefixes) {
    const part = cache.parts[p];
    if (part && now() - part.at < days(REFRESH_DAYS.mbList)) {
      done++;
      continue;
    }
    const artists = [];
    for (let offset = 0; offset < 500; offset += 100) {
      const q = encodeURIComponent(`country:JP AND type:group AND arid:${p}*`);
      const json = await mb(`artist?query=${q}&fmt=json&limit=100&offset=${offset}`);
      artists.push(...json.artists.map(trimArtist));
      if (offset + 100 >= json.count) break;
      if (json.count > 500) log(`警告: ${p} が500件を超えています（${json.count}件）`);
    }
    cache.parts[p] = { at: now(), artists };
    save("mb-list.json", cache);
    done++;
    if (done % 16 === 0) log(`MusicBrainz 一覧: ${done}/256`);
  }
  const total = Object.values(cache.parts).reduce((n, p) => n + p.artists.length, 0);
  log(`MusicBrainz 一覧: 完了（${total}件）`);
}

function trimArtist(a) {
  const ls = a["life-span"] ?? {};
  return {
    id: a.id,
    name: a.name,
    sort: a["sort-name"],
    dis: a.disambiguation || undefined,
    aliases: [...new Set((a.aliases ?? []).map((x) => x.name))].slice(0, 12),
    tags: (a.tags ?? []).filter((t) => t.count > 0).sort((x, y) => y.count - x.count).map((t) => t.name.toLowerCase()).slice(0, 25),
    begin: ls.begin ?? null,
    end: ls.end ?? null,
    ended: Boolean(ls.ended),
    area: a["begin-area"] ? { id: a["begin-area"].id, name: a["begin-area"].name } : null,
    area2: a.area && a.area.name !== "Japan" ? { id: a.area.id, name: a.area.name } : null,
  };
}

// ---------- 2. バンドではないものを外す ----------
const EXCLUDE_TAGS = [
  /idol/, /aidoru/, /seiyuu/, /voice act/, /声優/, /アイドル/, /anime character/, /character song/,
  /vocaloid/, /^choir$/, /chorus/, /orchestra/, /^comedy$/, /comedian/, /お笑い/, /\bunit\b.*(anime|game)/,
  /love live/, /idolm@ster/, /bang dream/, /hololive/, /vtuber/, /k-pop/, /boy band/, /girl group/, /enka/, /演歌/,
];
const EXCLUDE_TEXT = [/idol/i, /アイドル/, /声優/, /seiyuu/i, /voice actor/i, /fictional/i, /character/i, /キャラクター/, /anime/i, /choir/i, /合唱/, /orchestra/i, /comedy/i, /vtuber/i, /cast$/i, /\(cv/i];

function isBand(a) {
  if (a.tags.some((t) => EXCLUDE_TAGS.some((r) => r.test(t)))) return false;
  if (a.dis && EXCLUDE_TEXT.some((r) => r.test(a.dis))) return false;
  if (EXCLUDE_TEXT.some((r) => r.test(a.name))) return false;
  return true;
}

function allArtists() {
  const cache = load("mb-list.json", { parts: {} });
  const seen = new Set();
  const out = [];
  for (const part of Object.values(cache.parts)) {
    for (const a of part.artists) {
      if (seen.has(a.id)) continue;
      seen.add(a.id);
      out.push(a);
    }
  }
  return out;
}

// ---------- 3. 出身地 → 都道府県 ----------
const PREFS = [
  ["hokkaido", "北海道"], ["aomori", "青森県"], ["iwate", "岩手県"], ["miyagi", "宮城県"], ["akita", "秋田県"],
  ["yamagata", "山形県"], ["fukushima", "福島県"], ["ibaraki", "茨城県"], ["tochigi", "栃木県"], ["gunma", "群馬県"],
  ["saitama", "埼玉県"], ["chiba", "千葉県"], ["tokyo", "東京都"], ["kanagawa", "神奈川県"], ["niigata", "新潟県"],
  ["toyama", "富山県"], ["ishikawa", "石川県"], ["fukui", "福井県"], ["yamanashi", "山梨県"], ["nagano", "長野県"],
  ["gifu", "岐阜県"], ["shizuoka", "静岡県"], ["aichi", "愛知県"], ["mie", "三重県"], ["shiga", "滋賀県"],
  ["kyoto", "京都府"], ["osaka", "大阪府"], ["hyogo", "兵庫県"], ["nara", "奈良県"], ["wakayama", "和歌山県"],
  ["tottori", "鳥取県"], ["shimane", "島根県"], ["okayama", "岡山県"], ["hiroshima", "広島県"], ["yamaguchi", "山口県"],
  ["tokushima", "徳島県"], ["kagawa", "香川県"], ["ehime", "愛媛県"], ["kochi", "高知県"], ["fukuoka", "福岡県"],
  ["saga", "佐賀県"], ["nagasaki", "長崎県"], ["kumamoto", "熊本県"], ["oita", "大分県"], ["miyazaki", "宮崎県"],
  ["kagoshima", "鹿児島県"], ["okinawa", "沖縄県"],
];
const PREF_KEYS = new Set(PREFS.map(([k]) => k));

function prefKeyFromName(name) {
  const n = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s*(prefecture|-ken|-fu|-to| ken| fu)$/, "")
    .trim();
  if (n === "tokyo metropolis" || n === "tokyo-to") return "tokyo";
  if (PREF_KEYS.has(n)) return n;
  const ja = PREFS.find(([, j]) => name === j || name === j.replace(/[都府県]$/, ""));
  return ja ? ja[0] : null;
}

async function stageAreas() {
  const bands = allArtists().filter(isBand);
  const areas = loadAreas(); // areaId → { pref, name }
  const ids = new Map();
  for (const b of bands) for (const a of [b.area, b.area2]) if (a) ids.set(a.id, a.name);
  let n = 0;
  for (const [id, name] of ids) {
    if (id in areas) continue;
    areas[id] = { name, pref: await resolvePref(id, name, areas) };
    if (++n % 20 === 0) {
      saveAreas(areas);
      log(`出身地: ${n}件を調査`);
    }
  }
  saveAreas(areas);
  log(`出身地: 完了（${ids.size}地域）`);
}

// 地域 → 都道府県の対応表は小さいので data/areas.json に保存します（GitHub にも保存して再利用）
const AREAS = path.join(ROOT, "data", "areas.json");
const loadAreas = () => (fs.existsSync(AREAS) ? JSON.parse(fs.readFileSync(AREAS, "utf8")) : {});
const saveAreas = (a) => fs.writeFileSync(AREAS, JSON.stringify(a, null, 0));

/** 地域 → 「〜の一部」を親へたどって都道府県を探す */
async function resolvePref(id, name, areas, depth = 0) {
  const direct = prefKeyFromName(name);
  if (direct) return direct;
  if (depth > 5) return null;
  const json = await mb(`area/${id}?inc=area-rels&fmt=json`);
  if (!json) return null;
  if (json.type === "Country") return null;
  const parent = (json.relations ?? []).find((r) => r.type === "part of" && r.direction === "backward")?.area;
  if (!parent) return null;
  if (parent.id in areas) return areas[parent.id].pref;
  const pref = await resolvePref(parent.id, parent.name, areas, depth + 1);
  areas[parent.id] = { name: parent.name, pref };
  return pref;
}

// ---------- 4. Deezer でファン数・画像 ----------
// 環境変数 DEEZER_LIMIT で1回に調べる件数の上限を決められます（残りは次回の更新で続きから調べます）。
async function stageDeezer() {
  const cache = load("deezer.json", {}); // mbid → { at, id, fans, img, v }
  // キャッシュがない環境（GitHub Actions など）では、前回の data/bands.json の結果を再利用する
  for (const p of previousBands()) {
    if (p.dk && !cache[p.id]) cache[p.id] = { at: Date.parse(p.dk), id: p.dz ?? null, fans: p.fans ?? null, img: p.img ?? null, v: 3, rc: true };
  }
  // v:3 = 「日本のアーティストか」を ISRC で確認した結果（それより前の結果は調べ直す）
  const fresh = (c) => c && c.v === 3 && now() - c.at < days(REFRESH_DAYS.deezer);
  const limit = Number(process.env.DEEZER_LIMIT) || Infinity;
  // ジャンル・結成年の情報があるバンドから先に調べる
  const todo = allArtists()
    .filter(isBand)
    .filter((b) => !fresh(cache[b.id]))
    .sort((x, y) => Number(Boolean(y.tags.length || y.begin)) - Number(Boolean(x.tags.length || x.begin)))
    .slice(0, limit);
  log(`Deezer: ${todo.length}件を調査します`);
  let n = 0;
  let hit = 0;
  for (const b of todo) {
    cache[b.id] = { at: now(), ...(await findDeezer(b)) };
    if (cache[b.id].id) hit++;
    if (++n % 200 === 0) {
      save("deezer.json", cache);
      log(`Deezer: ${n}/${todo.length}件を調査（今回の一致 ${hit}件）`);
    }
  }
  save("deezer.json", cache);
  log(`Deezer: 完了（一致 ${hit}件）`);
  await checkRelated(cache);
  save("deezer.json", cache);
}

// 追加の確認：アルバム名・曲名にハングルがあるアーティストは、日本盤を出している K-POP グループなど
// （ISRC が JP の日本盤だけが配信されている）とみなして使わない
const HANGUL = new RegExp("[\uac00-\ud7af]");
async function checkRelated(cache) {
  const todo = Object.values(cache).filter((c) => c.v === 3 && c.id && c.rc === undefined);
  log(`追加の確認（K-POP など）: ${todo.length}件`);
  let ng = 0;
  for (const c of todo) {
    const albums = (await dz(`artist/${c.id}/albums?limit=50`))?.data ?? [];
    const top = (await dz(`artist/${c.id}/top?limit=10`))?.data ?? [];
    c.rc = ![...albums, ...top].some((x) => HANGUL.test(x.title ?? ""));
    if (!c.rc) ng++;
  }
  log(`追加の確認: 完了（除外 ${ng}件）`);
}

async function findDeezer(b) {
  const names = [b.name, b.sort, ...b.aliases].filter(Boolean);
  const wanted = new Set(names.map(norm).filter((x) => x.length > 0));
  const checked = new Set();
  // 名前の候補ごとに最大2回まで検索
  for (const q of [...new Set([b.name, b.sort])].slice(0, 2)) {
    const json = await dz(`search/artist?q=${encodeURIComponent(q)}&limit=10`);
    const list = (json?.data ?? []).filter((d) => wanted.has(norm(d.name)) && !checked.has(d.id));
    // 同名が複数あるときはファンが多い順に、「日本のアーティストか」を確かめて最初に合格したものを選ぶ
    // （海外の同名アーティスト：Muse・Ghost・KISS などと取り違えないため）
    for (const d of list.sort((x, y) => y.nb_fan - x.nb_fan).slice(0, 3)) {
      checked.add(d.id);
      if (await isJapaneseOnDeezer(d.id)) return { id: d.id, fans: d.nb_fan, img: d.picture_medium ?? null, v: 3 };
    }
  }
  return { id: null, fans: null, img: null, v: 3 };
}

/**
 * Deezer のアーティストが日本のアーティストかを、人気曲の ISRC（国際標準レコーディングコード）で確かめます。
 * ISRC の先頭2文字は録音を登録した国で、日本のレコード会社・配信代行（TuneCore Japan など）なら「JP」になります。
 * 人気曲（最大3曲）の過半数が JP なら合格です。
 * （曲名・アルバム名は Deezer が日本語に翻訳して返すことがあるため、判定には使いません）
 */
async function isJapaneseOnDeezer(id) {
  const top = (await dz(`artist/${id}/top?limit=3`))?.data ?? [];
  if (!top.length) return false;
  let jp = 0;
  let other = 0;
  for (const t of top) {
    const isrc = (await dz(`track/${t.id}`))?.isrc ?? "";
    if (isrc.toUpperCase().startsWith("JP")) jp++;
    else other++;
    if (jp * 2 > top.length) return true; // 過半数が JP になったら終了
    if (other * 2 >= top.length) return false; // 過半数にとどかないと決まったら終了
  }
  return false;
}

// ---------- 5. メンバー・公式サイト ----------
// 全件調べると時間がかかりすぎるため、「ジャンル情報がある」または「Deezer にある」バンドだけ、人気順に調べます。
// 環境変数 LOOKUP_LIMIT で1回に調べる件数の上限を決められます（残りは次回の更新で続きから調べます）。
function previousBands() {
  return fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, "utf8")).bands : [];
}

async function stageLookup() {
  const deezer = load("deezer.json", {});
  const bands = allArtists()
    .filter(isBand)
    .filter((b) => b.tags.length > 0 || deezer[b.id]?.id)
    .sort((x, y) => (deezer[y.id]?.fans ?? 0) - (deezer[x.id]?.fans ?? 0) || y.tags.length - x.tags.length);
  const cache = load("lookup.json", {}); // mbid → { at, members, urls }
  // キャッシュがない環境（GitHub Actions など）では、前回の data/bands.json の結果を再利用する
  for (const p of previousBands()) {
    if (p.lk && !cache[p.id]) cache[p.id] = { at: Date.parse(p.lk), members: p.members ?? null, urls: p.urls ?? {} };
  }
  const limit = Number(process.env.LOOKUP_LIMIT) || Infinity;
  const todo = bands.filter((b) => !cache[b.id] || now() - cache[b.id].at > days(REFRESH_DAYS.lookup)).slice(0, limit);
  log(`メンバー調査: 対象 ${bands.length}件のうち ${todo.length}件を調査します（約${Math.ceil((todo.length * 1.1) / 60)}分）`);
  let n = 0;
  for (const b of todo) {
    const json = await mb(`artist/${b.id}?inc=artist-rels+url-rels&fmt=json`);
    cache[b.id] = { at: now(), ...(json ? summarizeLookup(json) : { members: null, vocal: null, urls: {} }) };
    if (++n % 50 === 0) {
      save("lookup.json", cache);
      log(`メンバー調査: ${n}/${todo.length}`);
    }
  }
  save("lookup.json", cache);
  log("メンバー調査: 完了");
}

function summarizeLookup(json) {
  const rels = json.relations ?? [];
  const bandEnded = Boolean(json["life-span"]?.ended);
  const bandEnd = json["life-span"]?.end ?? null;
  const members = new Map();
  for (const r of rels) {
    if (r.type !== "member of band" || r.direction !== "backward" || !r.artist) continue;
    // 現役メンバー（解散済みなら解散時のメンバー）だけ数える
    const active = bandEnded ? !r.end || (bandEnd && r.end.slice(0, 4) >= bandEnd.slice(0, 4)) : !r.ended;
    if (!active) continue;
    const m = members.get(r.artist.id) ?? { vocal: false };
    if ((r.attributes ?? []).some((x) => /vocal/i.test(x))) m.vocal = true;
    members.set(r.artist.id, m);
  }
  const urls = {};
  for (const r of rels) {
    const u = r.url?.resource;
    if (!u) continue;
    if (r.type === "official homepage" && !urls.official) urls.official = u;
    else if (/(^https?:\/\/)(www\.)?(twitter|x)\.com\//.test(u) && !urls.x) urls.x = u.replace("twitter.com", "x.com");
    else if (/youtube\.com\/(channel|user|c\/|@)/.test(u) && !urls.youtube) urls.youtube = u;
    else if (/instagram\.com\//.test(u) && !urls.instagram) urls.instagram = u;
    else if (r.type === "wikipedia" && /ja\.wikipedia/.test(u)) urls.wikipedia = u;
    else if (r.type === "wikidata") urls.wikidata = u;
  }
  return { members: members.size || null, urls };
}

// ---------- 6. まとめて data/bands.json に書き出す ----------
// ジャンル：MusicBrainz のタグ → サイトのジャンル
const GENRE_RULES = [
  ["visual", [/visual kei/, /ヴィジュアル/, /kote kei/, /oshare kei/]],
  ["punk", [/punk/, /メロコア/, /melodic hardcore/, /hardcore/, /ska/]],
  ["metal", [/metal/, /メタル/, /djent/, /thrash/]],
  ["emo", [/emo/, /screamo/, /post-hardcore/]],
  ["altrock", [/alternative/, /indie rock/, /grunge/, /garage/, /post-punk/, /noise rock/, /indie/]],
  ["guitarrock", [/^j-rock$/, /^rock$/, /japanese rock/, /guitar rock/, /power pop/, /pop rock/, /hard rock/, /rock and roll/, /blues rock/, /psychedelic/]],
  ["pop", [/pop/, /j-pop/, /city pop/]],
  ["shoegaze", [/shoegaze/, /dream pop/, /post-rock/, /math rock/, /progressive/, /experimental/]],
  ["electro", [/electro/, /techno/, /synth/, /dance/, /house/, /edm/, /new wave/, /chiptune/]],
  ["hiphop", [/hip hop/, /hip-hop/, /rap/, /mixture/, /nu metal/, /rapcore/]],
  ["jazz", [/jazz/, /funk/, /soul/, /r&b/, /fusion/, /instrumental/]],
  ["folk", [/folk/, /acoustic/, /country/, /singer-songwriter/, /bluegrass/]],
  ["reggae", [/reggae/, /dub/]],
];

function genresOf(tags) {
  const out = [];
  for (const [key, rules] of GENRE_RULES) if (tags.some((t) => rules.some((r) => r.test(t)))) out.push(key);
  // 「ロック」系タグがあるならギターロックにも入れる
  if (!out.includes("guitarrock") && tags.some((t) => /rock/.test(t))) out.push("guitarrock");
  return out;
}

function vocalOf(tags) {
  const f = tags.some((t) => /female vocal|female fronted|girls? band|ガールズバンド|female vocalist/.test(t));
  const m = tags.some((t) => /male vocal(?!.*female)|^male vocalists?$/.test(t));
  if (f && m) return "mixed";
  if (f) return "female";
  if (m) return "male";
  return null;
}

// 1900年より前・未来の年は誤登録として「不明」扱いにする
const year = (d) => {
  const y = d ? Number.parseInt(d.slice(0, 4), 10) : Number.NaN;
  return y > 1900 && y <= new Date().getFullYear() ? y : null;
};

function stageWrite() {
  const areas = loadAreas();
  const deezer = load("deezer.json", {});
  const lookup = load("lookup.json", {});
  const bands = [];
  const artists = allArtists().filter(isBand);
  // 同じ Deezer のアーティストが複数のバンドに結びついたとき（同じ名前のバンドが複数あるとき）は、
  // どれが本物か分からないので、どのバンドにも結びつけない
  const dzCount = new Map();
  for (const a of artists) {
    const id = deezer[a.id]?.v === 3 && deezer[a.id].rc !== false ? deezer[a.id].id : null;
    if (id) dzCount.set(id, (dzCount.get(id) ?? 0) + 1);
  }
  for (const a of artists) {
    // 古い方法（確認なし）で調べた結果と、関連アーティストの確認で海外とみなしたものは使わない
    const c = deezer[a.id]?.v === 3 ? (deezer[a.id].rc === false ? { at: deezer[a.id].at } : deezer[a.id]) : {};
    const d = c.id && dzCount.get(c.id) > 1 ? { at: c.at } : c;
    const l = lookup[a.id] ?? {};
    const pref = (a.area && areas[a.area.id]?.pref) || (a.area2 && areas[a.area2.id]?.pref) || null;
    // 情報がほとんどないものは省く（名前検索では Deezer の検索結果で補います）
    if (!a.tags.length && !d.id && !a.begin) continue;
    bands.push({
      id: a.id,
      name: a.name,
      sort: a.sort !== a.name ? a.sort : undefined,
      aliases: a.aliases.filter((x) => x !== a.name && x !== a.sort).slice(0, 6),
      genres: genresOf(a.tags),
      tags: a.tags.slice(0, 8),
      begin: year(a.begin),
      end: a.ended ? year(a.end) ?? 0 : null, // 0 = 解散済み（年は不明）
      pref,
      members: l.members ?? null,
      vocal: vocalOf(a.tags),
      dz: d.id ?? null,
      fans: d.fans ?? null,
      img: d.img ?? null,
      urls: l.urls && Object.keys(l.urls).length ? l.urls : undefined,
      lk: l.at ? new Date(l.at).toISOString().slice(0, 10) : undefined,
      dk: d.at ? new Date(d.at).toISOString().slice(0, 10) : undefined,
    });
  }
  bands.sort((x, y) => (y.fans ?? -1) - (x.fans ?? -1));
  fs.writeFileSync(OUT, JSON.stringify({ updatedAt: new Date().toISOString().slice(0, 10), bands }));
  const c = (f) => bands.filter(f).length;
  log(`書き出し完了: ${bands.length}バンド → data/bands.json`);
  log(`  ジャンルあり ${c((b) => b.genres.length)} / 結成年あり ${c((b) => b.begin)} / 出身地あり ${c((b) => b.pref)} / メンバー数あり ${c((b) => b.members)} / Deezerあり ${c((b) => b.dz)}`);
}

// ---------- 実行 ----------
if (STAGES.has("list")) await stageList();
if (STAGES.has("areas")) await stageAreas();
if (STAGES.has("deezer")) await stageDeezer();
if (STAGES.has("lookup")) await stageLookup();
if (STAGES.has("write")) stageWrite();
