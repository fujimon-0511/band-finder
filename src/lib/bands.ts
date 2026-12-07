// バンドの型と、検索・絞り込み・似ているバンドの計算です（ブラウザ側でも使えるよう、ファイル読み込みはしません）。
// データの読み込みは data.ts で行います。

import { MEMBER_OPTIONS } from "./labels";

export type Band = {
  /** MusicBrainz の ID */
  id: string;
  name: string;
  /** 読み・英語表記など */
  sort?: string;
  aliases: string[];
  /** サイトのジャンル（labels.ts の GENRE_LABELS のキー） */
  genres: string[];
  /** MusicBrainz のタグ（英語） */
  tags: string[];
  /** 結成年 */
  begin: number | null;
  /** 解散年（null = 活動中、0 = 解散済みだが年は不明） */
  end: number | null;
  /** 出身地（都道府県キー） */
  pref: string | null;
  /** メンバー数 */
  members: number | null;
  vocal: "male" | "female" | "mixed" | null;
  /** Deezer のアーティスト ID・ファン数・画像 */
  dz: number | null;
  fans: number | null;
  img: string | null;
  urls?: { official?: string; x?: string; youtube?: string; instagram?: string; wikipedia?: string; wikidata?: string };
  /** メンバー情報を調べた日 */
  lk?: string;
  /** Deezer を最後に調べた日（データ更新用） */
  dk?: string;
};

export const isActive = (b: Band) => b.end === null;

/** 名前の比較用：全角半角・大文字小文字・カタカナひらがな・記号の違いをなくします */
export function norm(s: string): string {
  return s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s\-‐‑–—_.,・･:;!?'"’“”`~^()（）［］[\]「」『』〜～☆★♪/\\&+＆]/g, "")
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
}

export type BandQuery = {
  q?: string;
  genres?: string[];
  status?: string;
  fromY?: number | null;
  toY?: number | null;
  pref?: string;
  members?: string;
  sort?: string;
};

/** 名前のマッチ度（0 = 一致しない、数字が大きいほどよく一致） */
export function nameScore(b: Band, q: string): number {
  const nq = norm(q);
  if (!nq) return 0;
  let best = 0;
  for (const n of [b.name, b.sort, ...b.aliases]) {
    if (!n) continue;
    const nn = norm(n);
    if (nn === nq) best = Math.max(best, 3);
    else if (nn.startsWith(nq)) best = Math.max(best, 2);
    else if (nn.includes(nq)) best = Math.max(best, 1);
  }
  return best;
}

/** 条件に合うバンドを並べて返します */
export function searchBands(bands: Band[], query: BandQuery): Band[] {
  const member = MEMBER_OPTIONS.find((m) => m.value === query.members);
  const scored: { b: Band; s: number }[] = [];
  for (const b of bands) {
    let s = 0;
    if (query.q) {
      s = nameScore(b, query.q);
      if (s === 0) continue;
    }
    if (query.genres?.length && !query.genres.every((g) => b.genres.includes(g))) continue;
    if (query.status === "active" && !isActive(b)) continue;
    if (query.status === "ended" && isActive(b)) continue;
    if (query.fromY || query.toY) {
      if (!b.begin) continue;
      if (query.fromY && b.begin < query.fromY) continue;
      if (query.toY && b.begin > query.toY) continue;
    }
    if (query.pref && b.pref !== query.pref) continue;
    if (member && (!b.members || b.members < member.min || b.members > member.max)) continue;
    scored.push({ b, s });
  }
  const fans = (b: Band) => b.fans ?? -1;
  const sort = query.sort || "popular";
  scored.sort((x, y) => {
    // キーワード検索で並び順の指定がないときは「名前がよく一致する順」を優先
    if (query.q && !query.sort && x.s !== y.s) return y.s - x.s;
    if (sort === "new") return (y.b.begin ?? 0) - (x.b.begin ?? 0) || fans(y.b) - fans(x.b);
    if (sort === "old") return (x.b.begin ?? 9999) - (y.b.begin ?? 9999) || fans(y.b) - fans(x.b);
    return fans(y.b) - fans(x.b);
  });
  return scored.map((x) => x.b);
}

/** 似ているバンド（Deezer の情報がないときの代わり）：ジャンル・年代・出身地が近いものを選びます */
export function similarBands(bands: Band[], target: Band, limit = 12): Band[] {
  if (!target.genres.length) return [];
  const scored: { b: Band; s: number }[] = [];
  for (const b of bands) {
    if (b.id === target.id || !b.genres.length) continue;
    const shared = b.genres.filter((g) => target.genres.includes(g)).length;
    if (shared === 0) continue;
    let s = shared / Math.max(target.genres.length, b.genres.length);
    const sharedTags = b.tags.filter((t) => target.tags.includes(t)).length;
    s += sharedTags * 0.1;
    if (target.begin && b.begin) s += Math.max(0, 1 - Math.abs(target.begin - b.begin) / 15) * 0.4;
    if (target.vocal && b.vocal === target.vocal) s += 0.2;
    s += Math.log10((b.fans ?? 0) + 1) * 0.08;
    scored.push({ b, s });
  }
  return scored
    .sort((x, y) => y.s - x.s)
    .slice(0, limit)
    .map((x) => x.b);
}

/** 「有名度」：ファン数を全体の中での順位（0〜1、1 が一番有名）に変換します */
export function fameRank(bands: Band[]): (b: Band) => number {
  const list = bands
    .map((b) => b.fans ?? 0)
    .filter((f) => f > 0)
    .sort((a, b) => a - b);
  return (b: Band) => {
    const f = b.fans ?? 0;
    if (f <= 0 || list.length === 0) return 0;
    let lo = 0;
    let hi = list.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (list[mid] < f) lo = mid + 1;
      else hi = mid;
    }
    return lo / list.length;
  };
}
