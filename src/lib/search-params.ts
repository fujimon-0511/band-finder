// 検索ページの URL（?q=...&genres=... など）と検索条件を相互に変換する処理です。
// URL に条件が入っているので、検索結果のページをそのままブックマーク・共有できます。

import type { BandQuery } from "./bands";
import { GENRE_KEYS, MEMBER_OPTIONS, SORT_OPTIONS, STATUS_LABELS, isPrefecture } from "./labels";

export type RawParams = Record<string, string | string[] | undefined>;

/** 検索フォームの状態（すべて文字列で持つ） */
export type SearchForm = {
  q: string;
  genres: string[];
  status: string;
  fromY: string;
  toY: string;
  pref: string;
  members: string;
  sort: string;
  page: number;
};

export const PER_PAGE = 24;

export const EMPTY_FORM: SearchForm = {
  q: "",
  genres: [],
  status: "",
  fromY: "",
  toY: "",
  pref: "",
  members: "",
  sort: "",
  page: 1,
};

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const year = (v: string) => (/^\d{4}$/.test(v) ? v : "");

export function parseSearchParams(p: RawParams): SearchForm {
  const status = first(p.status);
  const sort = first(p.sort);
  const pref = first(p.pref);
  const members = first(p.members);
  const page = Number.parseInt(first(p.page), 10);
  return {
    q: first(p.q).trim().slice(0, 100),
    genres: first(p.genres)
      .split(",")
      .filter((g) => GENRE_KEYS.includes(g)),
    status: status in STATUS_LABELS ? status : "",
    fromY: year(first(p.fromY)),
    toY: year(first(p.toY)),
    pref: isPrefecture(pref) ? pref : "",
    members: MEMBER_OPTIONS.some((m) => m.value === members) ? members : "",
    sort: SORT_OPTIONS.some((o) => o.value === sort) ? sort : "",
    page: Number.isInteger(page) ? Math.min(Math.max(page, 1), 500) : 1,
  };
}

/** 何か条件が入っているか（何もなければ検索しない） */
export function hasAnyCondition(f: SearchForm): boolean {
  return Boolean(f.q || f.genres.length || f.status || f.fromY || f.toY || f.pref || f.members || f.sort);
}

/** フォームの状態 → 検索条件 */
export function toQuery(f: SearchForm): BandQuery {
  const fromY = f.fromY ? Number(f.fromY) : null;
  const toY = f.toY ? Number(f.toY) : null;
  // 「いつから」「いつまで」が逆に入っていたら入れ替える
  const swap = fromY && toY && fromY > toY;
  return {
    q: f.q || undefined,
    genres: f.genres,
    status: f.status || undefined,
    fromY: swap ? toY : fromY,
    toY: swap ? fromY : toY,
    pref: f.pref || undefined,
    members: f.members || undefined,
    sort: f.sort || undefined,
  };
}

/** フォームの状態 → URL のクエリ文字列（空の項目は省く） */
export function toQueryString(f: Partial<SearchForm>): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(f)) {
    if (k === "page" && v === 1) continue;
    if (Array.isArray(v)) {
      if (v.length) p.set(k, v.join(","));
    } else if (v !== "" && v !== undefined && v !== null) {
      p.set(k, String(v));
    }
  }
  return p.toString();
}

/** 「1990年代」などの年代プリセット */
export function decadeOptions(now = new Date()): { value: string; label: string; from: number; to: number }[] {
  const out = [{ value: "-1979", label: "1970年代以前", from: 1900, to: 1979 }];
  for (let d = 1980; d <= now.getFullYear(); d += 10) {
    out.push({ value: String(d), label: `${d}年代`, from: d, to: d + 9 });
  }
  return out;
}
