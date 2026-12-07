import { describe, expect, it } from "vitest";
import { fameRank, nameScore, norm, searchBands, similarBands, type Band } from "../bands";
import { liveSearchLinks, officialLinks, youtubeSongLink } from "../links";
import { baseTitle, mergeSongs, uniqueSongs, type Song } from "../music";
import { QUESTIONS, isComplete, recommend } from "../quiz";
import { RANKINGS } from "../rankings";
import { decadeOptions, hasAnyCondition, parseSearchParams, toQuery, toQueryString } from "../search-params";

function band(p: Partial<Band> & { id: string; name: string }): Band {
  return {
    aliases: [],
    genres: [],
    tags: [],
    begin: null,
    end: null,
    pref: null,
    members: null,
    vocal: null,
    dz: null,
    fans: null,
    img: null,
    ...p,
  };
}

const BANDS: Band[] = [
  band({ id: "a", name: "サカナクション", sort: "Sakanaction", genres: ["altrock", "electro"], tags: ["j-rock"], begin: 2005, pref: "hokkaido", members: 5, vocal: "male", dz: 1, fans: 5000 }),
  band({ id: "b", name: "ASIAN KUNG-FU GENERATION", aliases: ["アジカン"], genres: ["guitarrock", "altrock"], tags: ["j-rock"], begin: 1996, pref: "kanagawa", members: 4, vocal: "male", dz: 2, fans: 8000 }),
  band({ id: "c", name: "Hi-STANDARD", genres: ["punk"], begin: 1991, pref: "tokyo", members: 3, vocal: "male", dz: 3, fans: 3000 }),
  band({ id: "d", name: "SHISHAMO", genres: ["guitarrock", "pop"], begin: 2010, pref: "kanagawa", members: 3, vocal: "female", dz: 4, fans: 2000 }),
  band({ id: "e", name: "THEE MICHELLE GUN ELEPHANT", genres: ["guitarrock", "punk"], begin: 1991, end: 2003, pref: "tokyo", members: 4, vocal: "male", dz: 5, fans: 1000 }),
  band({ id: "f", name: "名もなきインディーズ", genres: [], begin: 2022, fans: null }),
];

describe("名前の正規化・マッチ", () => {
  it("カタカナ・ひらがな・全角半角・記号の違いを無視する", () => {
    expect(norm("サカナクション")).toBe(norm("さかなくしょん"));
    expect(norm("ＡＳＩＡＮ　KUNG-FU")).toBe("asiankungfu");
  });
  it("完全一致 > 前方一致 > 部分一致", () => {
    expect(nameScore(BANDS[0], "サカナクション")).toBe(3);
    expect(nameScore(BANDS[0], "sakana")).toBe(2);
    expect(nameScore(BANDS[1], "kung")).toBe(1);
    expect(nameScore(BANDS[1], "あじかん")).toBe(3); // 別名で一致
    expect(nameScore(BANDS[0], "xyz")).toBe(0);
  });
});

describe("バンド検索", () => {
  it("キーワードで探すと名前がよく一致する順になる", () => {
    const r = searchBands(BANDS, { q: "a" });
    expect(r.length).toBeGreaterThan(0);
    expect(searchBands(BANDS, { q: "アジカン" }).map((b) => b.id)).toEqual(["b"]);
  });
  it("ジャンルは「すべてに当てはまる」で絞り込む", () => {
    expect(searchBands(BANDS, { genres: ["guitarrock", "punk"] }).map((b) => b.id)).toEqual(["e"]);
  });
  it("活動状況で絞り込む", () => {
    expect(searchBands(BANDS, { status: "ended" }).map((b) => b.id)).toEqual(["e"]);
    expect(searchBands(BANDS, { status: "active" })).toHaveLength(5);
  });
  it("結成年の範囲で絞り込む（結成年不明は除外）", () => {
    expect(searchBands(BANDS, { fromY: 1990, toY: 1999 }).map((b) => b.id)).toEqual(["b", "c", "e"]);
  });
  it("出身地とメンバー構成（3ピース）で絞り込む", () => {
    expect(searchBands(BANDS, { pref: "kanagawa", members: "3" }).map((b) => b.id)).toEqual(["d"]);
    expect(searchBands(BANDS, { members: "6" })).toHaveLength(0);
  });
  it("並び順：人気順・新しい順・古い順", () => {
    expect(searchBands(BANDS, { status: "active", sort: "popular" })[0].id).toBe("b");
    expect(searchBands(BANDS, { fromY: 1900, sort: "new" })[0].id).toBe("f");
    expect(searchBands(BANDS, { fromY: 1900, sort: "old" }).map((b) => b.begin)[0]).toBe(1991);
  });
});

describe("似ているバンド・有名度", () => {
  it("ジャンルが重なるバンドを選び、自分自身は含めない", () => {
    const r = similarBands(BANDS, BANDS[3]);
    expect(r.map((b) => b.id)).not.toContain("d");
    expect(r.every((b) => b.genres.some((g) => BANDS[3].genres.includes(g)))).toBe(true);
  });
  it("ファン数が多いほど有名度が高い", () => {
    const fame = fameRank(BANDS);
    expect(fame(BANDS[1])).toBeGreaterThan(fame(BANDS[4]));
    expect(fame(BANDS[5])).toBe(0);
  });
});

describe("検索条件と URL の変換", () => {
  it("URL から条件を読み取り、不正な値は無視する", () => {
    const f = parseSearchParams({ q: " バンド ", genres: "punk,xxx", status: "ended", fromY: "1990", toY: "abc", pref: "tokyo", members: "3", page: "2" });
    expect(f).toMatchObject({ q: "バンド", genres: ["punk"], status: "ended", fromY: "1990", toY: "", pref: "tokyo", members: "3", page: 2 });
    expect(parseSearchParams({ pref: "atlantis", members: "9" })).toMatchObject({ pref: "", members: "" });
  });
  it("年の前後が逆なら入れ替える", () => {
    const q = toQuery(parseSearchParams({ fromY: "2000", toY: "1990" }));
    expect([q.fromY, q.toY]).toEqual([1990, 2000]);
  });
  it("条件の有無と URL 文字列", () => {
    expect(hasAnyCondition(parseSearchParams({}))).toBe(false);
    expect(toQueryString({ q: "a", genres: ["punk", "metal"], page: 1, pref: "" })).toBe("q=a&genres=punk%2Cmetal");
  });
  it("年代プリセット", () => {
    const d = decadeOptions(new Date("2026-01-01"));
    expect(d[0].label).toBe("1970年代以前");
    expect(d.at(-1)).toMatchObject({ label: "2020年代", from: 2020, to: 2029 });
  });
});

describe("代表曲", () => {
  const song = (title: string): Song => ({ title, album: null, artwork: null, preview: null, pageUrl: null, pageLabel: null });
  it("曲名の付け足し（- Single やカッコ書き）を外して同じ曲をまとめる", () => {
    expect(baseTitle("新宝島 (Remastered)")).toBe(baseTitle("新宝島"));
    const r = uniqueSongs([song("A"), song("A (Live)"), song("B"), song("C"), song("D"), song("E"), song("F")], 5);
    expect(r.map((s) => s.title)).toEqual(["A", "B", "C", "D", "E"]);
  });
  it("YouTube・チケットサイトのリンクは名前を URL 用に変換する", () => {
    expect(youtubeSongLink("バンド", "曲 名")).toContain(encodeURIComponent("バンド 曲 名"));
    expect(liveSearchLinks("A&B").every((l) => l.url.includes("A%26B"))).toBe(true);
    expect(officialLinks({ urls: { official: "https://example.com", x: "https://x.com/a" } }).map((l) => l.label)).toEqual(["公式サイト", "X（旧Twitter）"]);
  });
});

describe("おすすめ診断", () => {
  const all = Object.fromEntries(QUESTIONS.map((q) => [q.id, [q.options[0].id]]));
  it("すべて答えたかを判定する", () => {
    expect(isComplete(all)).toBe(true);
    expect(isComplete({ mood: ["loud"] })).toBe(false);
  });
  it("好みのジャンルに合うバンドが上位になる", () => {
    const r = recommend(BANDS, { mood: ["loud"], genre: ["punk"], era: ["90s"], vocal: ["male"], fame: ["any"], live: ["any"] });
    expect(["c", "e"]).toContain(r[0].band.id);
    expect(r.every((x) => x.match >= 0 && x.match <= 100)).toBe(true);
  });
  it("「今ライブに行ける」なら解散したバンドは出ない", () => {
    const r = recommend(BANDS, { mood: ["loud"], genre: ["any"], era: ["any"], vocal: ["any"], fame: ["any"], live: ["active"] });
    expect(r.map((x) => x.band.id)).not.toContain("e");
  });
  it("女性ボーカルを選ぶと女性ボーカルのバンドが上位", () => {
    const r = recommend(BANDS, { mood: ["catchy"], genre: ["any"], era: ["any"], vocal: ["female"], fame: ["any"], live: ["any"] });
    expect(r[0].band.id).toBe("d");
  });
});

describe("ランキング", () => {
  it("人気順・解散バンド", () => {
    const now = new Date("2026-12-01");
    expect(RANKINGS.find((r) => r.type === "popular")!.pick(BANDS, now)[0].id).toBe("b");
    expect(RANKINGS.find((r) => r.type === "legend")!.pick(BANDS, now).map((b) => b.id)).toEqual(["e"]);
  });
});

describe("代表曲の並び順", () => {
  const s = (title: string, label: string): Song => ({ title, album: null, artwork: null, preview: `${label}:${title}`, pageUrl: null, pageLabel: label });
  it("Deezer の人気順に並べ、試聴は iTunes を使う", () => {
    const r = mergeSongs([s("新曲", "it"), s("リライト", "it"), s("ソラニン", "it")], [s("リライト", "dz"), s("ソラニン (Live)", "dz"), s("未配信曲", "dz")], 5);
    expect(r.map((x) => x.preview)).toEqual(["it:リライト", "it:ソラニン", "it:新曲", "dz:未配信曲"]);
  });
  it("1曲も一致しなければ、iTunes は別人の可能性があるので Deezer の曲だけを使う", () => {
    expect(mergeSongs([s("A", "it")], [s("B", "dz")], 5).map((x) => x.title)).toEqual(["B"]);
  });
  it("Deezer の曲がなければ iTunes の曲を使う", () => {
    expect(mergeSongs([s("A", "it"), s("C", "it")], [], 5).map((x) => x.title)).toEqual(["A", "C"]);
  });
});
