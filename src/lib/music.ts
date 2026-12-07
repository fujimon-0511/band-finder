// 代表曲・試聴・似ているアーティストを、iTunes と Deezer から取ってくる処理です。
//   iTunes 検索API … 日本のストアの曲一覧（人気順）と30秒試聴。登録不要。
//   Deezer API     … アーティスト情報・人気曲・関連アーティスト。登録不要。

import { norm } from "./bands";

export type Song = {
  title: string;
  album: string | null;
  artwork: string | null;
  /** 30秒試聴の音声 URL */
  preview: string | null;
  /** Apple Music などの曲ページ */
  pageUrl: string | null;
  pageLabel: string | null;
};

export type DeezerArtist = {
  id: number;
  name: string;
  picture_medium?: string;
  picture_big?: string;
  nb_fan?: number;
  nb_album?: number;
  link?: string;
};

type DeezerTrack = {
  title: string;
  preview?: string;
  link?: string;
  album?: { title?: string; cover_medium?: string };
};

type ITunesArtist = { artistId: number; artistName: string; artistLinkUrl?: string };
type ITunesTrack = {
  wrapperType: string;
  kind?: string;
  trackName?: string;
  collectionName?: string;
  artworkUrl100?: string;
  previewUrl?: string;
  trackViewUrl?: string;
};

// 外部サービスへの問い合わせ結果は一定時間サーバーに保存（キャッシュ）して、何度も問い合わせないようにします
const DAY = 60 * 60 * 24;
const WEEK = DAY * 7;

async function getJson<T>(url: string, revalidate: number): Promise<T | null> {
  try {
    // Deezer は国によって曲名を翻訳・ローマ字化して返すため、日本語（元の表記）を指定する
    const headers = url.startsWith("https://api.deezer.com/") ? { "Accept-Language": "ja" } : undefined;
    const res = await fetch(url, { headers, next: { revalidate }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const json = (await res.json()) as T & { error?: unknown };
    if (json && typeof json === "object" && "error" in json && json.error) return null;
    return json;
  } catch {
    return null;
  }
}

// ---------- Deezer ----------

export async function getDeezerArtist(id: number): Promise<DeezerArtist | null> {
  return getJson<DeezerArtist>(`https://api.deezer.com/artist/${id}`, DAY);
}

/** キーワードでアーティストを探します（データベースにないインディーズを補うため） */
export async function searchDeezerArtists(q: string, limit = 12): Promise<DeezerArtist[]> {
  const json = await getJson<{ data: DeezerArtist[] }>(
    `https://api.deezer.com/search/artist?q=${encodeURIComponent(q)}&limit=${limit}`,
    DAY,
  );
  return json?.data ?? [];
}

/** ひらがな・カタカナ */
const KANA = /[぀-ヿ]/;
/**
 * Deezer のアーティストが日本のアーティストかを、人気曲の ISRC（国際標準レコーディングコード）で判定します。
 * ISRC の先頭2文字は録音を登録した国で、日本のレコード会社・配信代行なら「JP」になります。
 * 人気曲（最大3曲）の過半数が JP なら日本のアーティストとみなします。
 * （名前・曲名・アルバム名は、海外アーティストでも日本語で表示されることがあるため使いません）
 */
export async function isLikelyJapanese(artist: DeezerArtist): Promise<boolean> {
  const top = await getJson<{ data: { id: number }[] }>(`https://api.deezer.com/artist/${artist.id}/top?limit=3`, DAY);
  const tracks = top?.data ?? [];
  if (!tracks.length) return false;
  const isrcs = await Promise.all(
    tracks.map(async (t) => (await getJson<{ isrc?: string }>(`https://api.deezer.com/track/${t.id}`, WEEK))?.isrc ?? ""),
  );
  return isrcs.filter((x) => x.toUpperCase().startsWith("JP")).length * 2 > tracks.length;
}

/** 日本のアーティストらしいものだけを残します */
export async function onlyJapanese(artists: DeezerArtist[]): Promise<DeezerArtist[]> {
  const ok = await Promise.all(artists.map(isLikelyJapanese));
  return artists.filter((_, i) => ok[i]);
}

export async function getRelatedArtists(id: number): Promise<DeezerArtist[]> {
  const json = await getJson<{ data: DeezerArtist[] }>(`https://api.deezer.com/artist/${id}/related?limit=20`, DAY);
  return json?.data ?? [];
}

async function getDeezerTopTracks(id: number): Promise<DeezerTrack[]> {
  // Deezer の試聴 URL は数時間で使えなくなるため、キャッシュは30分にします
  const json = await getJson<{ data: DeezerTrack[] }>(`https://api.deezer.com/artist/${id}/top?limit=10`, 1800);
  return json?.data ?? [];
}

// ---------- iTunes ----------

/** 名前が一致する iTunes のアーティストを探します。同じ名前が複数いるときは、どれが正しいか分からないので候補をすべて返します */
async function findITunesArtists(names: string[]): Promise<ITunesArtist[]> {
  const wanted = new Set(names.map(norm).filter(Boolean));
  for (const term of [...new Set(names)].slice(0, 2)) {
    const json = await getJson<{ results: ITunesArtist[] }>(
      `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&entity=musicArtist&country=JP&lang=ja_jp&limit=10`,
      DAY,
    );
    const hits = (json?.results ?? []).filter((a) => wanted.has(norm(a.artistName)));
    if (hits.length) return hits;
  }
  return [];
}

async function getITunesSongs(artistId: number): Promise<ITunesTrack[]> {
  // lookup の曲一覧は、だいたい人気順に並んで返ってきます
  const json = await getJson<{ results: ITunesTrack[] }>(
    `https://itunes.apple.com/lookup?id=${artistId}&entity=song&limit=50&country=JP&lang=ja_jp`,
    DAY,
  );
  return (json?.results ?? []).filter((t) => t.wrapperType === "track" && t.kind === "song" && t.trackName);
}

/** 曲名の比較用（「- Single」「(Remastered)」などの付け足しを外す） */
export function baseTitle(title: string): string {
  return norm(title.replace(/\s*[(\[（［].*?[)\]）］]\s*/g, "").replace(/\s+-\s+.*$/, ""));
}

/** 同じ曲（別バージョン・ライブ版など）を1つにまとめ、最大 limit 曲にします */
export function uniqueSongs(songs: Song[], limit: number): Song[] {
  const seen = new Set<string>();
  const out: Song[] = [];
  for (const s of songs) {
    const key = baseTitle(s.title);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(s);
    if (out.length >= limit) break;
  }
  return out;
}

/**
 * iTunes の曲と Deezer の人気曲を組み合わせます。
 *   1. Deezer の人気順に並べ、同じ曲が iTunes にあれば iTunes の試聴を使う（試聴 URL が長持ちするため）
 *   2. 足りなければ iTunes の残りの曲 → Deezer の残りの曲の順に足す
 */
export function mergeSongs(itunes: Song[], deezer: Song[], limit: number): Song[] {
  const byTitle = new Map<string, Song>();
  for (const s of itunes) if (!byTitle.has(baseTitle(s.title))) byTitle.set(baseTitle(s.title), s);
  const ranked = deezer.map((d) => byTitle.get(baseTitle(d.title)) ?? null);
  const matched = ranked.filter((s): s is Song => s !== null);
  // Deezer の人気曲と iTunes がほとんど一致しないときは、別のアーティストの可能性があるので iTunes を優先
  if (matched.length > 0) return uniqueSongs([...matched, ...itunes, ...deezer], limit);
  // 1曲も一致しないときは、iTunes が同じ名前の別アーティスト（海外バンドなど）の可能性が高いので、
  // 「日本のアーティスト」と確認済みの Deezer の曲だけを使う
  return uniqueSongs(deezer.length > 0 ? deezer : itunes, limit);
}

/**
 * 代表曲を最大5曲返します。
 * 並び順は Deezer の人気順を優先し、試聴は iTunes（日本のストア）→ Deezer の順に使います。
 */
export async function getTopSongs(names: string[], deezerId: number | null, limit = 5): Promise<{ songs: Song[]; appleUrl: string | null }> {
  const [candidates, dzTracks] = await Promise.all([
    findITunesArtists(names),
    deezerId ? getDeezerTopTracks(deezerId) : Promise.resolve([]),
  ]);
  let artist: ITunesArtist | null = candidates[0] ?? null;
  let itTracks = artist ? await getITunesSongs(artist.artistId) : [];
  // Deezer で確認できないバンドは、iTunes だけが頼り。同じ名前が複数いて、
  // 曲・アルバム名に日本語もないときは、別人の曲を出さないよう使わない
  if (!dzTracks.length && candidates.length > 1 && !itTracks.some((t) => KANA.test(`${t.trackName}${t.collectionName ?? ""}`))) {
    artist = null;
    itTracks = [];
  }
  const itunes: Song[] = itTracks.map((t) => ({
    title: t.trackName!,
    album: t.collectionName ?? null,
    artwork: t.artworkUrl100?.replace("100x100", "200x200") ?? null,
    preview: t.previewUrl ?? null,
    pageUrl: t.trackViewUrl ?? null,
    pageLabel: "Apple Music",
  }));
  const deezer: Song[] = dzTracks.map((t) => ({
    title: t.title,
    album: t.album?.title ?? null,
    artwork: t.album?.cover_medium ?? null,
    preview: t.preview || null,
    pageUrl: t.link ?? null,
    pageLabel: "Deezer",
  }));
  return { songs: mergeSongs(itunes, deezer, limit), appleUrl: artist?.artistLinkUrl ?? null };
}
